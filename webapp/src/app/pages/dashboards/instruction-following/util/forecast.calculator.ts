import {
  BenchmarkKey,
  DumbbellHoverPopover,
  DumbbellPointViewModel,
  DumbbellRowViewModel,
  DumbbellSegmentViewModel,
  ForecastBenchmarkKey,
  ForecastHoverPopover,
  ForecastPace,
  ForecastPointViewModel,
  LineageDefinition,
  ModelForecastCardViewModel,
  MultiDumbbellGroupViewModel,
  MultiDumbbellLaneViewModel,
  MultiDumbbellLayoutViewModel,
  MultiForecastCardViewModel,
  MultiForecastHoverPopover,
  MultiForecastHoverRow,
  MultiForecastSeriesViewModel,
  ServerTargetOption,
} from '../interfaces/instruction-following.interface';

export const FORECAST_CEILING_PCT = 95;
export const FORECAST_MIN_YEAR = 2024.0;
export const FORECAST_MAX_YEAR = 2029.0;

/**
 * Empirical-Bayes damped bounded-logit forecasting parameters:
 * - Each lineage's annual logit slope is learned via OLS on its own verified
 *   (year, score) history in bounded-logit space (ceiling = 95%), then shrunk
 *   toward the cross-lineage prior proportionally to time-span leverage S_xx:
 *     beta_post = (S_xx * beta_ols + kappa * priorMu) / (S_xx + kappa)
 * - Rich multi-year curves (e.g. 4-gen Gemma 1.1 -> 4 over 2.15 yrs, S_xx=2.83)
 *   get ~76% weight on their own trajectory, whereas short N=2 spikes shrink
 *   smoothly toward the empirical prior and carry wider posterior uncertainty SE.
 * - Forward horizons use Holt-style exponential damping phi^t in logit space:
 *   Conservative: rate = max(0.08, beta_post - 0.75 * SE), phi = 0.72 (diminishing returns)
 *   Moderate:     rate = beta_post,                        phi = 0.88 (learned S-curve)
 *   Optimistic:   rate = beta_post + 0.75 * SE,            phi = 1.00 (undamped logistic / catch-up)
 */
export const FORECAST_PRIOR_MU_THINKING = 0.55;
export const FORECAST_PRIOR_MU_FAST = 0.38;
export const FORECAST_PRIOR_MU_MULTICHALLENGE = 0.50;
export const FORECAST_PRIOR_KAPPA = 0.9;
export const FORECAST_PRIOR_SIGMA = 0.22;
export const FORECAST_PHI_CONSERVATIVE = 0.72;
export const FORECAST_PHI_MODERATE = 0.88;
export const FORECAST_PHI_OPTIMISTIC = 1.0;

export interface LearnedTrendFit {
  olsSlope: number;
  postSlope: number;
  slopeSE: number;
  fitR2: number | null;
  sxx: number;
  pointsUsed: number;
  conservativeRate: number;
  moderateRate: number;
  optimisticRate: number;
}

export const FORECAST_CHART_BOX = {
  width: 480,
  height: 200,
  left: 36,
  right: 464,
  top: 14,
  bottom: 170,
};

export const DUMBBELL_CHART_BOX = {
  width: 1004,
  left: 276,
  right: 944,
  top: 26,
  rowHeight: 68,
  bottomPad: 26,
};

/**
 * Pure bounded-logit scenario projection calculator for individual model lineages.
 */
export class ForecastCalculator {
  static boundedLogit(scorePct: number, ceilingPct = FORECAST_CEILING_PCT): number {
    const ratio = Math.max(1e-4, Math.min(1 - 1e-4, scorePct / ceilingPct));
    return Math.log(ratio / (1 - ratio));
  }

  static inverseBoundedLogit(logitVal: number, ceilingPct = FORECAST_CEILING_PCT): number {
    return ceilingPct / (1 + Math.exp(-logitVal));
  }

  static dampedHorizon(dt: number, phi: number): number {
    if (dt <= 0) {
      return 0;
    }
    if (phi >= 0.999) {
      return dt;
    }
    return (1 - Math.pow(phi, dt)) / -Math.log(phi);
  }

  static solveDampedCrossoverYear(
    lastYear: number,
    lastLogit: number,
    targetLogit: number,
    rate: number,
    phi: number,
    maxYear = FORECAST_MAX_YEAR
  ): number | null {
    if (rate <= 1e-6) {
      return null;
    }
    const requiredEffDt = (targetLogit - lastLogit) / rate;
    if (requiredEffDt <= 0) {
      return null;
    }
    const maxEffDt = this.dampedHorizon(maxYear - lastYear, phi);
    if (requiredEffDt > maxEffDt) {
      return null;
    }
    if (phi >= 0.999) {
      return lastYear + requiredEffDt;
    }
    const inner = 1 - requiredEffDt * -Math.log(phi);
    if (inner <= 1e-9) {
      return null;
    }
    const dt = Math.log(inner) / Math.log(phi);
    const crossYear = lastYear + dt;
    return crossYear > lastYear && crossYear <= maxYear ? crossYear : null;
  }

  static fitLineageTrend(
    lineage: LineageDefinition,
    benchmark: ForecastBenchmarkKey = 'ifbench'
  ): LearnedTrendFit {
    const priorMu =
      benchmark === 'ifbenchFast'
        ? FORECAST_PRIOR_MU_FAST
        : benchmark === 'multichallenge'
          ? FORECAST_PRIOR_MU_MULTICHALLENGE
          : FORECAST_PRIOR_MU_THINKING;
    const pts = lineage.points;
    const n = pts.length;

    if (n < 2) {
      const se = FORECAST_PRIOR_SIGMA / Math.sqrt(FORECAST_PRIOR_KAPPA);
      return {
        olsSlope: priorMu,
        postSlope: priorMu,
        slopeSE: se,
        fitR2: null,
        sxx: 0,
        pointsUsed: n,
        conservativeRate: Math.max(0.08, priorMu - 0.75 * se),
        moderateRate: priorMu,
        optimisticRate: priorMu + 0.75 * se,
      };
    }

    const xs = pts.map(p => p.year);
    const ys = pts.map(p => this.boundedLogit(p.score));
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;

    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx;
      sxx += dx * dx;
      sxy += dx * (ys[i] - my);
    }

    const olsSlope = sxx > 1e-9 ? sxy / sxx : priorMu;
    const clampedOls = Math.max(0.05, Math.min(2.2, olsSlope));
    const postSlope =
      (sxx * clampedOls + FORECAST_PRIOR_KAPPA * priorMu) / (sxx + FORECAST_PRIOR_KAPPA);

    let fitR2: number | null = null;
    let sigma2Eff = FORECAST_PRIOR_SIGMA * FORECAST_PRIOR_SIGMA;

    if (n >= 3 && sxx > 1e-9) {
      const intercept = my - olsSlope * mx;
      let sse = 0;
      let sst = 0;
      for (let i = 0; i < n; i++) {
        const resid = ys[i] - (intercept + olsSlope * xs[i]);
        sse += resid * resid;
        const dy = ys[i] - my;
        sst += dy * dy;
      }
      fitR2 = sst > 1e-9 ? Math.max(0, 1 - sse / sst) : 1;
      const priorDof = 2;
      sigma2Eff =
        (priorDof * FORECAST_PRIOR_SIGMA * FORECAST_PRIOR_SIGMA + sse) / (priorDof + (n - 2));
    }

    const slopeSE = Math.sqrt(sigma2Eff / (sxx + FORECAST_PRIOR_KAPPA));
    return {
      olsSlope,
      postSlope,
      slopeSE,
      fitR2,
      sxx,
      pointsUsed: n,
      conservativeRate: Math.max(0.08, postSlope - 0.75 * slopeSE),
      moderateRate: postSlope,
      optimisticRate: postSlope + 0.75 * slopeSE,
    };
  }

  static projectScore(
    lastScore: number,
    dt: number,
    rate: number,
    phi: number
  ): number {
    const lastLogit = this.boundedLogit(lastScore);
    return this.inverseBoundedLogit(lastLogit + rate * this.dampedHorizon(dt, phi));
  }

  static formatCrossoverQuarter(yearFloat: number): { full: string; short: string } {
    const year = Math.floor(yearFloat);
    const frac = yearFloat - year;
    const shortYr = `'${String(year).slice(-2)}`;
    if (frac < 0.35) {
      return { full: `H1 ${year}`, short: `H1 ${shortYr}` };
    }
    if (frac < 0.68) {
      return { full: `Mid ${year}`, short: `Mid ${shortYr}` };
    }
    return { full: `Late ${year}`, short: `Late ${shortYr}` };
  }

  static buildForecastCard(
    lineage: LineageDefinition,
    target: ServerTargetOption,
    pace: ForecastPace,
    benchmark: ForecastBenchmarkKey = 'ifbench'
  ): ModelForecastCardViewModel {
    const fit = this.fitLineageTrend(lineage, benchmark);
    const activeRate =
      pace === 'optimistic'
        ? fit.optimisticRate
        : pace === 'moderate'
          ? fit.moderateRate
          : fit.conservativeRate;
    const activePhi =
      pace === 'optimistic'
        ? FORECAST_PHI_OPTIMISTIC
        : pace === 'moderate'
          ? FORECAST_PHI_MODERATE
          : FORECAST_PHI_CONSERVATIVE;

    const first = lineage.points[0];
    const last = lineage.points[lineage.points.length - 1];
    const lastLogit = this.boundedLogit(last.score);

    const steps = 28;
    const consCurve: Array<{ year: number; score: number }> = [];
    const modCurve: Array<{ year: number; score: number }> = [];
    const optCurve: Array<{ year: number; score: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const year = last.year + ((FORECAST_MAX_YEAR - last.year) * i) / steps;
      const dt = year - last.year;
      consCurve.push({
        year,
        score: this.projectScore(last.score, dt, fit.conservativeRate, FORECAST_PHI_CONSERVATIVE),
      });
      modCurve.push({
        year,
        score: this.projectScore(last.score, dt, fit.moderateRate, FORECAST_PHI_MODERATE),
      });
      optCurve.push({
        year,
        score: this.projectScore(last.score, dt, fit.optimisticRate, FORECAST_PHI_OPTIMISTIC),
      });
    }

    const activeCurve =
      pace === 'optimistic' ? optCurve : pace === 'moderate' ? modCurve : consCurve;
    const altCurves =
      pace === 'optimistic'
        ? [consCurve, modCurve]
        : pace === 'moderate'
          ? [consCurve, optCurve]
          : [modCurve, optCurve];

    const endScoreConservative = consCurve[consCurve.length - 1].score;
    const endScoreModerate = modCurve[modCurve.length - 1].score;
    const endScoreOptimistic = optCurve[optCurve.length - 1].score;
    const endScore = activeCurve[activeCurve.length - 1].score;
    const nextYearGain =
      this.projectScore(last.score, 1.0, activeRate, activePhi) - last.score;

    const { left, right, top, bottom } = FORECAST_CHART_BOX;
    const sx = (yr: number) =>
      left + ((yr - FORECAST_MIN_YEAR) / (FORECAST_MAX_YEAR - FORECAST_MIN_YEAR)) * (right - left);
    const sy = (pct: number) => bottom - (pct / 100) * (bottom - top);

    const toPath = (pts: ReadonlyArray<{ year: number; score: number }>) =>
      pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.year).toFixed(1)} ${sy(p.score).toFixed(1)}`).join(' ');

    const conePolygonPoints = [
      ...consCurve.map(p => `${sx(p.year).toFixed(1)},${sy(p.score).toFixed(1)}`),
      ...[...optCurve].reverse().map(p => `${sx(p.year).toFixed(1)},${sy(p.score).toFixed(1)}`),
    ].join(' ');

    let crossoverDot: (ForecastPointViewModel & { badgeText: string }) | null = null;
    let verdictText = '';
    let verdictHit = false;

    if (last.score >= target.score) {
      verdictHit = true;
      verdictText = 'Already matches target';
    } else if (activeRate > 1e-6 && target.score < FORECAST_CEILING_PCT) {
      const targetLogit = this.boundedLogit(target.score);
      const crossYear = this.solveDampedCrossoverYear(
        last.year,
        lastLogit,
        targetLogit,
        activeRate,
        activePhi
      );
      if (crossYear !== null) {
        verdictHit = true;
        const q = this.formatCrossoverQuarter(crossYear);
        verdictText = `Matches target · ${q.full}`;
        crossoverDot = {
          x: sx(crossYear),
          y: sy(target.score),
          year: crossYear,
          score: target.score,
          label: `Reaches ${target.name}`,
          date: q.full,
          kind: 'crossover',
          badgeText: q.short,
        };
      } else {
        const gap = Math.max(1, Math.round(target.score - endScore));
        verdictHit = false;
        verdictText = `~${gap} pts below by 2029`;
      }
    } else {
      const gap = Math.max(1, Math.round(target.score - endScore));
      verdictHit = false;
      verdictText = `~${gap} pts below by 2029`;
    }

    const startDot: ForecastPointViewModel = {
      x: sx(first.year),
      y: sy(first.score),
      year: first.year,
      score: first.score,
      label: first.label,
      date: first.date,
      kind: 'start',
    };

    const midDots: ForecastPointViewModel[] = lineage.points.slice(1, -1).map(p => ({
      x: sx(p.year),
      y: sy(p.score),
      year: p.year,
      score: p.score,
      label: p.label,
      date: p.date,
      kind: 'mid',
    }));

    const nowDot: ForecastPointViewModel = {
      x: sx(last.year),
      y: sy(last.score),
      year: last.year,
      score: last.score,
      label: last.label,
      date: last.date,
      kind: 'now',
    };

    const endDot: ForecastPointViewModel = {
      x: sx(FORECAST_MAX_YEAR),
      y: sy(endScore),
      year: FORECAST_MAX_YEAR,
      score: endScore,
      label: `${lineage.title} (2029 Est)`,
      date: '2029 Est',
      kind: 'end',
    };

    const targetLabel = target.estimated
      ? `${target.name} (~${target.score.toFixed(0)}%)`
      : `${target.name} (${target.score.toFixed(1)}%)`;

    const targetY = sy(target.score);
    const crossoverNearEnd = crossoverDot !== null && crossoverDot.year > 2027.7;
    const endLabelAbove =
      !crossoverNearEnd &&
      endDot.y >= 24 &&
      (endScore >= target.score - 1 || target.score - endScore > 14);
    const altForecastPaths = altCurves.map(c => toPath(c));

    const hasHistory = lineage.points.length >= 2;
    const nowLabelAbove =
      hasHistory &&
      nowDot.x - startDot.x < 135 &&
      Math.abs(nowDot.y - startDot.y) < 18 &&
      nowDot.y - 16 > targetY + 14;

    return {
      lineage,
      hasHistory,
      verdictText,
      verdictHit,
      startScore: first.score,
      nowScore: last.score,
      endScore,
      endScoreConservative,
      endScoreModerate,
      endScoreOptimistic,
      learnedSlope: fit.postSlope,
      slopeSE: fit.slopeSE,
      fitR2: fit.fitR2,
      nextYearGain,
      pointsUsed: fit.pointsUsed,
      histPath: hasHistory ? toPath(lineage.points) : '',
      activeForecastPath: toPath(activeCurve),
      altForecastPaths,
      conePolygonPoints,
      forecastZoneX: sx(last.year),
      targetY,
      targetLabel,
      startDot,
      midDots,
      nowDot,
      endDot,
      crossoverDot,
      nowLabelAbove,
      endLabelAbove,
    };
  }

  static formatMonthYear(yearFloat: number): string {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const clamped = Math.max(FORECAST_MIN_YEAR, Math.min(FORECAST_MAX_YEAR, yearFloat));
    const yr = Math.floor(clamped);
    const frac = clamped - yr;
    if (yr >= FORECAST_MAX_YEAR) {
      return `${FORECAST_MAX_YEAR}`;
    }
    const monthIdx = Math.min(11, Math.max(0, Math.round(frac * 11)));
    return `${months[monthIdx]} ${yr}`;
  }

  static evaluateHoverAtYear(
    card: ModelForecastCardViewModel,
    rawYear: number,
    pace: ForecastPace,
    target: ServerTargetOption,
    benchmark: ForecastBenchmarkKey = 'ifbench'
  ): ForecastHoverPopover {
    const { left, right, top, bottom, width, height } = FORECAST_CHART_BOX;
    const sx = (yr: number) =>
      left + ((yr - FORECAST_MIN_YEAR) / (FORECAST_MAX_YEAR - FORECAST_MIN_YEAR)) * (right - left);
    const sy = (pct: number) => bottom - (pct / 100) * (bottom - top);

    const year = Math.max(FORECAST_MIN_YEAR, Math.min(FORECAST_MAX_YEAR, rawYear));
    const pts = card.lineage.points;
    const last = pts[pts.length - 1];
    const fit = this.fitLineageTrend(card.lineage, benchmark);

    const formatDelta = (score: number): { text: string; positive: boolean } => {
      const d = score - target.score;
      const positive = d >= 0;
      return {
        text: positive ? `+${d.toFixed(1)} pts` : `−${Math.abs(d).toFixed(1)} pts`,
        positive,
      };
    };

    const buildPopover = (
      kind: 'verified' | 'projected',
      x: number,
      y: number,
      title: string,
      dateLabel: string,
      score: number,
      rangeText: string | null
    ): ForecastHoverPopover => {
      const delta = formatDelta(score);
      const leftPct = (x / width) * 100;
      const topPct = (y / height) * 100;
      return {
        cardId: card.lineage.id,
        kind,
        x,
        y,
        leftPct,
        topPct,
        alignRight: leftPct > 56,
        title,
        dateLabel,
        score,
        rangeText,
        deltaFormatted: delta.text,
        deltaPositive: delta.positive,
        targetName: target.name,
      };
    };

    // Snap cleanly to the nearest verified release point when in the historical zone or close to any release dot
    let closestPt = pts[0];
    let closestDist = Math.abs(year - closestPt.year);
    for (const p of pts) {
      const dist = Math.abs(year - p.year);
      if (dist < closestDist) {
        closestPt = p;
        closestDist = dist;
      }
    }

    if (year <= last.year || closestDist <= 0.14) {
      return buildPopover(
        'verified',
        sx(closestPt.year),
        sy(closestPt.score),
        closestPt.label,
        closestPt.date,
        closestPt.score,
        null
      );
    }

    // Snap to target crossover dot when hovering near it
    if (card.crossoverDot && Math.abs(year - card.crossoverDot.year) <= 0.14) {
      const dt = card.crossoverDot.year - last.year;
      const cons = this.projectScore(last.score, dt, fit.conservativeRate, FORECAST_PHI_CONSERVATIVE);
      const opt = this.projectScore(last.score, dt, fit.optimisticRate, FORECAST_PHI_OPTIMISTIC);
      return buildPopover(
        'projected',
        card.crossoverDot.x,
        card.crossoverDot.y,
        card.crossoverDot.label,
        card.crossoverDot.date,
        target.score,
        `${cons.toFixed(1)}% – ${opt.toFixed(1)}% range`
      );
    }

    // Smoothly scrub along the learned forward bounded-logit curve
    const dt = year - last.year;
    const consScore = this.projectScore(last.score, dt, fit.conservativeRate, FORECAST_PHI_CONSERVATIVE);
    const modScore = this.projectScore(last.score, dt, fit.moderateRate, FORECAST_PHI_MODERATE);
    const optScore = this.projectScore(last.score, dt, fit.optimisticRate, FORECAST_PHI_OPTIMISTIC);
    const activeScore =
      pace === 'optimistic' ? optScore : pace === 'moderate' ? modScore : consScore;
    const title =
      pace === 'optimistic'
        ? 'Optimistic S-curve'
        : pace === 'moderate'
          ? 'Moderate S-curve'
          : 'Conservative damped';
    return buildPopover(
      'projected',
      sx(year),
      sy(activeScore),
      title,
      this.formatMonthYear(year),
      activeScore,
      `${consScore.toFixed(1)}% – ${optScore.toFixed(1)}% range`
    );
  }

  private static decollideY(
    items: ReadonlyArray<{index: number; desiredY: number}>,
    minY: number,
    maxY: number,
    minGap: number
  ): Map<number, number> {
    const sorted = [...items].sort((a, b) => a.desiredY - b.desiredY);
    const placed = sorted.map(item => ({
      index: item.index,
      y: Math.max(minY, Math.min(maxY, item.desiredY)),
    }));
    for (let i = 1; i < placed.length; i++) {
      if (placed[i].y < placed[i - 1].y + minGap) {
        placed[i].y = placed[i - 1].y + minGap;
      }
    }
    if (placed.length > 0 && placed[placed.length - 1].y > maxY) {
      placed[placed.length - 1].y = maxY;
      for (let i = placed.length - 2; i >= 0; i--) {
        if (placed[i].y > placed[i + 1].y - minGap) {
          placed[i].y = placed[i + 1].y - minGap;
        }
      }
    }
    const result = new Map<number, number>();
    for (const p of placed) {
      result.set(p.index, Math.max(minY, Math.min(maxY, p.y)));
    }
    return result;
  }

  static buildMultiForecastCard(
    modelId: string,
    title: string,
    seriesInputs: ReadonlyArray<{
      benchmark: BenchmarkKey;
      benchmarkLabel: string;
      benchmarkShortLabel: string;
      lineage: LineageDefinition;
      target: ServerTargetOption | null;
    }>,
    pace: ForecastPace
  ): MultiForecastCardViewModel {
    const {left, right, top, bottom} = FORECAST_CHART_BOX;
    const sx = (yr: number) =>
      left + ((yr - FORECAST_MIN_YEAR) / (FORECAST_MAX_YEAR - FORECAST_MIN_YEAR)) * (right - left);
    const sy = (pct: number) => bottom - (pct / 100) * (bottom - top);
    const toPath = (pts: ReadonlyArray<{year: number; score: number}>) =>
      pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.year).toFixed(1)} ${sy(p.score).toFixed(1)}`)
        .join(' ');

    const built: MultiForecastSeriesViewModel[] = [];

    for (const input of seriesInputs) {
      if (input.benchmark !== 'ifeval') {
        const placeholderTarget: ServerTargetOption = input.target ?? {
          id: '__none__',
          name: '',
          score: 100,
          estimated: false,
        };
        const card = this.buildForecastCard(input.lineage, placeholderTarget, pace, input.benchmark);
        const hasTarget = input.target !== null;
        built.push({
          benchmark: input.benchmark,
          benchmarkLabel: input.benchmarkLabel,
          benchmarkShortLabel: input.benchmarkShortLabel,
          hasForecast: true,
          lineage: input.lineage,
          hasHistory: card.hasHistory,
          nowScore: card.nowScore,
          endScore: card.endScore,
          learnedSlope: card.learnedSlope,
          fitR2: card.fitR2,
          nextYearGain: card.nextYearGain,
          pointsUsed: card.pointsUsed,
          histPath: card.histPath,
          activeForecastPath: card.activeForecastPath,
          altForecastPaths: card.altForecastPaths,
          conePolygonPoints: card.conePolygonPoints,
          forecastZoneX: card.forecastZoneX,
          target: input.target,
          targetY: hasTarget ? card.targetY : null,
          targetLabelY: hasTarget ? Math.max(top + 10, card.targetY - 6) : null,
          targetLabel: hasTarget ? card.targetLabel : null,
          startDot: card.startDot,
          midDots: card.midDots,
          nowDot: card.nowDot,
          endDot: card.endDot,
          endLabelY: hasTarget
            ? card.endLabelAbove
              ? card.endDot.y - 9
              : card.endDot.y + 16
            : card.endDot.y >= 24
              ? card.endDot.y - 9
              : card.endDot.y + 16,
          crossoverDot: hasTarget ? card.crossoverDot : null,
          nowLabelAbove: hasTarget
            ? card.nowLabelAbove
            : card.hasHistory &&
              card.nowDot.x - card.startDot.x < 135 &&
              Math.abs(card.nowDot.y - card.startDot.y) < 18,
          endLabelAbove: hasTarget ? card.endLabelAbove : card.endDot.y >= 24,
        });
      } else {
        const pts = input.lineage.points;
        const first = pts[0];
        const last = pts[pts.length - 1];
        const hasHistory = pts.length >= 2;
        const startDot: ForecastPointViewModel = {
          x: sx(first.year),
          y: sy(first.score),
          year: first.year,
          score: first.score,
          label: first.label,
          date: first.date,
          kind: 'start',
        };
        const midDots: ForecastPointViewModel[] = pts.slice(1, -1).map(p => ({
          x: sx(p.year),
          y: sy(p.score),
          year: p.year,
          score: p.score,
          label: p.label,
          date: p.date,
          kind: 'mid',
        }));
        const nowDot: ForecastPointViewModel = {
          x: sx(last.year),
          y: sy(last.score),
          year: last.year,
          score: last.score,
          label: last.label,
          date: last.date,
          kind: 'now',
        };
        const nowLabelAbove =
          hasHistory &&
          nowDot.x - startDot.x < 135 &&
          Math.abs(nowDot.y - startDot.y) < 18 &&
          nowDot.y > top + 20;

        built.push({
          benchmark: input.benchmark,
          benchmarkLabel: input.benchmarkLabel,
          benchmarkShortLabel: input.benchmarkShortLabel,
          hasForecast: false,
          lineage: input.lineage,
          hasHistory,
          nowScore: last.score,
          endScore: null,
          learnedSlope: null,
          fitR2: null,
          nextYearGain: null,
          pointsUsed: pts.length,
          histPath: hasHistory ? toPath(pts) : '',
          activeForecastPath: '',
          altForecastPaths: [],
          conePolygonPoints: '',
          forecastZoneX: sx(last.year),
          target: null,
          targetY: null,
          targetLabelY: null,
          targetLabel: null,
          startDot,
          midDots,
          nowDot,
          endDot: null,
          endLabelY: Math.max(top + 11, Math.min(bottom - 10, nowDot.y + 3.5)),
          crossoverDot: null,
          nowLabelAbove,
          endLabelAbove: false,
        });
      }
    }

    const forecastSeries = built.filter(s => s.hasForecast);
    const hasAnyForecast = forecastSeries.length > 0;
    const forecastZoneX = hasAnyForecast
      ? Math.min(...forecastSeries.map(s => s.forecastZoneX))
      : right;

    // De-collide vertical labels cleanly when 2+ series share the same graph
    if (built.length >= 2) {
      const targetSeries = built
        .map((s, index) => ({s, index}))
        .filter((x): x is {s: MultiForecastSeriesViewModel; index: number} => x.s.targetY !== null)
        .sort((a, b) => a.s.targetY! - b.s.targetY!);

      let prevTargetLabelY = -Infinity;
      for (const item of targetSeries) {
        const ty = item.s.targetY!;
        let labelY = Math.max(top + 10, ty - 5);
        if (labelY < prevTargetLabelY + 14) {
          labelY = Math.max(prevTargetLabelY + 14, ty + 11);
        }
        labelY = Math.min(bottom - 14, labelY);
        item.s.targetLabelY = labelY;
        prevTargetLabelY = labelY;
      }

      const endCandidates = built
        .map((s, index) => ({s, index}))
        .filter(x => x.s.hasForecast && x.s.endDot !== null)
        .map(x => ({index: x.index, desiredY: x.s.endDot!.y + 3.5}));

      const resolvedEndY = this.decollideY(endCandidates, top + 9, bottom - 18, 17);
      for (const [idx, yVal] of resolvedEndY.entries()) {
        built[idx].endLabelY = yVal;
      }
    }

    return {
      modelId,
      title,
      forecastZoneX,
      hasAnyForecast,
      series: built,
    };
  }

  static evaluateMultiForecastHover(
    card: MultiForecastCardViewModel,
    rawYear: number,
    pace: ForecastPace
  ): MultiForecastHoverPopover | null {
    if (card.series.length === 0) {
      return null;
    }

    const {left, right, top, bottom, width, height} = FORECAST_CHART_BOX;
    const sx = (yr: number) =>
      left + ((yr - FORECAST_MIN_YEAR) / (FORECAST_MAX_YEAR - FORECAST_MIN_YEAR)) * (right - left);
    const sy = (pct: number) => bottom - (pct / 100) * (bottom - top);
    const year = Math.max(FORECAST_MIN_YEAR, Math.min(FORECAST_MAX_YEAR, rawYear));

    const formatDelta = (
      score: number,
      target: ServerTargetOption | null
    ): {text: string | null; positive: boolean} => {
      if (!target) {
        return {text: null, positive: false};
      }
      const d = score - target.score;
      const positive = d >= 0;
      return {
        text: positive ? `+${d.toFixed(1)} pts` : `−${Math.abs(d).toFixed(1)} pts`,
        positive,
      };
    };

    const paceTitle =
      pace === 'optimistic'
        ? 'Optimistic S-curve'
        : pace === 'moderate'
          ? 'Moderate S-curve'
          : 'Conservative damped';

    // Single-series card: snap cleanly just like evaluateHoverAtYear
    if (card.series.length === 1) {
      const s = card.series[0];
      const pts = s.lineage.points;
      const last = pts[pts.length - 1];
      let closestPt = pts[0];
      let closestDist = Math.abs(year - closestPt.year);
      for (const p of pts) {
        const dist = Math.abs(year - p.year);
        if (dist < closestDist) {
          closestPt = p;
          closestDist = dist;
        }
      }

      if (!s.hasForecast || year <= last.year || closestDist <= 0.14) {
        const x = sx(closestPt.year);
        const y = sy(closestPt.score);
        const delta = formatDelta(closestPt.score, s.target);
        const leftPct = (x / width) * 100;
        const topPct = (y / height) * 100;
        return {
          cardId: card.modelId,
          title: closestPt.label,
          dateLabel: closestPt.date,
          x,
          leftPct,
          topPct,
          alignRight: leftPct > 56,
          rows: [
            {
              benchmark: s.benchmark,
              benchmarkLabel: s.benchmarkLabel,
              kind: 'verified',
              x,
              y,
              score: closestPt.score,
              rangeText: null,
              deltaFormatted: delta.text,
              deltaPositive: delta.positive,
              targetName: s.target?.name ?? null,
              subtitle: s.target ? `Verified · vs ${s.target.name}` : 'Verified score',
            },
          ],
        };
      }

      const fit = this.fitLineageTrend(s.lineage, s.benchmark as ForecastBenchmarkKey);
      if (s.target && s.crossoverDot && Math.abs(year - s.crossoverDot.year) <= 0.14) {
        const dt = s.crossoverDot.year - last.year;
        const cons = this.projectScore(last.score, dt, fit.conservativeRate, FORECAST_PHI_CONSERVATIVE);
        const opt = this.projectScore(last.score, dt, fit.optimisticRate, FORECAST_PHI_OPTIMISTIC);
        const delta = formatDelta(s.target.score, s.target);
        const leftPct = (s.crossoverDot.x / width) * 100;
        const topPct = (s.crossoverDot.y / height) * 100;
        return {
          cardId: card.modelId,
          title: s.crossoverDot.label,
          dateLabel: s.crossoverDot.date,
          x: s.crossoverDot.x,
          leftPct,
          topPct,
          alignRight: leftPct > 56,
          rows: [
            {
              benchmark: s.benchmark,
              benchmarkLabel: s.benchmarkLabel,
              kind: 'projected',
              x: s.crossoverDot.x,
              y: s.crossoverDot.y,
              score: s.target.score,
              rangeText: `${cons.toFixed(1)}% – ${opt.toFixed(1)}% range`,
              deltaFormatted: delta.text,
              deltaPositive: delta.positive,
              targetName: s.target.name,
              subtitle: `${cons.toFixed(1)}% – ${opt.toFixed(1)}% range`,
            },
          ],
        };
      }

      const dt = year - last.year;
      const consScore = this.projectScore(last.score, dt, fit.conservativeRate, FORECAST_PHI_CONSERVATIVE);
      const modScore = this.projectScore(last.score, dt, fit.moderateRate, FORECAST_PHI_MODERATE);
      const optScore = this.projectScore(last.score, dt, fit.optimisticRate, FORECAST_PHI_OPTIMISTIC);
      const activeScore =
        pace === 'optimistic' ? optScore : pace === 'moderate' ? modScore : consScore;
      const x = sx(year);
      const y = sy(activeScore);
      const delta = formatDelta(activeScore, s.target);
      const leftPct = (x / width) * 100;
      const topPct = (y / height) * 100;
      return {
        cardId: card.modelId,
        title: paceTitle,
        dateLabel: this.formatMonthYear(year),
        x,
        leftPct,
        topPct,
        alignRight: leftPct > 56,
        rows: [
          {
            benchmark: s.benchmark,
            benchmarkLabel: s.benchmarkLabel,
            kind: 'projected',
            x,
            y,
            score: activeScore,
            rangeText: `${consScore.toFixed(1)}% – ${optScore.toFixed(1)}% range`,
            deltaFormatted: delta.text,
            deltaPositive: delta.positive,
            targetName: s.target?.name ?? null,
            subtitle: `${consScore.toFixed(1)}% – ${optScore.toFixed(1)}% range`,
          },
        ],
      };
    }

    // Multi-series card: snap to nearest shared verified milestone or crossover, else scrub all curves
    const allVerifiedPts = card.series.flatMap(s => s.lineage.points);
    let nearestVerifiedPt = allVerifiedPts[0];
    let nearestVerifiedDist = Math.abs(year - nearestVerifiedPt.year);
    for (const p of allVerifiedPts) {
      const dist = Math.abs(year - p.year);
      if (dist < nearestVerifiedDist) {
        nearestVerifiedPt = p;
        nearestVerifiedDist = dist;
      }
    }

    const earliestYear = Math.min(...allVerifiedPts.map(p => p.year));
    const latestVerifiedYear = Math.max(...allVerifiedPts.map(p => p.year));

    let evalYear = year;
    let snappedVerifiedLabel: string | null = null;
    let snappedVerifiedDate: string | null = null;

    if (!card.hasAnyForecast && year > latestVerifiedYear) {
      evalYear = nearestVerifiedPt.year;
      snappedVerifiedLabel = nearestVerifiedPt.label;
      snappedVerifiedDate = nearestVerifiedPt.date;
    } else if (year < earliestYear) {
      evalYear = earliestYear;
      snappedVerifiedLabel = nearestVerifiedPt.label;
      snappedVerifiedDate = nearestVerifiedPt.date;
    } else if (nearestVerifiedDist <= 0.14) {
      evalYear = nearestVerifiedPt.year;
      snappedVerifiedLabel = nearestVerifiedPt.label;
      snappedVerifiedDate = nearestVerifiedPt.date;
    } else {
      let bestCrossDist = Infinity;
      for (const s of card.series) {
        if (s.crossoverDot) {
          const d = Math.abs(year - s.crossoverDot.year);
          if (d <= 0.12 && d < bestCrossDist) {
            bestCrossDist = d;
            evalYear = s.crossoverDot.year;
          }
        }
      }
    }

    const rows: MultiForecastHoverRow[] = [];
    const evalX = sx(evalYear);

    for (const s of card.series) {
      const pts = s.lineage.points;
      const first = pts[0];
      const last = pts[pts.length - 1];

      let closestPt = pts[0];
      let closestDist = Math.abs(evalYear - closestPt.year);
      for (const p of pts) {
        const d = Math.abs(evalYear - p.year);
        if (d < closestDist) {
          closestPt = p;
          closestDist = d;
        }
      }

      if (closestDist <= 0.14) {
        const delta = formatDelta(closestPt.score, s.target);
        rows.push({
          benchmark: s.benchmark,
          benchmarkLabel: s.benchmarkShortLabel,
          kind: 'verified',
          x: sx(closestPt.year),
          y: sy(closestPt.score),
          score: closestPt.score,
          rangeText: null,
          deltaFormatted: delta.text,
          deltaPositive: delta.positive,
          targetName: s.target?.name ?? null,
          subtitle: `${closestPt.label} (${closestPt.date})`,
        });
        continue;
      }

      if (evalYear > first.year && evalYear < last.year) {
        let segIdx = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          if (evalYear >= pts[i].year && evalYear <= pts[i + 1].year) {
            segIdx = i;
            break;
          }
        }
        const a = pts[segIdx];
        const b = pts[segIdx + 1];
        const span = Math.max(1e-6, b.year - a.year);
        const frac = (evalYear - a.year) / span;
        const interpScore = a.score + frac * (b.score - a.score);
        const delta = formatDelta(interpScore, s.target);
        rows.push({
          benchmark: s.benchmark,
          benchmarkLabel: s.benchmarkShortLabel,
          kind: 'verified',
          x: evalX,
          y: sy(interpScore),
          score: interpScore,
          rangeText: null,
          deltaFormatted: delta.text,
          deltaPositive: delta.positive,
          targetName: s.target?.name ?? null,
          subtitle: `${a.label} → ${b.label}`,
        });
        continue;
      }

      if (evalYear > last.year && s.hasForecast) {
        const fit = this.fitLineageTrend(s.lineage, s.benchmark as ForecastBenchmarkKey);
        const dt = evalYear - last.year;
        const consScore = this.projectScore(last.score, dt, fit.conservativeRate, FORECAST_PHI_CONSERVATIVE);
        const modScore = this.projectScore(last.score, dt, fit.moderateRate, FORECAST_PHI_MODERATE);
        const optScore = this.projectScore(last.score, dt, fit.optimisticRate, FORECAST_PHI_OPTIMISTIC);
        const activeScore =
          pace === 'optimistic' ? optScore : pace === 'moderate' ? modScore : consScore;
        const delta = formatDelta(activeScore, s.target);
        rows.push({
          benchmark: s.benchmark,
          benchmarkLabel: s.benchmarkShortLabel,
          kind: 'projected',
          x: evalX,
          y: sy(activeScore),
          score: activeScore,
          rangeText: `${consScore.toFixed(1)}–${optScore.toFixed(1)}%`,
          deltaFormatted: delta.text,
          deltaPositive: delta.positive,
          targetName: s.target?.name ?? null,
          subtitle: s.target
            ? `vs ${s.target.name} · ${consScore.toFixed(1)}–${optScore.toFixed(1)}%`
            : `${consScore.toFixed(1)}–${optScore.toFixed(1)}% range`,
        });
      }
    }

    if (rows.length === 0) {
      return null;
    }

    const avgY = rows.reduce((sum, r) => sum + r.y, 0) / rows.length;
    const leftPct = (evalX / width) * 100;
    const topPct = (avgY / height) * 100;
    const anyProjected = rows.some(r => r.kind === 'projected');

    return {
      cardId: card.modelId,
      title: snappedVerifiedLabel ?? (anyProjected ? paceTitle : card.title),
      dateLabel: snappedVerifiedDate ?? this.formatMonthYear(evalYear),
      x: evalX,
      leftPct,
      topPct,
      alignRight: leftPct > 54,
      rows,
    };
  }

  static buildDumbbellRows(
    entries: ReadonlyArray<
      | {kind: 'lineage'; lineage: LineageDefinition}
      | {kind: 'single'; id: string; title: string; date: string; year: number; score: number}
      | {kind: 'no-data'; id: string; title: string; sub?: string}
    >
  ): DumbbellRowViewModel[] {
    const { left, right, top, rowHeight } = DUMBBELL_CHART_BOX;
    const sx = (pct: number) => left + (Math.max(0, Math.min(100, pct)) / 100) * (right - left);
    const centerTrackX = (left + right) / 2;

    return entries.map((entry, index) => {
      const cy = top + index * rowHeight + 36;

      if (entry.kind === 'no-data') {
        return {
          id: entry.id,
          title: entry.title,
          sub: entry.sub ?? '',
          dateSpan: '',
          shortSpan: '',
          kind: 'no-data',
          oldScore: 0,
          newScore: 0,
          gain: 0,
          gainFormatted: '',
          oldLabel: '',
          newLabel: entry.title,
          oldDate: '',
          newDate: '',
          x1: centerTrackX,
          x2: centerTrackX,
          minX: centerTrackX,
          maxX: centerTrackX,
          midX: centerTrackX,
          startLabelX: centerTrackX,
          startLabelAnchor: 'end',
          endLabelX: centerTrackX,
          endLabelAnchor: 'start',
          showArrowHead: false,
          intermediateDots: [],
          allPoints: [],
          segments: [],
          allPointsSummary: `${entry.title}: No data for this benchmark`,
          cy,
        };
      }

      if (entry.kind === 'single') {
        const x = sx(entry.score);
        return {
          id: entry.id,
          title: entry.title,
          sub: entry.date,
          dateSpan: entry.date,
          shortSpan: String(Math.floor(entry.year)),
          kind: 'single',
          oldScore: entry.score,
          newScore: entry.score,
          gain: 0,
          gainFormatted: '',
          oldLabel: entry.title,
          newLabel: entry.title,
          oldDate: entry.date,
          newDate: entry.date,
          x1: x,
          x2: x,
          minX: x,
          maxX: x,
          midX: x,
          startLabelX: x - 10,
          startLabelAnchor: 'end',
          endLabelX: x + 10,
          endLabelAnchor: 'start',
          showArrowHead: false,
          intermediateDots: [],
          allPoints: [{x, score: entry.score, label: entry.title, date: entry.date}],
          segments: [],
          allPointsSummary: `${entry.title} (${entry.date}): ${entry.score.toFixed(1)}%`,
          cy,
        };
      }

      const lineage = entry.lineage;
      const pts = lineage.points;
      const first = pts[0];
      const last = pts[pts.length - 1];
      const allPoints: DumbbellPointViewModel[] = pts.map(p => ({
        x: sx(p.score),
        score: p.score,
        label: p.label,
        date: p.date,
      }));
      const x1 = allPoints[0].x;
      const x2 = allPoints[allPoints.length - 1].x;
      const intermediateDots: DumbbellPointViewModel[] = allPoints.slice(1, -1);
      const allXs = [x1, x2, ...intermediateDots.map(d => d.x)];
      const minX = Math.min(...allXs);
      const maxX = Math.max(...allXs);
      const midX = Math.max(left + 36, Math.min(right - 36, (x1 + x2) / 2));
      const gain = last.score - first.score;
      const gainFormatted = gain >= 0 ? `+${gain.toFixed(1)} pts` : `−${Math.abs(gain).toFixed(1)} pts`;
      const dateSpan = first.date && last.date ? `${first.date} → ${last.date}` : '';
      const startYr = Math.floor(first.year);
      const endYr = Math.floor(last.year);
      const shortSpan =
        startYr === endYr ? String(endYr) : `${startYr}–${String(endYr).slice(-2)}`;
      const isForward = x2 >= x1;
      const allPointsSummary =
        pts.map(p => `${p.label} (${p.date}: ${p.score.toFixed(1)}%)`).join(' → ') +
        ` · ${gainFormatted}`;

      const segments: DumbbellSegmentViewModel[] = [];
      const isMultiSegment = pts.length >= 3;
      const topPlaced: Array<{x: number; halfW: number}> = [];
      const bottomPlaced: Array<{x: number; halfW: number}> = [];
      const minGap = 4;

      const overlaps = (
        placed: ReadonlyArray<{x: number; halfW: number}>,
        candX: number,
        halfW: number
      ): boolean => placed.some(p => Math.abs(candX - p.x) < p.halfW + halfW + minGap);

      for (let s = 0; s < pts.length - 1; s++) {
        const from = pts[s];
        const to = pts[s + 1];
        const segGain = to.score - from.score;
        const isPositive = segGain >= 0;
        const gainFull = isPositive
          ? `+${segGain.toFixed(1)} pts`
          : `−${Math.abs(segGain).toFixed(1)} pts`;
        const gainShort = isMultiSegment
          ? isPositive
            ? `+${segGain.toFixed(1)}`
            : `−${Math.abs(segGain).toFixed(1)}`
          : gainFull;
        const pillWidth = isMultiSegment
          ? Math.max(38, Math.round(gainShort.length * 6.8 + 12))
          : 66;
        const halfW = pillWidth / 2;
        const sx1 = sx(from.score);
        const sx2 = sx(to.score);
        let labelX = Math.max(left + halfW, Math.min(right - halfW, (sx1 + sx2) / 2));
        let above = true;

        if (isMultiSegment) {
          if (!overlaps(topPlaced, labelX, halfW)) {
            above = true;
            topPlaced.push({x: labelX, halfW});
          } else if (!overlaps(bottomPlaced, labelX, halfW)) {
            above = false;
            bottomPlaced.push({x: labelX, halfW});
          } else {
            // Rare 3-segment tight cluster: nudge along bottom rail without clipping right edge
            above = false;
            const lastBottom = bottomPlaced[bottomPlaced.length - 1];
            labelX = Math.min(
              right - halfW,
              Math.max(left + halfW, lastBottom.x + lastBottom.halfW + halfW + minGap)
            );
            bottomPlaced.push({x: labelX, halfW});
          }
        }

        segments.push({
          key: `${lineage.id}-seg-${s}`,
          fromLabel: from.label,
          toLabel: to.label,
          fromDate: from.date,
          toDate: to.date,
          fromScore: from.score,
          toScore: to.score,
          gain: segGain,
          gainShort,
          gainFull,
          isPositive,
          x1: sx1,
          x2: sx2,
          labelX,
          pillWidth,
          above,
          tooltip: `${from.label} (${from.score.toFixed(1)}%) → ${to.label} (${to.score.toFixed(1)}%): ${gainFull}`,
        });
      }

      return {
        id: lineage.id,
        title: lineage.title,
        sub: lineage.dumbbellSub,
        dateSpan,
        shortSpan,
        kind: 'lineage',
        oldScore: first.score,
        newScore: last.score,
        gain,
        gainFormatted,
        oldLabel: first.label,
        newLabel: last.label,
        oldDate: first.date,
        newDate: last.date,
        x1,
        x2,
        minX,
        maxX,
        midX,
        startLabelX: isForward ? minX - 10 : maxX + 10,
        startLabelAnchor: isForward ? 'end' : 'start',
        endLabelX: isForward ? maxX + 10 : minX - 10,
        endLabelAnchor: isForward ? 'start' : 'end',
        showArrowHead: Math.abs(x2 - x1) >= 12,
        intermediateDots,
        allPoints,
        segments,
        allPointsSummary,
        cy,
      };
    });
  }

  static evaluateDumbbellHover(
    rows: ReadonlyArray<DumbbellRowViewModel>,
    svgX: number,
    svgY: number
  ): DumbbellHoverPopover | null {
    const { left, right, top, rowHeight } = DUMBBELL_CHART_BOX;
    const rowIndex = Math.floor((svgY - top) / rowHeight);
    if (rowIndex < 0 || rowIndex >= rows.length) {
      return null;
    }

    const row = rows[rowIndex];
    if (row.kind === 'no-data' || svgX < left - 32) {
      return null;
    }

    const rowTop = top + rowIndex * rowHeight + 2;
    const rowBottom = rowTop + rowHeight - 6;
    const trackMid = (left + right) / 2;

    if (row.kind === 'single') {
      return {
        rowId: row.id,
        rowIndex,
        kind: 'milestone',
        x: row.x2,
        y: row.cy,
        anchorX: row.x2,
        rowTop,
        rowBottom,
        leftPx: 0,
        topPx: 0,
        alignRight: row.x2 > trackMid + 40,
        title: row.title,
        dateLabel: row.oldDate,
        primaryValue: `${row.newScore.toFixed(1)}%`,
        primaryTone: 'local',
        deltaFormatted: 'Single',
        deltaTone: 'muted',
        subtitle: 'Verified release',
      };
    }

    // 1. Check if pointer is hovering directly over a segment gain pill
    for (const seg of row.segments) {
      const inVertBand = seg.above
        ? svgY >= row.cy - 30 && svgY <= row.cy - 7
        : svgY >= row.cy + 7 && svgY <= row.cy + 30;
      const inHorizBand = Math.abs(svgX - seg.labelX) <= seg.pillWidth / 2 + 5;
      if (inVertBand && inHorizBand) {
        const shortDate = (d: string) => d.replace(/\b20(\d{2})\b/, "'$1");
        const dateSpan =
          seg.fromDate && seg.toDate
            ? `${shortDate(seg.fromDate)} → ${shortDate(seg.toDate)}`
            : row.dateSpan;
        const fromParts = seg.fromLabel.split(' ');
        const toParts = seg.toLabel.split(' ');
        const compactTo =
          fromParts.length > 1 && toParts.length > 1 && fromParts[0] === toParts[0]
            ? toParts.slice(1).join(' ')
            : seg.toLabel;
        return {
          rowId: row.id,
          rowIndex,
          kind: 'segment',
          x: seg.x2,
          y: row.cy,
          anchorX: seg.labelX,
          rowTop,
          rowBottom,
          leftPx: 0,
          topPx: 0,
          alignRight: seg.labelX > trackMid + 40,
          title: `${seg.fromLabel} → ${compactTo}`,
          dateLabel: dateSpan,
          primaryValue: seg.gainFull,
          primaryTone: seg.isPositive ? 'win' : 'neg',
          deltaFormatted: `${seg.fromScore.toFixed(1)}% → ${seg.toScore.toFixed(1)}%`,
          deltaTone: 'muted',
          subtitle:
            row.segments.length > 1
              ? `Segment gain · ${row.gainFormatted} overall`
              : 'Total verified improvement',
        };
      }
    }

    // 2. Otherwise snap cleanly to the nearest milestone dot along that lineage
    const pts = row.allPoints;
    if (pts.length === 0) {
      return null;
    }

    let bestIdx = 0;
    let bestDist = Math.abs(svgX - pts[0].x);
    for (let i = 1; i < pts.length; i++) {
      const dist = Math.abs(svgX - pts[i].x);
      if (dist <= bestDist) {
        bestIdx = i;
        bestDist = dist;
      }
    }

    const pt = pts[bestIdx];
    let deltaFormatted = 'Baseline';
    let deltaTone: 'win' | 'neg' | 'muted' = 'muted';
    let subtitle = `Start of lineage · ${row.gainFormatted} overall`;

    if (bestIdx > 0) {
      const prev = pts[bestIdx - 1];
      const stepGain = pt.score - prev.score;
      const positive = stepGain >= 0;
      deltaFormatted = positive
        ? `+${stepGain.toFixed(1)} pts`
        : `−${Math.abs(stepGain).toFixed(1)} pts`;
      deltaTone = positive ? 'win' : 'neg';
      subtitle = `From ${prev.label} (${prev.score.toFixed(1)}%)`;
    }

    return {
      rowId: row.id,
      rowIndex,
      kind: 'milestone',
      x: pt.x,
      y: row.cy,
      anchorX: pt.x,
      rowTop,
      rowBottom,
      leftPx: 0,
      topPx: 0,
      alignRight: pt.x > trackMid + 40,
      title: pt.label,
      dateLabel: pt.date,
      primaryValue: `${pt.score.toFixed(1)}%`,
      primaryTone: 'local',
      deltaFormatted,
      deltaTone,
      subtitle,
    };
  }

  static buildMultiDumbbellLayout(
    groupInputs: ReadonlyArray<{
      modelId: string;
      title: string;
      meta: string;
      lanes: ReadonlyArray<
        | {kind: 'lineage'; benchmark: BenchmarkKey; benchmarkLabel: string; lineage: LineageDefinition}
        | {
            kind: 'single';
            benchmark: BenchmarkKey;
            benchmarkLabel: string;
            date: string;
            year: number;
            score: number;
          }
        | {
            kind: 'no-data';
            benchmark?: BenchmarkKey;
            benchmarkLabel?: string;
            pillText?: string;
            sub?: string;
          }
      >;
    }>,
    showBenchmarkCol: boolean
  ): MultiDumbbellLayoutViewModel {
    const width = showBenchmarkCol ? 1120 : 1020;
    const colBenchX = showBenchmarkCol ? 178 : 0;
    const colGainX = showBenchmarkCol ? 418 : 266;
    const trackLeft = showBenchmarkCol ? 434 : 282;
    const trackRight = showBenchmarkCol ? 1094 : 970;
    const top = showBenchmarkCol ? 30 : 26;
    const laneHeight = showBenchmarkCol ? 60 : 68;
    const noDataHeight = showBenchmarkCol ? 32 : 56;
    const groupPad = showBenchmarkCol ? 8 : 4;
    const bottomPad = 24;

    const sx = (pct: number) =>
      trackLeft + (Math.max(0, Math.min(100, pct)) / 100) * (trackRight - trackLeft);
    const centerTrackX = (trackLeft + trackRight) / 2;

    const groups: MultiDumbbellGroupViewModel[] = [];
    const flatLanes: MultiDumbbellLaneViewModel[] = [];
    let y = top;

    for (const grp of groupInputs) {
      if (grp.lanes.length === 0) {
        continue;
      }

      const y0 = y;
      const builtLanes: MultiDumbbellLaneViewModel[] = [];

      for (const entry of grp.lanes) {
        const h = entry.kind === 'no-data' ? noDataHeight : laneHeight;
        const laneY0 = y;
        const laneY1 = y + h;
        const cy = laneY0 + h / 2;
        y = laneY1;

        if (entry.kind === 'no-data') {
          const emptyPillText =
            entry.pillText ??
            (entry.benchmarkLabel
              ? `No ${entry.benchmarkLabel} data`
              : 'No data for this benchmark');
          const emptyPillWidth = Math.max(128, Math.round(emptyPillText.length * 6.2 + 24));
          const lane: MultiDumbbellLaneViewModel = {
            key: `${grp.modelId}::${entry.benchmark ?? 'no-data'}::empty`,
            modelId: grp.modelId,
            modelTitle: grp.title,
            benchmark: entry.benchmark ?? null,
            benchmarkLabel: entry.benchmarkLabel ?? '',
            sub: entry.sub ?? grp.meta,
            dateSpan: '',
            shortSpan: '',
            kind: 'no-data',
            oldScore: 0,
            newScore: 0,
            gain: 0,
            gainFormatted: '',
            oldLabel: '',
            newLabel: grp.title,
            oldDate: '',
            newDate: '',
            x1: centerTrackX,
            x2: centerTrackX,
            minX: centerTrackX,
            maxX: centerTrackX,
            midX: centerTrackX,
            startLabelX: centerTrackX,
            startLabelAnchor: 'end',
            endLabelX: centerTrackX,
            endLabelAnchor: 'start',
            showArrowHead: false,
            intermediateDots: [],
            allPoints: [],
            segments: [],
            allPointsSummary: `${grp.title}: ${emptyPillText}`,
            emptyPillText,
            emptyPillWidth,
            y0: laneY0,
            y1: laneY1,
            cy,
          };
          builtLanes.push(lane);
          flatLanes.push(lane);
          continue;
        }

        if (entry.kind === 'single') {
          const x = sx(entry.score);
          const lane: MultiDumbbellLaneViewModel = {
            key: `${grp.modelId}::${entry.benchmark}`,
            modelId: grp.modelId,
            modelTitle: grp.title,
            benchmark: entry.benchmark,
            benchmarkLabel: entry.benchmarkLabel,
            sub: entry.date,
            dateSpan: entry.date,
            shortSpan: String(Math.floor(entry.year)),
            kind: 'single',
            oldScore: entry.score,
            newScore: entry.score,
            gain: 0,
            gainFormatted: '',
            oldLabel: grp.title,
            newLabel: grp.title,
            oldDate: entry.date,
            newDate: entry.date,
            x1: x,
            x2: x,
            minX: x,
            maxX: x,
            midX: x,
            startLabelX: x - 10,
            startLabelAnchor: 'end',
            endLabelX: x + 10,
            endLabelAnchor: 'start',
            showArrowHead: false,
            intermediateDots: [],
            allPoints: [{x, score: entry.score, label: grp.title, date: entry.date}],
            segments: [],
            allPointsSummary: `${grp.title} (${entry.benchmarkLabel}, ${entry.date}): ${entry.score.toFixed(1)}%`,
            y0: laneY0,
            y1: laneY1,
            cy,
          };
          builtLanes.push(lane);
          flatLanes.push(lane);
          continue;
        }

        const lineage = entry.lineage;
        const pts = lineage.points;
        const first = pts[0];
        const last = pts[pts.length - 1];
        const allPoints: DumbbellPointViewModel[] = pts.map(p => ({
          x: sx(p.score),
          score: p.score,
          label: p.label,
          date: p.date,
        }));
        const x1 = allPoints[0].x;
        const x2 = allPoints[allPoints.length - 1].x;
        const intermediateDots = allPoints.slice(1, -1);
        const allXs = [x1, x2, ...intermediateDots.map(d => d.x)];
        const minX = Math.min(...allXs);
        const maxX = Math.max(...allXs);
        const midX = Math.max(trackLeft + 36, Math.min(trackRight - 36, (x1 + x2) / 2));
        const gain = last.score - first.score;
        const gainFormatted =
          gain >= 0 ? `+${gain.toFixed(1)} pts` : `−${Math.abs(gain).toFixed(1)} pts`;
        const dateSpan = first.date && last.date ? `${first.date} → ${last.date}` : '';
        const startYr = Math.floor(first.year);
        const endYr = Math.floor(last.year);
        const shortSpan =
          startYr === endYr ? String(endYr) : `${startYr}–${String(endYr).slice(-2)}`;
        const isForward = x2 >= x1;
        const allPointsSummary =
          `${entry.benchmarkLabel}: ` +
          pts.map(p => `${p.label} (${p.date}: ${p.score.toFixed(1)}%)`).join(' → ') +
          ` · ${gainFormatted}`;

        const segments: DumbbellSegmentViewModel[] = [];
        const isMultiSegment = pts.length >= 3;
        const topPlaced: Array<{x: number; halfW: number}> = [];
        const bottomPlaced: Array<{x: number; halfW: number}> = [];
        const minGap = 4;

        const overlaps = (
          placed: ReadonlyArray<{x: number; halfW: number}>,
          candX: number,
          halfW: number
        ): boolean => placed.some(p => Math.abs(candX - p.x) < p.halfW + halfW + minGap);

        for (let s = 0; s < pts.length - 1; s++) {
          const from = pts[s];
          const to = pts[s + 1];
          const segGain = to.score - from.score;
          const isPositive = segGain >= 0;
          const gainFull = isPositive
            ? `+${segGain.toFixed(1)} pts`
            : `−${Math.abs(segGain).toFixed(1)} pts`;
          const gainShort = isMultiSegment
            ? isPositive
              ? `+${segGain.toFixed(1)}`
              : `−${Math.abs(segGain).toFixed(1)}`
            : gainFull;
          const pillWidth = isMultiSegment
            ? Math.max(36, Math.round(gainShort.length * 6.6 + 11))
            : 64;
          const halfW = pillWidth / 2;
          const sx1 = sx(from.score);
          const sx2 = sx(to.score);
          let labelX = Math.max(trackLeft + halfW, Math.min(trackRight - halfW, (sx1 + sx2) / 2));
          let above = true;

          if (isMultiSegment) {
            if (isPositive && !overlaps(topPlaced, labelX, halfW)) {
              above = true;
              topPlaced.push({x: labelX, halfW});
            } else if (!overlaps(bottomPlaced, labelX, halfW)) {
              above = false;
              bottomPlaced.push({x: labelX, halfW});
            } else if (!overlaps(topPlaced, labelX, halfW)) {
              above = true;
              topPlaced.push({x: labelX, halfW});
            } else {
              above = false;
              const lastBottom = bottomPlaced[bottomPlaced.length - 1];
              labelX = Math.min(
                trackRight - halfW,
                Math.max(trackLeft + halfW, lastBottom.x + lastBottom.halfW + halfW + minGap)
              );
              bottomPlaced.push({x: labelX, halfW});
            }
          }

          segments.push({
            key: `${grp.modelId}-${entry.benchmark}-seg-${s}`,
            fromLabel: from.label,
            toLabel: to.label,
            fromDate: from.date,
            toDate: to.date,
            fromScore: from.score,
            toScore: to.score,
            gain: segGain,
            gainShort,
            gainFull,
            isPositive,
            x1: sx1,
            x2: sx2,
            labelX,
            pillWidth,
            above,
            tooltip: `${entry.benchmarkLabel} · ${from.label} (${from.score.toFixed(1)}%) → ${to.label} (${to.score.toFixed(1)}%): ${gainFull}`,
          });
        }

        const lane: MultiDumbbellLaneViewModel = {
          key: `${grp.modelId}::${entry.benchmark}`,
          modelId: grp.modelId,
          modelTitle: grp.title,
          benchmark: entry.benchmark,
          benchmarkLabel: entry.benchmarkLabel,
          sub: lineage.dumbbellSub,
          dateSpan,
          shortSpan,
          kind: 'lineage',
          oldScore: first.score,
          newScore: last.score,
          gain,
          gainFormatted,
          oldLabel: first.label,
          newLabel: last.label,
          oldDate: first.date,
          newDate: last.date,
          x1,
          x2,
          minX,
          maxX,
          midX,
          startLabelX: isForward ? minX - 10 : maxX + 10,
          startLabelAnchor: isForward ? 'end' : 'start',
          endLabelX: isForward ? maxX + 10 : minX - 10,
          endLabelAnchor: isForward ? 'start' : 'end',
          showArrowHead: Math.abs(x2 - x1) >= 12,
          intermediateDots,
          allPoints,
          segments,
          allPointsSummary,
          y0: laneY0,
          y1: laneY1,
          cy,
        };
        builtLanes.push(lane);
        flatLanes.push(lane);
      }

      const y1 = y;
      groups.push({
        modelId: grp.modelId,
        title: grp.title,
        meta: grp.meta,
        hasData: builtLanes.some(l => l.kind !== 'no-data'),
        y0,
        y1,
        midY: (y0 + y1) / 2,
        lanes: builtLanes,
      });
      y += groupPad;
    }

    const gridBottom = groups.length > 0 ? groups[groups.length - 1].y1 : top + laneHeight;
    const height = gridBottom + bottomPad;

    return {
      width,
      height,
      showBenchmarkCol,
      colBenchX,
      colGainX,
      trackLeft,
      trackRight,
      top,
      gridBottom,
      groups,
      lanes: flatLanes,
    };
  }

  static evaluateMultiDumbbellHover(
    layout: MultiDumbbellLayoutViewModel,
    svgX: number,
    svgY: number
  ): DumbbellHoverPopover | null {
    const laneIndex = layout.lanes.findIndex(l => svgY >= l.y0 && svgY <= l.y1);
    if (laneIndex < 0) {
      return null;
    }

    const lane = layout.lanes[laneIndex];
    if (lane.kind === 'no-data' || svgX < layout.trackLeft - 32) {
      return null;
    }

    const rowTop = lane.y0 + 2;
    const rowBottom = lane.y1 - 2;
    const trackMid = (layout.trackLeft + layout.trackRight) / 2;

    if (lane.kind === 'single') {
      return {
        rowId: lane.key,
        rowIndex: laneIndex,
        benchmark: lane.benchmark ?? undefined,
        benchmarkLabel: lane.benchmarkLabel,
        kind: 'milestone',
        x: lane.x2,
        y: lane.cy,
        anchorX: lane.x2,
        rowTop,
        rowBottom,
        leftPx: 0,
        topPx: 0,
        alignRight: lane.x2 > trackMid + 40,
        title: lane.modelTitle,
        dateLabel: lane.oldDate,
        primaryValue: `${lane.newScore.toFixed(1)}%`,
        primaryTone: 'local',
        deltaFormatted: 'Single',
        deltaTone: 'muted',
        subtitle: lane.benchmarkLabel ? `${lane.benchmarkLabel} · Verified release` : 'Verified release',
      };
    }

    for (const seg of lane.segments) {
      const inVertBand = seg.above
        ? svgY >= lane.cy - 28 && svgY <= lane.cy - 6
        : svgY >= lane.cy + 6 && svgY <= lane.cy + 28;
      const inHorizBand = Math.abs(svgX - seg.labelX) <= seg.pillWidth / 2 + 5;
      if (inVertBand && inHorizBand) {
        const shortDate = (d: string) => d.replace(/\b20(\d{2})\b/, "'$1");
        const dateSpan =
          seg.fromDate && seg.toDate
            ? `${shortDate(seg.fromDate)} → ${shortDate(seg.toDate)}`
            : lane.dateSpan;
        const fromParts = seg.fromLabel.split(' ');
        const toParts = seg.toLabel.split(' ');
        const compactTo =
          fromParts.length > 1 && toParts.length > 1 && fromParts[0] === toParts[0]
            ? toParts.slice(1).join(' ')
            : seg.toLabel;
        return {
          rowId: lane.key,
          rowIndex: laneIndex,
          benchmark: lane.benchmark ?? undefined,
          benchmarkLabel: lane.benchmarkLabel,
          kind: 'segment',
          x: seg.x2,
          y: lane.cy,
          anchorX: seg.labelX,
          rowTop,
          rowBottom,
          leftPx: 0,
          topPx: 0,
          alignRight: seg.labelX > trackMid + 40,
          title: `${seg.fromLabel} → ${compactTo}`,
          dateLabel: dateSpan,
          primaryValue: seg.gainFull,
          primaryTone: seg.isPositive ? 'win' : 'neg',
          deltaFormatted: `${seg.fromScore.toFixed(1)}% → ${seg.toScore.toFixed(1)}%`,
          deltaTone: 'muted',
          subtitle:
            lane.segments.length > 1
              ? `Segment gain · ${lane.gainFormatted} overall`
              : 'Total verified improvement',
        };
      }
    }

    const pts = lane.allPoints;
    if (pts.length === 0) {
      return null;
    }

    let bestIdx = 0;
    let bestDist = Math.abs(svgX - pts[0].x);
    for (let i = 1; i < pts.length; i++) {
      const dist = Math.abs(svgX - pts[i].x);
      if (dist <= bestDist) {
        bestIdx = i;
        bestDist = dist;
      }
    }

    const pt = pts[bestIdx];
    let deltaFormatted = 'Baseline';
    let deltaTone: 'win' | 'neg' | 'muted' = 'muted';
    let subtitle = `Start of lineage · ${lane.gainFormatted} overall`;

    if (bestIdx > 0) {
      const prev = pts[bestIdx - 1];
      const stepGain = pt.score - prev.score;
      const positive = stepGain >= 0;
      deltaFormatted = positive
        ? `+${stepGain.toFixed(1)} pts`
        : `−${Math.abs(stepGain).toFixed(1)} pts`;
      deltaTone = positive ? 'win' : 'neg';
      subtitle = `From ${prev.label} (${prev.score.toFixed(1)}%)`;
    }

    return {
      rowId: lane.key,
      rowIndex: laneIndex,
      benchmark: lane.benchmark ?? undefined,
      benchmarkLabel: lane.benchmarkLabel,
      kind: 'milestone',
      x: pt.x,
      y: lane.cy,
      anchorX: pt.x,
      rowTop,
      rowBottom,
      leftPx: 0,
      topPx: 0,
      alignRight: pt.x > trackMid + 40,
      title: pt.label,
      dateLabel: pt.date,
      primaryValue: `${pt.score.toFixed(1)}%`,
      primaryTone: 'local',
      deltaFormatted,
      deltaTone,
      subtitle,
    };
  }
}

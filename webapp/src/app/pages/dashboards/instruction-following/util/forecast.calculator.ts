import {
  DumbbellPointViewModel,
  DumbbellRowViewModel,
  DumbbellSegmentViewModel,
  ForecastHoverPopover,
  ForecastPace,
  ForecastPointViewModel,
  LineageDefinition,
  ModelForecastCardViewModel,
  ServerTargetOption,
} from '../interfaces/instruction-following.interface';

export const FORECAST_CEILING_PCT = 92;
export const FORECAST_MIN_YEAR = 2024.0;
export const FORECAST_MAX_YEAR = 2029.0;

/**
 * Empirically calibrated post-RLVR annual logit improvement rates (at 92% ceiling):
 * - Conservative (0.35/yr): calibrated to verified cloud post-RLVR pairs
 *   (Claude Opus 4.5 -> Fable 5.2: 0.28/yr; OpenAI o3 -> GPT-5.2: 0.41/yr).
 * - Moderate (0.65/yr): calibrated to verified local post-RLVR progress
 *   (Qwen3.5 27B -> Qwen3.8 27B: 0.66/yr).
 *
 * Using explicit empirical post-RLVR scenario rates avoids overstating an N=2
 * extrapolation as a statistical regression and avoids confounding the one-time
 * 2025->2026 Thinking Mode adoption step with recurring annual improvement.
 */
export const POST_RLVR_SLOPE_CONSERVATIVE = 0.35;
export const POST_RLVR_SLOPE_MODERATE = 0.65;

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

  static scenarioSlopes(): { conservative: number; moderate: number } {
    return {
      conservative: POST_RLVR_SLOPE_CONSERVATIVE,
      moderate: POST_RLVR_SLOPE_MODERATE,
    };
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
    pace: ForecastPace
  ): ModelForecastCardViewModel {
    const slopes = this.scenarioSlopes();
    const activeSlope = pace === 'moderate' ? slopes.moderate : slopes.conservative;
    const altSlope = pace === 'moderate' ? slopes.conservative : slopes.moderate;

    const first = lineage.points[0];
    const last = lineage.points[lineage.points.length - 1];
    const lastLogit = this.boundedLogit(last.score);

    const steps = 28;
    const consCurve: Array<{ year: number; score: number }> = [];
    const modCurve: Array<{ year: number; score: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const year = last.year + ((FORECAST_MAX_YEAR - last.year) * i) / steps;
      const dt = year - last.year;
      consCurve.push({ year, score: this.inverseBoundedLogit(lastLogit + slopes.conservative * dt) });
      modCurve.push({ year, score: this.inverseBoundedLogit(lastLogit + slopes.moderate * dt) });
    }

    const activeCurve = pace === 'moderate' ? modCurve : consCurve;
    const altCurve = pace === 'moderate' ? consCurve : modCurve;

    const endScoreConservative = consCurve[consCurve.length - 1].score;
    const endScoreModerate = modCurve[modCurve.length - 1].score;
    const endScore = activeCurve[activeCurve.length - 1].score;

    const { left, right, top, bottom } = FORECAST_CHART_BOX;
    const sx = (yr: number) =>
      left + ((yr - FORECAST_MIN_YEAR) / (FORECAST_MAX_YEAR - FORECAST_MIN_YEAR)) * (right - left);
    const sy = (pct: number) => bottom - (pct / 100) * (bottom - top);

    const toPath = (pts: ReadonlyArray<{ year: number; score: number }>) =>
      pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.year).toFixed(1)} ${sy(p.score).toFixed(1)}`).join(' ');

    const conePolygonPoints = [
      ...consCurve.map(p => `${sx(p.year).toFixed(1)},${sy(p.score).toFixed(1)}`),
      ...[...modCurve].reverse().map(p => `${sx(p.year).toFixed(1)},${sy(p.score).toFixed(1)}`),
    ].join(' ');

    let crossoverDot: (ForecastPointViewModel & { badgeText: string }) | null = null;
    let verdictText = '';
    let verdictHit = false;

    if (last.score >= target.score) {
      verdictHit = true;
      verdictText = 'Already matches target';
    } else if (activeSlope > 1e-6 && target.score < FORECAST_CEILING_PCT) {
      const targetLogit = this.boundedLogit(target.score);
      const crossYear = last.year + (targetLogit - lastLogit) / activeSlope;
      if (crossYear > last.year && crossYear <= FORECAST_MAX_YEAR) {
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
      !crossoverNearEnd && (endScore >= target.score - 1 || target.score - endScore > 14);
    const altSlopeLine = altSlope > 0 ? toPath(altCurve) : '';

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
      histPath: hasHistory ? toPath(lineage.points) : '',
      activeForecastPath: toPath(activeCurve),
      altForecastPath: altSlopeLine,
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
    target: ServerTargetOption
  ): ForecastHoverPopover {
    const { left, right, top, bottom, width, height } = FORECAST_CHART_BOX;
    const sx = (yr: number) =>
      left + ((yr - FORECAST_MIN_YEAR) / (FORECAST_MAX_YEAR - FORECAST_MIN_YEAR)) * (right - left);
    const sy = (pct: number) => bottom - (pct / 100) * (bottom - top);

    const year = Math.max(FORECAST_MIN_YEAR, Math.min(FORECAST_MAX_YEAR, rawYear));
    const pts = card.lineage.points;
    const last = pts[pts.length - 1];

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
      const lastLogit = this.boundedLogit(last.score);
      const cons = this.inverseBoundedLogit(lastLogit + POST_RLVR_SLOPE_CONSERVATIVE * dt);
      const mod = this.inverseBoundedLogit(lastLogit + POST_RLVR_SLOPE_MODERATE * dt);
      return buildPopover(
        'projected',
        card.crossoverDot.x,
        card.crossoverDot.y,
        card.crossoverDot.label,
        card.crossoverDot.date,
        target.score,
        `${cons.toFixed(1)}% – ${mod.toFixed(1)}% range`
      );
    }

    // Smoothly scrub along the forward 2027-2029 bounded-logit curve
    const dt = year - last.year;
    const lastLogit = this.boundedLogit(last.score);
    const consScore = this.inverseBoundedLogit(lastLogit + POST_RLVR_SLOPE_CONSERVATIVE * dt);
    const modScore = this.inverseBoundedLogit(lastLogit + POST_RLVR_SLOPE_MODERATE * dt);
    const activeScore = pace === 'moderate' ? modScore : consScore;
    return buildPopover(
      'projected',
      sx(year),
      sy(activeScore),
      pace === 'moderate' ? 'Moderate projection' : 'Conservative projection',
      this.formatMonthYear(year),
      activeScore,
      `${consScore.toFixed(1)}% – ${modScore.toFixed(1)}% range`
    );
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
          segments: [],
          allPointsSummary: `${entry.title} (${entry.date}): ${entry.score.toFixed(1)}%`,
          cy,
        };
      }

      const lineage = entry.lineage;
      const pts = lineage.points;
      const first = pts[0];
      const last = pts[pts.length - 1];
      const x1 = sx(first.score);
      const x2 = sx(last.score);
      const intermediateDots: DumbbellPointViewModel[] = pts.slice(1, -1).map(p => ({
        x: sx(p.score),
        score: p.score,
        label: p.label,
        date: p.date,
      }));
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
        segments,
        allPointsSummary,
        cy,
      };
    });
  }
}

import {
  DumbbellRowViewModel,
  ForecastPace,
  ForecastPointViewModel,
  LineageDefinition,
  ModelForecastCardViewModel,
  ServerTargetOption,
} from '../interfaces/instruction-following.interface';

export const FORECAST_CEILING_PCT = 92;
export const FORECAST_MIN_YEAR = 2025.0;
export const FORECAST_MAX_YEAR = 2029.0;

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
  left: 235,
  right: 885,
  top: 34,
  rowHeight: 54,
  bottomPad: 24,
};

/**
 * Pure bounded-logit projection engine for individual model lineages.
 * Fits OLS in bounded-logit space (ceiling = 92%) over each model's verified
 * 2025 -> 2026 history, then applies realistic post-RLVR damping.
 */
export class ForecastCalculator {
  static boundedLogit(scorePct: number, ceilingPct = FORECAST_CEILING_PCT): number {
    const ratio = Math.max(1e-4, Math.min(1 - 1e-4, scorePct / ceilingPct));
    return Math.log(ratio / (1 - ratio));
  }

  static inverseBoundedLogit(logitVal: number, ceilingPct = FORECAST_CEILING_PCT): number {
    return ceilingPct / (1 + Math.exp(-logitVal));
  }

  static fitLogitSlope(points: ReadonlyArray<{ year: number; score: number }>): number {
    if (points.length < 2) {
      return 0;
    }
    const xs = points.map(p => p.year);
    const ys = points.map(p => this.boundedLogit(p.score));
    const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
    const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;

    let num = 0;
    let den = 0;
    for (let i = 0; i < xs.length; i++) {
      const dx = xs[i] - meanX;
      num += dx * (ys[i] - meanY);
      den += dx * dx;
    }
    return den > 1e-9 ? Math.max(0, num / den) : 0;
  }

  static dampedSlopes(rawSlope: number): { conservative: number; moderate: number } {
    return {
      conservative: Math.min(rawSlope * 0.35, 0.55),
      moderate: Math.min(rawSlope * 0.55, 0.85),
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
    const rawSlope = this.fitLogitSlope(lineage.points);
    const slopes = this.dampedSlopes(rawSlope);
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

    // Place 2029 endpoint label above unless it sits close below the target line
    const endLabelAbove = endScore >= target.score - 1 || target.score - endScore > 14;
    const altSlopeLine = altSlope > 0 ? toPath(altCurve) : '';

    return {
      lineage,
      verdictText,
      verdictHit,
      startScore: first.score,
      nowScore: last.score,
      endScore,
      endScoreConservative,
      endScoreModerate,
      histPath: toPath(lineage.points),
      activeForecastPath: toPath(activeCurve),
      altForecastPath: altSlopeLine,
      conePolygonPoints,
      forecastZoneX: sx(last.year),
      targetY: sy(target.score),
      targetLabel,
      startDot,
      midDots,
      nowDot,
      endDot,
      crossoverDot,
      endLabelAbove,
    };
  }

  static buildDumbbellRows(lineages: ReadonlyArray<LineageDefinition>): DumbbellRowViewModel[] {
    const { left, right, top, rowHeight } = DUMBBELL_CHART_BOX;
    const sx = (pct: number) => left + (pct / 100) * (right - left);

    return lineages.map((lineage, index) => {
      const first = lineage.points[0];
      const last = lineage.points[lineage.points.length - 1];
      return {
        id: lineage.id,
        title: lineage.title,
        sub: lineage.dumbbellSub,
        oldScore: first.score,
        newScore: last.score,
        gain: last.score - first.score,
        oldLabel: first.label,
        newLabel: last.label,
        oldDate: first.date,
        newDate: last.date,
        x1: sx(first.score),
        x2: sx(last.score),
        cy: top + index * rowHeight + 30,
      };
    });
  }
}

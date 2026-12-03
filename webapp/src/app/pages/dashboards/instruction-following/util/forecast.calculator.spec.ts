import {FORECAST_CHART_BOX, ForecastCalculator} from './forecast.calculator';
import {LineageDefinition, ServerTargetOption} from '../interfaces/instruction-following.interface';

describe('ForecastCalculator', () => {
  const gemma4_31b: LineageDefinition = {
    id: 'gemma-4-31b',
    title: 'Gemma 4 31B',
    subtitle: '31B Dense · Lineage from Gemma 3 27B',
    shortMeta: 'from Gemma 3 27B',
    dumbbellSub: 'Gemma 3 27B → Gemma 4 31B',
    points: [
      {year: 2025.2, score: 31.8, label: 'Gemma 3 27B', date: 'Mar 2025'},
      {year: 2026.25, score: 75.6, label: 'Gemma 4 31B', date: 'Apr 2026'},
    ],
  };

  const gemma4_e4b: LineageDefinition = {
    id: 'gemma-4-e4b',
    title: 'Gemma 4 E4B',
    subtitle: '8B (4.5B eff) · Lineage from Gemma 3 4B',
    shortMeta: 'from Gemma 3 4B',
    dumbbellSub: 'Gemma 3 4B → Gemma 4 E4B',
    points: [
      {year: 2025.2, score: 28.3, label: 'Gemma 3 4B', date: 'Mar 2025'},
      {year: 2026.25, score: 44.2, label: 'Gemma 4 E4B', date: 'Apr 2026'},
    ],
  };

  const gemma_ifeval_3gen: LineageDefinition = {
    id: 'gemma-4-31b',
    title: 'Gemma 4 31B',
    subtitle: '31B Dense · Gemma 2 27B → Gemma 3 27B → Gemma 4 31B',
    shortMeta: 'from Gemma 2 27B',
    dumbbellSub: 'Gemma 2 27B → 3 27B → 4 31B',
    points: [
      {year: 2024.48, score: 91.1, label: 'Gemma 2 27B', date: 'Jun 2024'},
      {year: 2025.2, score: 90.4, label: 'Gemma 3 27B', date: 'Mar 2025'},
      {year: 2026.25, score: 98.9, label: 'Gemma 4 31B', date: 'Apr 2026'},
    ],
  };

  const cloudFrontierTarget: ServerTargetOption = {
    id: 'qwen3.8-max',
    name: 'Qwen3.8 Max',
    score: 82.8,
    estimated: false,
  };

  const fableTarget: ServerTargetOption = {
    id: 'claude-fable-5.2',
    name: 'Claude Fable 5.2',
    score: 63.5,
    estimated: false,
  };

  it('round-trips boundedLogit and inverseBoundedLogit accurately', () => {
    const score = 75.6;
    const roundTrip = ForecastCalculator.inverseBoundedLogit(ForecastCalculator.boundedLogit(score));
    expect(roundTrip).toBeCloseTo(score, 3);
  });

  it('projects Gemma 4 31B under empirically calibrated post-RLVR scenarios', () => {
    const cons = ForecastCalculator.buildForecastCard(gemma4_31b, cloudFrontierTarget, 'conservative');
    expect(cons.verdictHit).toBeTrue();
    expect(cons.verdictText).toContain('H1 2028');
    expect(cons.crossoverDot).not.toBeNull();
    expect(cons.endScoreConservative).toBeCloseTo(85.0, 0);
    expect(cons.endScoreModerate).toBeCloseTo(88.8, 0);
    expect(cons.endScoreModerate).toBeGreaterThan(cons.endScoreConservative);

    const mod = ForecastCalculator.buildForecastCard(gemma4_31b, cloudFrontierTarget, 'moderate');
    expect(mod.verdictHit).toBeTrue();
    expect(mod.verdictText).toContain('H1 2027');
  });

  it('reports already matched when current score exceeds target', () => {
    const card = ForecastCalculator.buildForecastCard(gemma4_31b, fableTarget, 'conservative');
    expect(card.verdictHit).toBeTrue();
    expect(card.verdictText).toBe('Already matches target');
    expect(card.crossoverDot).toBeNull();
  });

  it('honestly reports a 2029 gap for compact models below cloud frontier target', () => {
    const card = ForecastCalculator.buildForecastCard(gemma4_e4b, cloudFrontierTarget, 'conservative');
    expect(card.verdictHit).toBeFalse();
    expect(card.verdictText).toContain('below by 2029');
    expect(card.crossoverDot).toBeNull();
    expect(card.endScore).toBeCloseTo(65.1, 0);
  });

  it('builds multi-step progress rows with gain above arrow, single releases, and explicit no-data rows', () => {
    const rows = ForecastCalculator.buildDumbbellRows([
      {kind: 'lineage', lineage: gemma4_31b},
      {kind: 'lineage', lineage: gemma_ifeval_3gen},
      {kind: 'no-data', id: 'gemma-2-27b', title: 'Gemma 2 27B', sub: '27B Dense · Jun 2024'},
    ]);
    expect(rows.length).toBe(3);
    expect(rows[0].kind).toBe('lineage');
    expect(rows[0].gain).toBeCloseTo(43.8, 1);
    expect(rows[0].gainFormatted).toBe('+43.8 pts');
    expect(rows[0].dateSpan).toBe('Mar 2025 → Apr 2026');
    expect(rows[0].intermediateDots.length).toBe(0);
    expect(rows[0].segments.length).toBe(1);
    expect(rows[0].segments[0].gainShort).toBe('+43.8 pts');
    expect(rows[0].midX).toBeGreaterThan(rows[0].x1);
    expect(rows[0].midX).toBeLessThan(rows[0].x2);

    expect(rows[1].kind).toBe('lineage');
    expect(rows[1].gain).toBeCloseTo(7.8, 1);
    expect(rows[1].gainFormatted).toBe('+7.8 pts');
    expect(rows[1].dateSpan).toBe('Jun 2024 → Apr 2026');
    expect(rows[1].intermediateDots.length).toBe(1);
    expect(rows[1].intermediateDots[0].label).toBe('Gemma 3 27B');
    // Multi-segment gains include negative step & stagger when close to avoid pill overlap
    expect(rows[1].segments.length).toBe(2);
    expect(rows[1].segments[0].gainShort).toBe('−0.7');
    expect(rows[1].segments[0].isPositive).toBeFalse();
    expect(rows[1].segments[1].gainShort).toBe('+8.5');
    expect(rows[1].segments[1].isPositive).toBeTrue();
    expect(rows[1].segments[0].above).toBeTrue();
    expect(rows[1].segments[1].above).toBeFalse();
    // Start label clears the lower intermediate point (90.4% < 91.1%)
    expect(rows[1].startLabelX).toBeLessThan(rows[1].intermediateDots[0].x);
    expect(rows[1].endLabelX).toBeGreaterThan(rows[1].x2);

    expect(rows[2].kind).toBe('no-data');
    expect(rows[2].title).toBe('Gemma 2 27B');
  });

  it('evaluates curve hover popover snapping to verified releases and scrubbing projections', () => {
    const card = ForecastCalculator.buildForecastCard(gemma4_31b, cloudFrontierTarget, 'conservative');
    const histHover = ForecastCalculator.evaluateHoverAtYear(card, 2025.25, 'conservative', cloudFrontierTarget);
    expect(histHover.kind).toBe('verified');
    expect(histHover.title).toBe('Gemma 3 27B');
    expect(histHover.score).toBe(31.8);
    expect(histHover.rangeText).toBeNull();

    const projHover = ForecastCalculator.evaluateHoverAtYear(card, 2028.0, 'conservative', cloudFrontierTarget);
    expect(projHover.kind).toBe('projected');
    expect(projHover.score).toBeGreaterThan(75.6);
    expect(projHover.rangeText).toContain('range');
    expect(projHover.alignRight).toBeTrue();
  });

  it('plots 2024 releases cleanly inside the chart box and lifts close now-labels to avoid overlap', () => {
    const gemma11_7b: LineageDefinition = {
      id: 'gemma-1.1-7b',
      title: 'Gemma 1.1 7B',
      subtitle: '7B Dense · Gemma 1 7B → Gemma 1.1 7B',
      shortMeta: 'from Gemma 1 7B',
      dumbbellSub: 'Gemma 1 7B → Gemma 1.1 7B',
      points: [
        {year: 2024.14, score: 20.7, label: 'Gemma 1 7B', date: 'Feb 2024'},
        {year: 2024.27, score: 21.3, label: 'Gemma 1.1 7B', date: 'Apr 2024'},
      ],
    };
    const card = ForecastCalculator.buildForecastCard(gemma11_7b, cloudFrontierTarget, 'conservative');
    expect(card.startDot.x).toBeGreaterThanOrEqual(FORECAST_CHART_BOX.left);
    expect(card.nowDot.x).toBeGreaterThan(card.startDot.x);
    expect(card.nowLabelAbove).toBeTrue();
  });
});

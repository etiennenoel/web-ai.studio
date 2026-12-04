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

  const gemma4_12b_4gen: LineageDefinition = {
    id: 'gemma-4-12b',
    title: 'Gemma 4 12B',
    subtitle: '12B Dense · Gemma 1.1 7B → 2 9B → 3 12B → 4 12B',
    shortMeta: 'from Gemma 1.1 7B',
    dumbbellSub: '1.1 7B → 2 9B → 3 12B → 4 12B',
    points: [
      {year: 2024.27, score: 21.3, label: 'Gemma 1.1 7B', date: 'Apr 2024'},
      {year: 2024.48, score: 27.0, label: 'Gemma 2 9B', date: 'Jun 2024'},
      {year: 2025.2, score: 36.7, label: 'Gemma 3 12B', date: 'Mar 2025'},
      {year: 2026.42, score: 74.0, label: 'Gemma 4 12B', date: 'Jun 2026'},
    ],
  };

  const gemma4_e4b: LineageDefinition = {
    id: 'gemma-4-e4b',
    title: 'Gemma 4 E4B',
    subtitle: '8B (4.5B eff) · Gemma 1.1 2B → 2 2B → 3 4B → 4 E4B',
    shortMeta: 'from Gemma 1.1 2B',
    dumbbellSub: '1.1 2B → 2 2B → 3 4B → 4 E4B',
    points: [
      {year: 2024.27, score: 20.0, label: 'Gemma 1.1 2B', date: 'Apr 2024'},
      {year: 2024.55, score: 24.3, label: 'Gemma 2 2B', date: 'Jul 2024'},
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

  it('learns distinct annual slopes from each lineage curve via Empirical-Bayes damped logit', () => {
    const mid = ForecastCalculator.buildForecastCard(gemma4_12b_4gen, cloudFrontierTarget, 'conservative');
    const compact = ForecastCalculator.buildForecastCard(gemma4_e4b, cloudFrontierTarget, 'conservative');

    // Faster 4-gen 12B curve learns a steeper posterior slope than 4-gen compact E4B
    expect(mid.learnedSlope).toBeGreaterThan(compact.learnedSlope + 0.3);
    expect(mid.fitR2).not.toBeNull();
    expect(mid.fitR2!).toBeGreaterThan(0.95);
    expect(compact.fitR2!).toBeGreaterThan(0.95);
    expect(mid.pointsUsed).toBe(4);
    expect(mid.nextYearGain).toBeGreaterThan(6);

    // Gemma 4 12B crosses Qwen3.8 Max (82.8%) in 2027 and orders Conservative < Moderate < Optimistic
    expect(mid.verdictHit).toBeTrue();
    expect(mid.verdictText).toContain('2027');
    expect(mid.crossoverDot).not.toBeNull();
    expect(mid.endScoreConservative).toBeCloseTo(89.8, 0);
    expect(mid.endScoreModerate).toBeCloseTo(92.1, 0);
    expect(mid.endScoreOptimistic).toBeCloseTo(93.4, 0);
    expect(mid.endScoreModerate).toBeGreaterThan(mid.endScoreConservative);
    expect(mid.endScoreOptimistic).toBeGreaterThan(mid.endScoreModerate);

    const optCompact = ForecastCalculator.buildForecastCard(gemma4_e4b, cloudFrontierTarget, 'optimistic');
    expect(optCompact.endScore).toBeCloseTo(79.2, 0);
    expect(optCompact.endScore).toBeGreaterThan(compact.endScore + 12);

    // Short N=2 spike shrinks toward prior and carries wider SE than 4-point 2-yr series
    const short2pt = ForecastCalculator.buildForecastCard(gemma4_31b, cloudFrontierTarget, 'conservative');
    expect(short2pt.fitR2).toBeNull();
    expect(short2pt.slopeSE).toBeGreaterThan(mid.slopeSE);
    expect(short2pt.learnedSlope).toBeLessThan(1.5);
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
    expect(card.endScore).toBeCloseTo(64.7, 0);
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

  it('evaluates dumbbell hover popovers snapping to milestones, segment pills, and skipping no-data rows', () => {
    const rows = ForecastCalculator.buildDumbbellRows([
      {kind: 'lineage', lineage: gemma4_12b_4gen},
      {kind: 'no-data', id: 'gemma-2-27b', title: 'Gemma 2 27B', sub: '27B Dense · Jun 2024'},
    ]);

    const row = rows[0];
    // Hover near Gemma 3 12B intermediate milestone (index 2: 36.7%)
    const midPt = row.allPoints[2];
    const milePop = ForecastCalculator.evaluateDumbbellHover(rows, midPt.x + 2, row.cy);
    expect(milePop).not.toBeNull();
    expect(milePop!.kind).toBe('milestone');
    expect(milePop!.title).toBe('Gemma 3 12B');
    expect(milePop!.primaryValue).toBe('36.7%');
    expect(milePop!.deltaFormatted).toBe('+9.7 pts');
    expect(milePop!.subtitle).toContain('Gemma 2 9B');

    // Hover directly over the third segment gain pill (+37.3)
    const seg = row.segments[2];
    const segPop = ForecastCalculator.evaluateDumbbellHover(rows, seg.labelX, row.cy - 18);
    expect(segPop).not.toBeNull();
    expect(segPop!.kind).toBe('segment');
    expect(segPop!.primaryValue).toBe('+37.3 pts');
    expect(segPop!.deltaFormatted).toBe('36.7% → 74.0%');

    // Hovering no-data row returns null
    const noDataPop = ForecastCalculator.evaluateDumbbellHover(rows, rows[1].midX, rows[1].cy);
    expect(noDataPop).toBeNull();
  });

  it('builds grouped multi-benchmark progress layouts in exact input order and resolves lane hovers', () => {
    const mcLineage: LineageDefinition = {
      id: 'gemma-4-e4b',
      title: 'Gemma 4 E4B',
      subtitle: '8B (4.5B eff)',
      shortMeta: 'from Gemma 1.1 2B',
      dumbbellSub: '1.1 2B → 2 2B → 3 4B → 4 E4B',
      points: [
        {year: 2024.27, score: 12.0, label: 'Gemma 1.1 2B', date: 'Apr 2024'},
        {year: 2024.55, score: 13.0, label: 'Gemma 2 2B', date: 'Jul 2024'},
        {year: 2025.2, score: 22.8, label: 'Gemma 3 4B', date: 'Mar 2025'},
        {year: 2026.25, score: 43.2, label: 'Gemma 4 E4B', date: 'Apr 2026'},
      ],
    };

    const layout = ForecastCalculator.buildMultiDumbbellLayout(
      [
        {
          modelId: 'gemma-4-e4b',
          title: 'Gemma 4 E4B',
          meta: '8B (4.5B) · Apr 2026',
          lanes: [
            {kind: 'lineage', benchmark: 'ifbench', benchmarkLabel: 'IFBench (Thinking)', lineage: gemma4_e4b},
            {kind: 'lineage', benchmark: 'multichallenge', benchmarkLabel: 'MultiChallenge', lineage: mcLineage},
          ],
        },
        {
          modelId: 'gemma-4-12b',
          title: 'Gemma 4 12B',
          meta: '12B Dense · Jun 2026',
          lanes: [
            {kind: 'lineage', benchmark: 'ifbench', benchmarkLabel: 'IFBench (Thinking)', lineage: gemma4_12b_4gen},
            {
              kind: 'no-data',
              benchmark: 'multichallenge',
              benchmarkLabel: 'MultiChallenge',
              pillText: 'No MultiChallenge data',
            },
          ],
        },
      ],
      true
    );

    expect(layout.showBenchmarkCol).toBeTrue();
    expect(layout.groups.length).toBe(2);
    expect(layout.groups[0].modelId).toBe('gemma-4-e4b');
    expect(layout.groups[0].lanes.length).toBe(2);
    expect(layout.groups[1].modelId).toBe('gemma-4-12b');
    expect(layout.groups[1].lanes.length).toBe(2);
    expect(layout.groups[1].lanes[1].kind).toBe('no-data');
    expect(layout.groups[1].lanes[1].emptyPillText).toBe('No MultiChallenge data');
    expect(layout.lanes.length).toBe(4);

    // Hover over the second sub-row (MultiChallenge lane of Gemma 4 E4B)
    const mcLane = layout.groups[0].lanes[1];
    const lastPt = mcLane.allPoints[mcLane.allPoints.length - 1];
    const pop = ForecastCalculator.evaluateMultiDumbbellHover(layout, lastPt.x, mcLane.cy);
    expect(pop).not.toBeNull();
    expect(pop!.benchmark).toBe('multichallenge');
    expect(pop!.benchmarkLabel).toBe('MultiChallenge');
    expect(pop!.primaryValue).toBe('43.2%');
    expect(pop!.deltaFormatted).toBe('+20.4 pts');

    // Hovering a slim no-data sub-row returns null cleanly
    const emptyLane = layout.groups[1].lanes[1];
    expect(ForecastCalculator.evaluateMultiDumbbellHover(layout, emptyLane.midX, emptyLane.cy)).toBeNull();
  });

  it('builds unified multi-benchmark forecast cards with MultiChallenge projections, historical-only IFEval, and label de-collision', () => {
    const mc12b: LineageDefinition = {
      id: 'gemma-4-12b',
      title: 'Gemma 4 12B',
      subtitle: '12B Dense',
      shortMeta: 'from Gemma 1.1 7B',
      dumbbellSub: '1.1 7B → 2 9B → 3 12B → 4 12B',
      points: [
        {year: 2024.27, score: 15.0, label: 'Gemma 1.1 7B', date: 'Apr 2024'},
        {year: 2024.48, score: 21.0, label: 'Gemma 2 9B', date: 'Jun 2024'},
        {year: 2025.2, score: 28.0, label: 'Gemma 3 12B', date: 'Mar 2025'},
        {year: 2026.42, score: 54.0, label: 'Gemma 4 12B', date: 'Jun 2026'},
      ],
    };

    const ifeval12b: LineageDefinition = {
      id: 'gemma-4-12b',
      title: 'Gemma 4 12B',
      subtitle: '12B Dense',
      shortMeta: 'from Gemma 2 9B',
      dumbbellSub: '2 9B → 3 12B → 4 12B',
      points: [
        {year: 2024.48, score: 80.1, label: 'Gemma 2 9B', date: 'Jun 2024'},
        {year: 2025.2, score: 90.2, label: 'Gemma 3 12B', date: 'Mar 2025'},
        {year: 2026.42, score: 97.2, label: 'Gemma 4 12B', date: 'Jun 2026'},
      ],
    };

    const mcTarget: ServerTargetOption = {
      id: 'gemini-4-carbon',
      name: 'Gemini 4 Carbon',
      score: 85.9,
      estimated: false,
    };

    // MultiChallenge forecast supports Empirical-Bayes damped S-curves directly
    const mcCons = ForecastCalculator.buildForecastCard(mc12b, mcTarget, 'conservative', 'multichallenge');
    const mcMod = ForecastCalculator.buildForecastCard(mc12b, mcTarget, 'moderate', 'multichallenge');
    const mcOpt = ForecastCalculator.buildForecastCard(mc12b, mcTarget, 'optimistic', 'multichallenge');
    expect(mcCons.endScore).toBeGreaterThan(70);
    expect(mcMod.endScore).toBeGreaterThan(mcCons.endScore);
    expect(mcOpt.endScore).toBeGreaterThan(mcMod.endScore);
    expect(mcOpt.endScore).toBeLessThan(95);

    const card = ForecastCalculator.buildMultiForecastCard(
      'gemma-4-12b',
      'Gemma 4 12B',
      [
        {
          benchmark: 'ifbench',
          benchmarkLabel: 'IFBench (Thinking)',
          benchmarkShortLabel: 'IFBench',
          lineage: gemma4_12b_4gen,
          target: cloudFrontierTarget,
        },
        {
          benchmark: 'ifeval',
          benchmarkLabel: 'IFEval',
          benchmarkShortLabel: 'IFEval',
          lineage: ifeval12b,
          target: null,
        },
        {
          benchmark: 'multichallenge',
          benchmarkLabel: 'MultiChallenge',
          benchmarkShortLabel: 'MultiChallenge',
          lineage: mc12b,
          target: mcTarget,
        },
      ],
      'moderate'
    );

    expect(card.hasAnyForecast).toBeTrue();
    expect(card.series.length).toBe(3);
    const ifbSeries = card.series[0];
    const ifeSeries = card.series[1];
    const mcSeries = card.series[2];

    expect(ifbSeries.hasForecast).toBeTrue();
    expect(mcSeries.hasForecast).toBeTrue();
    expect(ifeSeries.hasForecast).toBeFalse();
    expect(ifeSeries.endDot).toBeNull();
    expect(ifeSeries.activeForecastPath).toBe('');
    expect(ifeSeries.histPath.length).toBeGreaterThan(0);

    // Close targets (82.8% vs 85.9%) are vertically de-collided with >= 12px gap
    expect(Math.abs(ifbSeries.targetLabelY! - mcSeries.targetLabelY!)).toBeGreaterThanOrEqual(12);
    // 2029 end labels are vertically de-collided with >= 13px gap
    expect(Math.abs(ifbSeries.endLabelY - mcSeries.endLabelY)).toBeGreaterThanOrEqual(13);

    // Hovering a historical milestone (Mar 2025) shows all 3 verified benchmarks together
    const histPop = ForecastCalculator.evaluateMultiForecastHover(card, 2025.2, 'moderate');
    expect(histPop).not.toBeNull();
    expect(histPop!.title).toBe('Gemma 3 12B');
    expect(histPop!.rows.length).toBe(3);
    expect(histPop!.rows.map(r => r.benchmark)).toEqual(['ifbench', 'ifeval', 'multichallenge']);
    expect(histPop!.rows[0].score).toBe(36.7);
    expect(histPop!.rows[1].score).toBe(90.2);
    expect(histPop!.rows[2].score).toBe(28.0);

    // Hovering a projected year (2028) returns ONLY the forecastable benchmarks (omits historical-only IFEval)
    const projPop = ForecastCalculator.evaluateMultiForecastHover(card, 2028.0, 'moderate');
    expect(projPop).not.toBeNull();
    expect(projPop!.rows.length).toBe(2);
    expect(projPop!.rows.map(r => r.benchmark)).toEqual(['ifbench', 'multichallenge']);
    expect(projPop!.rows.every(r => r.kind === 'projected')).toBeTrue();
    expect(projPop!.rows[0].score).toBeGreaterThan(74.0);
    expect(projPop!.rows[1].score).toBeGreaterThan(54.0);

    // Unified single target without a score on IFBench still projects IFBench to 2029 (without target line)
    const partialTargetCard = ForecastCalculator.buildMultiForecastCard(
      'gemma-4-12b',
      'Gemma 4 12B',
      [
        {
          benchmark: 'ifbench',
          benchmarkLabel: 'IFBench (Thinking)',
          benchmarkShortLabel: 'IFBench',
          lineage: gemma4_12b_4gen,
          target: null,
        },
        {
          benchmark: 'multichallenge',
          benchmarkLabel: 'MultiChallenge',
          benchmarkShortLabel: 'MultiChallenge',
          lineage: mc12b,
          target: mcTarget,
        },
      ],
      'moderate'
    );
    expect(partialTargetCard.series[0].hasForecast).toBeTrue();
    expect(partialTargetCard.series[0].endDot).not.toBeNull();
    expect(partialTargetCard.series[0].targetY).toBeNull();
    expect(partialTargetCard.series[0].crossoverDot).toBeNull();
    expect(partialTargetCard.series[1].targetY).not.toBeNull();

    const partialHover = ForecastCalculator.evaluateMultiForecastHover(partialTargetCard, 2028.0, 'moderate');
    expect(partialHover).not.toBeNull();
    expect(partialHover!.rows.length).toBe(2);
    expect(partialHover!.rows[0].deltaFormatted).toBeNull();
    expect(partialHover!.rows[1].deltaFormatted).not.toBeNull();
  });
});

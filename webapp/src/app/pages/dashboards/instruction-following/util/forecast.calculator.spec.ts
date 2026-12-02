import {ForecastCalculator} from './forecast.calculator';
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

  it('builds horizontal dumbbell rows with exact 1-year gains', () => {
    const rows = ForecastCalculator.buildDumbbellRows([gemma4_31b, gemma4_e4b]);
    expect(rows.length).toBe(2);
    expect(rows[0].gain).toBeCloseTo(43.8, 1);
    expect(rows[1].gain).toBeCloseTo(15.9, 1);
    expect(rows[0].x2).toBeGreaterThan(rows[0].x1);
  });
});

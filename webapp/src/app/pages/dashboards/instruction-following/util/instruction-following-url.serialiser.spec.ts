import {InstructionFollowingUrlSerialiser} from './instruction-following-url.serialiser';
import {InstructionFollowingDataset} from '../interfaces/instruction-following.interface';

describe('InstructionFollowingUrlSerialiser', () => {
  const dataset: InstructionFollowingDataset = {
    metadata: {updatedAt: '2026-12-02', version: '1.0.0', notes: ''},
    presets: [
      {
        id: 'default',
        label: 'Default',
        group: 'comparison',
        cols: ['gemma-4-31b', 'gemini-3.1-pro'],
        rows: ['ifbench', 'ifeval'],
      },
    ],
    models: [
      {
        id: 'gemma-4-31b',
        name: 'Gemma 4 31B',
        provider: 'Google',
        family: 'gemma-4',
        deployment: 'local',
        paramsShort: '31B Dense',
        paramsDetail: '31B Dense',
        releasedLabel: 'Apr 2026',
        releasedYear: 2026.25,
        scores: {ifeval: 98.9, ifbench: 75.6, ifbenchFast: 53.5, multichallenge: null},
        sources: {},
      },
      {
        id: 'gemini-3.1-pro',
        name: 'Gemini 3.1 Pro',
        provider: 'Google',
        family: 'gemini',
        deployment: 'server',
        paramsShort: 'Cloud',
        paramsDetail: 'Cloud',
        releasedLabel: 'Feb 2026',
        releasedYear: 2026.12,
        scores: {ifeval: null, ifbench: 77.1, ifbenchFast: null, multichallenge: null},
        sources: {},
      },
      {
        id: 'claude-fable-5.2',
        name: 'Claude Fable 5.2',
        provider: 'Anthropic',
        family: 'claude',
        deployment: 'server',
        paramsShort: 'Cloud',
        paramsDetail: 'Cloud',
        releasedLabel: 'Nov 2026',
        releasedYear: 2026.86,
        scores: {ifeval: null, ifbench: 63.5, ifbenchFast: null, multichallenge: 80.4},
        sources: {},
      },
    ],
    lineages: [
      {
        id: 'gemma-4-31b',
        title: 'Gemma 4 31B',
        subtitle: '31B Dense',
        shortMeta: 'from Gemma 3 27B',
        dumbbellSub: 'Gemma 3 27B → Gemma 4 31B',
        points: [
          {year: 2025.2, score: 31.8, label: 'Gemma 3 27B', date: 'Mar 2025'},
          {year: 2026.25, score: 75.6, label: 'Gemma 4 31B', date: 'Apr 2026'},
        ],
      },
      {
        id: 'qwen3.8-27b',
        title: 'Qwen3.8 27B',
        subtitle: '27B Dense',
        shortMeta: 'from Qwen3 32B',
        dumbbellSub: 'Qwen3 32B → Qwen3.8 27B',
        points: [
          {year: 2025.33, score: 36.3, label: 'Qwen3 32B', date: 'Apr 2025'},
          {year: 2026.62, score: 79.5, label: 'Qwen3.8 27B', date: 'Aug 2026'},
        ],
      },
    ],
    defaultTrackedLineages: ['gemma-4-31b'],
    serverTargets: {
      ifbench: [
        {id: 'qwen3.8-max', name: 'Qwen3.8 Max', score: 82.8, estimated: false},
        {id: 'gemini-3.1-pro', name: 'Gemini 3.1 Pro', score: 77.1, estimated: false},
      ],
      ifeval: [{id: 'claude-3.7-sonnet', name: 'Claude 3.7 Sonnet', score: 93.2, estimated: false}],
      multichallenge: [{id: 'gemini-4-carbon', name: 'Gemini 4 Carbon', score: 85.9, estimated: false}],
    },
  };

  it('produces an empty query object and empty default tracked projections when state equals defaults', () => {
    const defaults = InstructionFollowingUrlSerialiser.buildDefaults(dataset);
    expect(defaults.trackedLineages).toEqual([]);
    expect(defaults.trackedMcModels).toEqual([]);
    expect(InstructionFollowingUrlSerialiser.toParams(defaults, defaults)).toEqual({});
  });

  it('serialises and parses custom column order and tracked models cleanly', () => {
    const defaults = InstructionFollowingUrlSerialiser.buildDefaults(dataset);
    const custom = {
      ...defaults,
      tab: 'projections' as const,
      cols: ['claude-fable-5.2', 'gemma-4-31b'],
      rows: ['ifbench', 'multichallenge'] as Array<'ifbench' | 'multichallenge'>,
      pace: 'moderate' as const,
      trackedLineages: ['qwen3.8-27b', 'gemma-4-31b'],
      trackedMcModels: ['claude-fable-5.2'],
    };
    const params = InstructionFollowingUrlSerialiser.toParams(custom, defaults);
    expect(params['tab']).toBe('projections');
    expect(params['cols']).toBe('claude-fable-5.2,gemma-4-31b');
    expect(params['rows']).toBe('ifbench,multichallenge');
    expect(params['models']).toBe('qwen3.8-27b,gemma-4-31b');
    expect(params['mcmodels']).toBe('claude-fable-5.2');

    const restored = InstructionFollowingUrlSerialiser.fromParams(params, dataset, defaults);
    expect(restored).toEqual(custom);
  });

  it('drops untrusted, injected, or unknown query parameters via strict allow-list', () => {
    const defaults = InstructionFollowingUrlSerialiser.buildDefaults(dataset);
    const restored = InstructionFollowingUrlSerialiser.fromParams(
      {
        tab: '<script>alert(1)</script>',
        cols: 'unknown-model,gemma-4-31b,gemma-4-31b,../../etc/passwd',
        rows: 'ifbench,bogus-row,ifbench,<svg>',
        bench: 'invalid',
        target: 'javascript:alert(1)',
        models: 'bad-id,qwen3.8-27b',
        mcmodels: 'gemma-4-31b,claude-fable-5.2,<script>',
      },
      dataset,
      defaults
    );
    expect(restored.tab).toBe('matrix');
    expect(restored.cols).toEqual(['gemma-4-31b']);
    expect(restored.rows).toEqual(['ifbench']);
    expect(restored.rankingBenchmark).toBe('ifbench');
    expect(restored.rankingTargetId).toBe('gemini-3.1-pro');
    expect(restored.trackedLineages).toEqual(['qwen3.8-27b']);
    expect(restored.trackedMcModels).toEqual(['claude-fable-5.2']);
  });

  it('preserves more than 16 columns when multiple comparisons are combined', () => {
    const manyModels = Array.from({length: 20}, (_, idx) => ({
      ...dataset.models[0],
      id: `model-${idx + 1}`,
      name: `Model ${idx + 1}`,
    }));
    const bigDataset: InstructionFollowingDataset = {
      ...dataset,
      models: manyModels,
      presets: [
        {
          ...dataset.presets[0],
          cols: ['model-1', 'model-2'],
        },
      ],
    };
    const defaults = InstructionFollowingUrlSerialiser.buildDefaults(bigDataset);
    const combinedCols = manyModels.slice(0, 19).map(m => m.id);
    const restored = InstructionFollowingUrlSerialiser.fromParams(
      {cols: combinedCols.join(',')},
      bigDataset,
      defaults
    );
    expect(restored.cols.length).toBe(19);
    expect(restored.cols).toEqual(combinedCols);
  });
});

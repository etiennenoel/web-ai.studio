import {InstructionFollowingUrlSerialiser} from './instruction-following-url.serialiser';
import {InstructionFollowingDataset} from '../interfaces/instruction-following.interface';

describe('InstructionFollowingUrlSerialiser', () => {
  const dataset: InstructionFollowingDataset = {
    metadata: {updatedAt: '2026-12-02', version: '1.4.0', notes: ''},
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

  it('produces an empty query object when state equals defaults and plots local models by default', () => {
    const defaults = InstructionFollowingUrlSerialiser.buildDefaults(dataset);
    expect(defaults.plottedCols).toEqual(['gemma-4-31b']);
    expect(defaults.pace).toBe('optimistic');
    expect(InstructionFollowingUrlSerialiser.toParams(defaults, defaults)).toEqual({});
  });

  it('honors explicit preset plottedCols (including server models) while preserving cols order and clean bare URLs', () => {
    const customPresetDataset: InstructionFollowingDataset = {
      ...dataset,
      presets: [
        {
          id: 'gemma-4-vs-gemini',
          label: 'Gemma 4 vs Gemini',
          group: 'comparison',
          cols: ['gemma-4-31b', 'gemini-3.1-pro', 'claude-fable-5.2'],
          plottedCols: ['claude-fable-5.2', 'gemma-4-31b', 'unknown-id'],
          rows: ['ifbench', 'ifbenchFast', 'multichallenge'],
        },
      ],
    };

    const defaults = InstructionFollowingUrlSerialiser.buildDefaults(customPresetDataset);
    expect(defaults.cols).toEqual(['gemma-4-31b', 'gemini-3.1-pro', 'claude-fable-5.2']);
    expect(defaults.plottedCols).toEqual(['gemma-4-31b', 'claude-fable-5.2']);
    expect(defaults.rows).toEqual(['ifbench', 'ifbenchFast', 'multichallenge']);
    expect(InstructionFollowingUrlSerialiser.toParams(defaults, defaults)).toEqual({});

    // Passing the exact same explicit query params restores the exact default state
    const restored = InstructionFollowingUrlSerialiser.fromParams(
      {
        cols: 'gemma-4-31b,gemini-3.1-pro,claude-fable-5.2',
        plot: 'gemma-4-31b,claude-fable-5.2',
        rows: 'ifbench,ifbenchFast,multichallenge',
      },
      customPresetDataset,
      defaults
    );
    expect(restored).toEqual(defaults);
    expect(InstructionFollowingUrlSerialiser.toParams(restored, defaults)).toEqual({});
  });

  it('serialises and parses shared model selection, plotted chart subset, unified rows, and forecast pace cleanly', () => {
    const defaults = InstructionFollowingUrlSerialiser.buildDefaults(dataset);
    const custom = {
      ...defaults,
      cols: ['claude-fable-5.2', 'gemma-4-31b'],
      plottedCols: ['gemma-4-31b'],
      rows: ['ifbench', 'multichallenge'] as Array<'ifbench' | 'multichallenge'>,
      pace: 'moderate' as const,
      projectionBenchmark: 'ifbench' as const,
      projectionTargetId: 'gemini-3.1-pro',
    };
    const params = InstructionFollowingUrlSerialiser.toParams(custom, defaults);
    expect(params['cols']).toBe('claude-fable-5.2,gemma-4-31b');
    expect(params['plot']).toBe('gemma-4-31b');
    expect(params['rows']).toBe('ifbench,multichallenge');
    expect(params['pbench']).toBeUndefined();
    expect(params['ptarget']).toBe('gemini-3.1-pro');
    expect(params['pace']).toBe('moderate');

    const restored = InstructionFollowingUrlSerialiser.fromParams(params, dataset, defaults);
    expect(restored).toEqual(custom);

    // Explicit plot=none hides all models from charts while keeping matrix columns
    const noneState = {...defaults, plottedCols: []};
    const noneParams = InstructionFollowingUrlSerialiser.toParams(noneState, defaults);
    expect(noneParams['plot']).toBe('none');
    expect(InstructionFollowingUrlSerialiser.fromParams(noneParams, dataset, defaults).plottedCols).toEqual([]);
  });

  it('remains backwards-compatible with legacy ?pbench= links by activating that benchmark in rows', () => {
    const defaults = InstructionFollowingUrlSerialiser.buildDefaults(dataset);
    const restored = InstructionFollowingUrlSerialiser.fromParams(
      {pbench: 'multichallenge'},
      dataset,
      defaults
    );
    expect(restored.rows).toContain('multichallenge');
  });

  it('accepts legacy models/ifemodels/mcmodels params into unified cols when cols is absent', () => {
    const defaults = InstructionFollowingUrlSerialiser.buildDefaults(dataset);
    const restored = InstructionFollowingUrlSerialiser.fromParams(
      {
        tab: 'projections',
        models: 'gemma-4-31b,bogus',
        mcmodels: 'claude-fable-5.2',
      },
      dataset,
      defaults
    );
    expect(restored.cols).toEqual(['gemma-4-31b', 'claude-fable-5.2']);
  });

  it('drops untrusted, legacy, or unknown query parameters via strict allow-list', () => {
    const defaults = InstructionFollowingUrlSerialiser.buildDefaults(dataset);
    const restored = InstructionFollowingUrlSerialiser.fromParams(
      {
        tab: 'ranking',
        cols: 'unknown-model,gemma-4-31b,gemma-4-31b,../../etc/passwd',
        rows: 'ifbench,bogus-row,ifbench,<svg>',
        ptarget: 'javascript:alert(1)',
        pbench: '<script>',
      },
      dataset,
      defaults
    );
    expect(restored.cols).toEqual(['gemma-4-31b']);
    expect(restored.rows).toEqual(['ifbench']);
    expect(restored.projectionBenchmark).toBe('ifbench');
    expect(restored.projectionTargetId).toBe('qwen3.8-max');
  });

  it('preserves up to 64 selected models across all families', () => {
    const manyModels = Array.from({length: 45}, (_, idx) => ({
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
    const combinedCols = manyModels.map(m => m.id);
    const restored = InstructionFollowingUrlSerialiser.fromParams(
      {cols: combinedCols.join(',')},
      bigDataset,
      defaults
    );
    expect(restored.cols.length).toBe(45);
    expect(restored.cols).toEqual(combinedCols);
  });
});

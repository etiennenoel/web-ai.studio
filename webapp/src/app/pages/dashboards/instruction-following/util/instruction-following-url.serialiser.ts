import {
  ForecastPace,
  InstructionFollowingDataset,
  InstructionFollowingViewState,
  MatrixRowKey,
  ProjectionBenchmarkKey,
} from '../interfaces/instruction-following.interface';

export const IF_URL_PARAMS = {
  cols: 'cols',
  plottedCols: 'plot',
  rows: 'rows',
  projectionBenchmark: 'pbench',
  projectionTarget: 'ptarget',
  pace: 'pace',
  // Legacy query param names accepted on read for backwards compatibility with older shared links
  legacyModels: 'models',
  legacyIfevalModels: 'ifemodels',
  legacyMcModels: 'mcmodels',
} as const;

const ALLOWED_BENCHMARKS: ReadonlyArray<MatrixRowKey> = [
  'ifbench',
  'ifbenchFast',
  'ifeval',
  'multichallenge',
];
const ALLOWED_MATRIX_ROWS: ReadonlyArray<MatrixRowKey> = ALLOWED_BENCHMARKS;
const ALLOWED_PROJECTION_BENCHMARKS: ReadonlyArray<ProjectionBenchmarkKey> = ALLOWED_BENCHMARKS;
const ALLOWED_PACES: ReadonlyArray<ForecastPace> = ['conservative', 'moderate', 'optimistic'];

const MAX_SELECTED_MODELS = 64;

/**
 * Serialises dashboard state to clean query parameters and parses untrusted URL
 * query strings strictly against the dataset's allow-lists.
 */
export class InstructionFollowingUrlSerialiser {
  static buildDefaults(dataset: InstructionFollowingDataset): InstructionFollowingViewState {
    const defaultPreset =
      dataset.presets.find(p => p.id === 'gemma-4-vs-gemini') ??
      dataset.presets.find(p => p.id === 'gemma-mid-evolution') ??
      dataset.presets.find(p => p.id === 'gemma-4') ??
      dataset.presets[0];
    const defaultCols = defaultPreset?.cols ?? dataset.models.slice(0, 4).map(m => m.id);
    const defaultColSet = new Set(defaultCols);
    const presetPlottedCols = (defaultPreset?.plottedCols ?? []).filter(id => defaultColSet.has(id));
    const modelById = new Map(dataset.models.map(m => [m.id, m]));
    const localDefaultCols = defaultCols.filter(id => modelById.get(id)?.deployment === 'local');
    const defaultPlottedCols =
      presetPlottedCols.length > 0
        ? defaultCols.filter(id => presetPlottedCols.includes(id))
        : localDefaultCols.length > 0
          ? localDefaultCols
          : [...defaultCols];
    const defaultRows: MatrixRowKey[] = defaultPreset?.rows?.length
      ? [...defaultPreset.rows]
      : ['ifbench', 'ifbenchFast', 'multichallenge'];
    const defaultProjectionTarget =
      dataset.serverTargets.ifbench.find(t => t.id === 'gemini-3.5-flash')?.id ??
      dataset.serverTargets.ifbench.find(t => t.id === 'qwen3.8-max')?.id ??
      dataset.serverTargets.ifbench[0]?.id ??
      '';

    return {
      cols: [...defaultCols],
      plottedCols: defaultPlottedCols,
      rows: defaultRows,
      projectionBenchmark: 'ifbench',
      projectionTargetId: defaultProjectionTarget,
      pace: 'optimistic',
    };
  }

  static toParams(
    state: InstructionFollowingViewState,
    defaults: InstructionFollowingViewState
  ): Record<string, string> {
    const params: Record<string, string> = {};

    if (!this.sameStringList(state.cols, defaults.cols) && state.cols.length > 0) {
      params[IF_URL_PARAMS.cols] = state.cols.join(',');
    }
    const implicitPlotted = this.sameStringList(state.cols, defaults.cols)
      ? defaults.plottedCols
      : state.cols;
    if (!this.sameStringList(state.plottedCols, implicitPlotted) && state.cols.length > 0) {
      params[IF_URL_PARAMS.plottedCols] =
        state.plottedCols.length > 0 ? state.plottedCols.join(',') : 'none';
    }
    if (!this.sameStringList(state.rows, defaults.rows) && state.rows.length > 0) {
      params[IF_URL_PARAMS.rows] = state.rows.join(',');
    }
    const forecastRowCount = state.rows.filter(
      r => r === 'ifbench' || r === 'ifbenchFast' || r === 'multichallenge'
    ).length;
    if (forecastRowCount >= 2 && state.projectionBenchmark !== defaults.projectionBenchmark) {
      params[IF_URL_PARAMS.projectionBenchmark] = state.projectionBenchmark;
    }
    if (state.projectionTargetId !== defaults.projectionTargetId && state.projectionTargetId) {
      params[IF_URL_PARAMS.projectionTarget] = state.projectionTargetId;
    }
    if (state.pace !== defaults.pace) {
      params[IF_URL_PARAMS.pace] = state.pace;
    }

    return params;
  }

  static fromParams(
    params: Record<string, string | null | undefined>,
    dataset: InstructionFollowingDataset,
    defaults: InstructionFollowingViewState
  ): InstructionFollowingViewState {
    const modelIds = new Set(dataset.models.map(m => m.id));
    const rowAllowSet = new Set<string>(ALLOWED_MATRIX_ROWS);

    const state: InstructionFollowingViewState = {
      ...defaults,
      cols: [...defaults.cols],
      plottedCols: [...defaults.plottedCols],
      rows: [...defaults.rows],
    };

    const cols = this.parseAllowListedIds(params[IF_URL_PARAMS.cols], modelIds, MAX_SELECTED_MODELS);
    if (cols.length > 0) {
      state.cols = cols;
    } else {
      const mergedLegacy = this.parseAllowListedIds(
        [
          params[IF_URL_PARAMS.legacyModels],
          params[IF_URL_PARAMS.legacyIfevalModels],
          params[IF_URL_PARAMS.legacyMcModels],
        ]
          .filter(Boolean)
          .join(','),
        modelIds,
        MAX_SELECTED_MODELS
      );
      if (mergedLegacy.length > 0) {
        state.cols = mergedLegacy;
      }
    }

    const colSet = new Set(state.cols);
    const rawPlot = (params[IF_URL_PARAMS.plottedCols] ?? '').trim();
    if (rawPlot.toLowerCase() === 'none') {
      state.plottedCols = [];
    } else if (rawPlot) {
      const parsedPlot = new Set(this.parseAllowListedIds(rawPlot, colSet, MAX_SELECTED_MODELS));
      if (parsedPlot.size > 0) {
        state.plottedCols = state.cols.filter(id => parsedPlot.has(id));
      } else {
        state.plottedCols = this.sameStringList(state.cols, defaults.cols)
          ? defaults.plottedCols.filter(id => colSet.has(id))
          : [...state.cols];
      }
    } else if (this.sameStringList(state.cols, defaults.cols)) {
      state.plottedCols = defaults.plottedCols.filter(id => colSet.has(id));
    } else {
      state.plottedCols = [...state.cols];
    }

    const rows = this.parseAllowListedIds(
      params[IF_URL_PARAMS.rows],
      rowAllowSet,
      ALLOWED_MATRIX_ROWS.length
    ) as MatrixRowKey[];
    const hasExplicitRows = rows.length > 0;
    if (hasExplicitRows) {
      state.rows = rows;
    }

    const pbench = this.oneOf(params[IF_URL_PARAMS.projectionBenchmark], ALLOWED_PROJECTION_BENCHMARKS);
    if (pbench && !hasExplicitRows && !state.rows.includes(pbench)) {
      state.rows = [...state.rows, pbench];
    }

    // Resolve active forecast benchmark from selected rows (honoring pbench when multiple forecast benchmarks are selected)
    const selectedForecastRows = state.rows.filter(
      (r): r is 'ifbench' | 'ifbenchFast' | 'multichallenge' =>
        r === 'ifbench' || r === 'ifbenchFast' || r === 'multichallenge'
    );
    if (
      (pbench === 'ifbench' || pbench === 'ifbenchFast' || pbench === 'multichallenge') &&
      selectedForecastRows.includes(pbench)
    ) {
      state.projectionBenchmark = pbench;
    } else if (selectedForecastRows.length > 0) {
      state.projectionBenchmark = selectedForecastRows[0];
    } else if (pbench) {
      state.projectionBenchmark = pbench;
    }

    const targetScope: ReadonlyArray<ProjectionBenchmarkKey> =
      selectedForecastRows.length > 0 ? selectedForecastRows : [state.projectionBenchmark];
    const validProjectionTargets = new Set(
      targetScope.flatMap(b => (dataset.serverTargets[b] ?? []).map(t => t.id))
    );
    const projectionTarget = (params[IF_URL_PARAMS.projectionTarget] ?? '').trim();
    if (projectionTarget && validProjectionTargets.has(projectionTarget)) {
      state.projectionTargetId = projectionTarget;
    } else if (!validProjectionTargets.has(state.projectionTargetId)) {
      state.projectionTargetId = dataset.serverTargets[state.projectionBenchmark]?.[0]?.id ?? '';
    }

    const pace = this.oneOf(params[IF_URL_PARAMS.pace], ALLOWED_PACES);
    if (pace) {
      state.pace = pace;
    }

    return state;
  }

  private static oneOf<T extends string>(value: string | null | undefined, allowed: ReadonlyArray<T>): T | null {
    const trimmed = (value ?? '').trim();
    return (allowed as ReadonlyArray<string>).includes(trimmed) ? (trimmed as T) : null;
  }

  private static parseAllowListedIds(
    raw: string | null | undefined,
    allowList: ReadonlySet<string>,
    maxCount: number
  ): string[] {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) {
      return [];
    }
    const seen = new Set<string>();
    const result: string[] = [];
    for (const part of trimmed.split(',')) {
      const candidate = part.trim();
      if (candidate && allowList.has(candidate) && !seen.has(candidate)) {
        seen.add(candidate);
        result.push(candidate);
        if (result.length >= maxCount) {
          break;
        }
      }
    }
    return result;
  }

  private static sameStringList(a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean {
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }
}

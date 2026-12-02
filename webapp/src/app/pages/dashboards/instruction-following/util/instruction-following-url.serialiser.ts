import {
  BenchmarkKey,
  ForecastPace,
  InstructionFollowingDataset,
  InstructionFollowingTab,
  InstructionFollowingViewState,
  MatrixRowKey,
  ProjectionBenchmarkKey,
  SpotlightFamily,
} from '../interfaces/instruction-following.interface';

export const IF_URL_PARAMS = {
  tab: 'tab',
  cols: 'cols',
  rows: 'rows',
  rankingBenchmark: 'bench',
  rankingTarget: 'target',
  spotlight: 'spot',
  projectionBenchmark: 'pbench',
  projectionTarget: 'ptarget',
  pace: 'pace',
  trackedLineages: 'models',
  trackedMcModels: 'mcmodels',
} as const;

const ALLOWED_TABS: ReadonlyArray<InstructionFollowingTab> = ['matrix', 'ranking', 'projections'];
const ALLOWED_MATRIX_ROWS: ReadonlyArray<MatrixRowKey> = [
  'ifbench',
  'ifbenchFast',
  'thinkingLift',
  'ifeval',
  'multichallenge',
];
const ALLOWED_BENCHMARKS: ReadonlyArray<BenchmarkKey> = ['ifbench', 'ifeval', 'multichallenge'];
const ALLOWED_PROJECTION_BENCHMARKS: ReadonlyArray<ProjectionBenchmarkKey> = ['ifbench', 'multichallenge'];
const ALLOWED_SPOTLIGHTS: ReadonlyArray<SpotlightFamily> = ['gemma-4', 'gemma-3', 'qwen', 'other-local', 'all'];
const ALLOWED_PACES: ReadonlyArray<ForecastPace> = ['conservative', 'moderate'];

const MAX_COLUMNS = 32;
const MAX_TRACKED_LINEAGES = 9;

/**
 * Serialises dashboard state to clean query parameters and parses untrusted URL
 * query strings strictly against the dataset's allow-lists.
 */
export class InstructionFollowingUrlSerialiser {
  static buildDefaults(dataset: InstructionFollowingDataset): InstructionFollowingViewState {
    const defaultPreset =
      dataset.presets.find(p => p.id === 'vs-claude') ?? dataset.presets[0];
    const defaultCols = defaultPreset?.cols ?? dataset.models.slice(0, 8).map(m => m.id);
    const defaultRows: MatrixRowKey[] = defaultPreset?.rows?.length
      ? [...defaultPreset.rows]
      : ['ifbench', 'ifbenchFast', 'thinkingLift'];
    const defaultRankingTarget =
      dataset.serverTargets.ifbench.find(t => t.id === 'gemini-3.1-pro')?.id ??
      dataset.serverTargets.ifbench[0]?.id ??
      '';
    const defaultProjectionTarget =
      dataset.serverTargets.ifbench.find(t => t.id === 'qwen3.8-max')?.id ??
      dataset.serverTargets.ifbench[0]?.id ??
      '';

    return {
      tab: 'matrix',
      cols: [...defaultCols],
      rows: defaultRows,
      rankingBenchmark: 'ifbench',
      rankingTargetId: defaultRankingTarget,
      spotlight: 'gemma-4',
      projectionBenchmark: 'ifbench',
      projectionTargetId: defaultProjectionTarget,
      pace: 'conservative',
      trackedLineages: [],
      trackedMcModels: [],
    };
  }

  static toParams(
    state: InstructionFollowingViewState,
    defaults: InstructionFollowingViewState
  ): Record<string, string> {
    const params: Record<string, string> = {};

    if (state.tab !== defaults.tab) {
      params[IF_URL_PARAMS.tab] = state.tab;
    }
    if (!this.sameStringList(state.cols, defaults.cols) && state.cols.length > 0) {
      params[IF_URL_PARAMS.cols] = state.cols.join(',');
    }
    if (!this.sameStringList(state.rows, defaults.rows) && state.rows.length > 0) {
      params[IF_URL_PARAMS.rows] = state.rows.join(',');
    }
    if (state.rankingBenchmark !== defaults.rankingBenchmark) {
      params[IF_URL_PARAMS.rankingBenchmark] = state.rankingBenchmark;
    }
    if (state.rankingTargetId !== defaults.rankingTargetId && state.rankingTargetId) {
      params[IF_URL_PARAMS.rankingTarget] = state.rankingTargetId;
    }
    if (state.spotlight !== defaults.spotlight) {
      params[IF_URL_PARAMS.spotlight] = state.spotlight;
    }
    if (state.projectionBenchmark !== defaults.projectionBenchmark) {
      params[IF_URL_PARAMS.projectionBenchmark] = state.projectionBenchmark;
    }
    if (state.projectionTargetId !== defaults.projectionTargetId && state.projectionTargetId) {
      params[IF_URL_PARAMS.projectionTarget] = state.projectionTargetId;
    }
    if (state.pace !== defaults.pace) {
      params[IF_URL_PARAMS.pace] = state.pace;
    }
    if (!this.sameStringList(state.trackedLineages, defaults.trackedLineages) && state.trackedLineages.length > 0) {
      params[IF_URL_PARAMS.trackedLineages] = state.trackedLineages.join(',');
    }
    if (!this.sameStringList(state.trackedMcModels, defaults.trackedMcModels) && state.trackedMcModels.length > 0) {
      params[IF_URL_PARAMS.trackedMcModels] = state.trackedMcModels.join(',');
    }

    return params;
  }

  static fromParams(
    params: Record<string, string | null | undefined>,
    dataset: InstructionFollowingDataset,
    defaults: InstructionFollowingViewState
  ): InstructionFollowingViewState {
    const modelIds = new Set(dataset.models.map(m => m.id));
    const mcModelIds = new Set(
      dataset.models.filter(m => m.scores.multichallenge !== null).map(m => m.id)
    );
    const lineageIds = new Set(dataset.lineages.map(l => l.id));
    const rowAllowSet = new Set<string>(ALLOWED_MATRIX_ROWS);

    const state: InstructionFollowingViewState = {
      ...defaults,
      cols: [...defaults.cols],
      rows: [...defaults.rows],
      trackedLineages: [...defaults.trackedLineages],
      trackedMcModels: [...defaults.trackedMcModels],
    };

    const tab = this.oneOf(params[IF_URL_PARAMS.tab], ALLOWED_TABS);
    if (tab) {
      state.tab = tab;
    }

    const cols = this.parseAllowListedIds(params[IF_URL_PARAMS.cols], modelIds, MAX_COLUMNS);
    if (cols.length > 0) {
      state.cols = cols;
    }

    const rows = this.parseAllowListedIds(
      params[IF_URL_PARAMS.rows],
      rowAllowSet,
      ALLOWED_MATRIX_ROWS.length
    ) as MatrixRowKey[];
    if (rows.length > 0) {
      state.rows = rows;
    }

    const bench = this.oneOf(params[IF_URL_PARAMS.rankingBenchmark], ALLOWED_BENCHMARKS);
    if (bench) {
      state.rankingBenchmark = bench;
    }

    const validRankingTargets = new Set((dataset.serverTargets[state.rankingBenchmark] ?? []).map(t => t.id));
    const rankingTarget = (params[IF_URL_PARAMS.rankingTarget] ?? '').trim();
    if (rankingTarget && validRankingTargets.has(rankingTarget)) {
      state.rankingTargetId = rankingTarget;
    } else if (!validRankingTargets.has(state.rankingTargetId)) {
      state.rankingTargetId = dataset.serverTargets[state.rankingBenchmark]?.[0]?.id ?? '';
    }

    const spotlight = this.oneOf(params[IF_URL_PARAMS.spotlight], ALLOWED_SPOTLIGHTS);
    if (spotlight) {
      state.spotlight = spotlight;
    }

    const pbench = this.oneOf(params[IF_URL_PARAMS.projectionBenchmark], ALLOWED_PROJECTION_BENCHMARKS);
    if (pbench) {
      state.projectionBenchmark = pbench;
    }

    const validProjectionTargets = new Set((dataset.serverTargets[state.projectionBenchmark] ?? []).map(t => t.id));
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

    const tracked = this.parseAllowListedIds(params[IF_URL_PARAMS.trackedLineages], lineageIds, MAX_TRACKED_LINEAGES);
    if (tracked.length > 0) {
      state.trackedLineages = tracked;
    }

    const trackedMc = this.parseAllowListedIds(params[IF_URL_PARAMS.trackedMcModels], mcModelIds, MAX_COLUMNS);
    if (trackedMc.length > 0) {
      state.trackedMcModels = trackedMc;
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

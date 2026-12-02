import {
  BenchmarkKey,
  ForecastPace,
  InstructionFollowingDataset,
  InstructionFollowingTab,
  InstructionFollowingViewState,
  ProjectionBenchmarkKey,
  SpotlightFamily,
} from '../interfaces/instruction-following.interface';

export const IF_URL_PARAMS = {
  tab: 'tab',
  cols: 'cols',
  rankingBenchmark: 'bench',
  rankingTarget: 'target',
  spotlight: 'spot',
  projectionBenchmark: 'pbench',
  projectionTarget: 'ptarget',
  pace: 'pace',
  trackedLineages: 'models',
} as const;

const ALLOWED_TABS: ReadonlyArray<InstructionFollowingTab> = ['matrix', 'ranking', 'projections'];
const ALLOWED_BENCHMARKS: ReadonlyArray<BenchmarkKey> = ['ifbench', 'ifeval', 'multichallenge'];
const ALLOWED_PROJECTION_BENCHMARKS: ReadonlyArray<ProjectionBenchmarkKey> = ['ifbench', 'multichallenge'];
const ALLOWED_SPOTLIGHTS: ReadonlyArray<SpotlightFamily> = ['gemma-4', 'gemma-3', 'qwen', 'other-local', 'all'];
const ALLOWED_PACES: ReadonlyArray<ForecastPace> = ['conservative', 'moderate'];

const MAX_COLUMNS = 16;
const MAX_TRACKED_LINEAGES = 9;

/**
 * Serialises dashboard state to clean query parameters and parses untrusted URL
 * query strings strictly against the dataset's allow-lists.
 */
export class InstructionFollowingUrlSerialiser {
  static buildDefaults(dataset: InstructionFollowingDataset): InstructionFollowingViewState {
    const defaultCols = dataset.presets[0]?.cols ?? dataset.models.slice(0, 8).map(m => m.id);
    const defaultRankingTarget =
      dataset.serverTargets.ifbench.find(t => t.id === 'gemini-3.1-pro')?.id ??
      dataset.serverTargets.ifbench[0]?.id ??
      '';
    const defaultProjectionTarget =
      dataset.serverTargets.ifbench.find(t => t.id === 'gemini-4-neon')?.id ??
      dataset.serverTargets.ifbench[0]?.id ??
      '';

    return {
      tab: 'matrix',
      cols: [...defaultCols],
      rankingBenchmark: 'ifbench',
      rankingTargetId: defaultRankingTarget,
      spotlight: 'gemma-4',
      projectionBenchmark: 'ifbench',
      projectionTargetId: defaultProjectionTarget,
      pace: 'conservative',
      trackedLineages: [...dataset.defaultTrackedLineages],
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

    return params;
  }

  static fromParams(
    params: Record<string, string | null | undefined>,
    dataset: InstructionFollowingDataset,
    defaults: InstructionFollowingViewState
  ): InstructionFollowingViewState {
    const modelIds = new Set(dataset.models.map(m => m.id));
    const lineageIds = new Set(dataset.lineages.map(l => l.id));

    const state: InstructionFollowingViewState = {
      ...defaults,
      cols: [...defaults.cols],
      trackedLineages: [...defaults.trackedLineages],
    };

    const tab = this.oneOf(params[IF_URL_PARAMS.tab], ALLOWED_TABS);
    if (tab) {
      state.tab = tab;
    }

    const cols = this.parseAllowListedIds(params[IF_URL_PARAMS.cols], modelIds, MAX_COLUMNS);
    if (cols.length > 0) {
      state.cols = cols;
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

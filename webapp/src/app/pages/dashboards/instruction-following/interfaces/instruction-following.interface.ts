export type InstructionFollowingTab = 'matrix' | 'ranking' | 'projections';

export type BenchmarkKey = 'ifbench' | 'ifeval' | 'multichallenge';

export type ProjectionBenchmarkKey = 'ifbench' | 'multichallenge';

export type ForecastPace = 'conservative' | 'moderate';

export type SpotlightFamily = 'gemma-4' | 'gemma-3' | 'qwen' | 'other-local' | 'all';

export type ModelDeployment = 'local' | 'server';

export type MatrixRowKey = 'ifbench' | 'ifbenchFast' | 'thinkingLift' | 'ifeval' | 'multichallenge';

export type PresetGroup = 'family' | 'comparison';

export interface ModelScores {
  ifeval: number | null;
  ifbench: number | null;
  ifbenchFast: number | null;
  multichallenge: number | null;
}

export interface BenchmarkModel {
  id: string;
  name: string;
  provider: string;
  family: string;
  deployment: ModelDeployment;
  paramsShort: string;
  paramsDetail: string;
  releasedLabel: string;
  releasedYear: number;
  scores: ModelScores;
  estimatedScores?: {
    ifbench?: number;
  };
  sources: Partial<Record<BenchmarkKey, string>>;
}

export interface LineagePoint {
  year: number;
  score: number;
  label: string;
  date: string;
}

export interface LineageDefinition {
  id: string;
  title: string;
  subtitle: string;
  shortMeta: string;
  dumbbellSub: string;
  points: LineagePoint[];
}

export interface ServerTargetOption {
  id: string;
  name: string;
  score: number;
  estimated: boolean;
}

export interface MatrixPreset {
  id: string;
  label: string;
  group: PresetGroup;
  cols: string[];
  rows: MatrixRowKey[];
}

export interface InstructionFollowingDataset {
  metadata: {
    updatedAt: string;
    version: string;
    notes: string;
  };
  presets: MatrixPreset[];
  models: BenchmarkModel[];
  lineages: LineageDefinition[];
  defaultTrackedLineages: string[];
  serverTargets: Record<BenchmarkKey, ServerTargetOption[]>;
}

export interface InstructionFollowingViewState {
  tab: InstructionFollowingTab;
  cols: string[];
  rows: MatrixRowKey[];
  rankingBenchmark: BenchmarkKey;
  rankingTargetId: string;
  spotlight: SpotlightFamily;
  projectionBenchmark: ProjectionBenchmarkKey;
  projectionTargetId: string;
  pace: ForecastPace;
  trackedLineages: string[];
  trackedMcModels: string[];
}

export interface MatrixRowMeta {
  key: MatrixRowKey;
  title: string;
  chipLabel: string;
  description: string;
  source: string;
  isDelta?: boolean;
}

export interface MatrixBenchmarkToggleViewModel {
  key: MatrixRowKey;
  label: string;
  filledCount: number;
  totalCount: number;
  active: boolean;
}

export interface MatrixRowViewModel {
  meta: MatrixRowMeta;
  cells: Array<{
    modelId: string;
    value: number | null;
    formatted: string;
    isWinner: boolean;
  }>;
}

export interface ProjectionDropdownOption {
  id: string;
  title: string;
  meta: string;
  score: number;
  gain?: number;
  active: boolean;
}

export interface ProjectionFamilyDropdownViewModel {
  familyId: string;
  label: string;
  selectedCount: number;
  totalCount: number;
  options: ProjectionDropdownOption[];
}

export interface RankingRowViewModel {
  model: BenchmarkModel;
  score: number;
  fastScore: number | null;
  delta: number;
  deltaFormatted: string;
  source: string;
  isSpotlighted: boolean;
  barWidthPct: number;
  fastTickPct: number | null;
}

export interface DumbbellRowViewModel {
  id: string;
  title: string;
  sub: string;
  oldScore: number;
  newScore: number;
  gain: number;
  oldLabel: string;
  newLabel: string;
  oldDate: string;
  newDate: string;
  x1: number;
  x2: number;
  cy: number;
}

export interface ForecastPointViewModel {
  x: number;
  y: number;
  year: number;
  score: number;
  label: string;
  date: string;
  kind: 'start' | 'mid' | 'now' | 'end' | 'crossover';
}

export interface ModelForecastCardViewModel {
  lineage: LineageDefinition;
  verdictText: string;
  verdictHit: boolean;
  startScore: number;
  nowScore: number;
  endScore: number;
  endScoreConservative: number;
  endScoreModerate: number;
  histPath: string;
  activeForecastPath: string;
  altForecastPath: string;
  conePolygonPoints: string;
  forecastZoneX: number;
  targetY: number;
  targetLabel: string;
  startDot: ForecastPointViewModel;
  midDots: ForecastPointViewModel[];
  nowDot: ForecastPointViewModel;
  endDot: ForecastPointViewModel;
  crossoverDot: (ForecastPointViewModel & { badgeText: string }) | null;
  endLabelAbove: boolean;
}

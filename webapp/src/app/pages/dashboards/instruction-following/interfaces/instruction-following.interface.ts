export type BenchmarkKey =
  | 'ifbench'
  | 'ifbenchFast'
  | 'ifeval'
  | 'multichallenge';

export type ProjectionBenchmarkKey = BenchmarkKey;

export type ForecastPace = 'conservative' | 'moderate' | 'optimistic';

export type ModelDeployment = 'local' | 'server';

export type MatrixRowKey = BenchmarkKey;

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

export type ForecastBenchmarkKey = 'ifbench' | 'ifbenchFast' | 'multichallenge';

export interface TargetBenchmarkScore {
  benchmark: ForecastBenchmarkKey;
  score: number;
  estimated: boolean;
}

export interface TargetFamilyOptionViewModel extends ServerTargetOption {
  logoUrl?: string;
  releasedLabel?: string;
  benchmarkScores: TargetBenchmarkScore[];
}

export interface TargetFamilySectionViewModel {
  sectionId: string;
  label: string;
  options: TargetFamilyOptionViewModel[];
}

export interface TargetFamilyGroupViewModel {
  familyId: string;
  label: string;
  logoUrl?: string;
  activeTarget: TargetFamilyOptionViewModel | null;
  options: TargetFamilyOptionViewModel[];
  sections: TargetFamilySectionViewModel[];
}

export interface MatrixPreset {
  id: string;
  label: string;
  group: PresetGroup;
  cols: string[];
  plottedCols?: string[];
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
  benchmarkLineages?: {
    ifbenchFast?: LineageDefinition[];
    ifeval: LineageDefinition[];
    multichallenge: LineageDefinition[];
  };
  defaultTrackedLineages: string[];
  serverTargets: Partial<Record<BenchmarkKey, ServerTargetOption[]>> & {
    ifbench: ServerTargetOption[];
    ifeval: ServerTargetOption[];
    multichallenge: ServerTargetOption[];
  };
}

export interface InstructionFollowingViewState {
  cols: string[];
  plottedCols: string[];
  rows: MatrixRowKey[];
  projectionBenchmark: ProjectionBenchmarkKey;
  projectionTargetId: string;
  pace: ForecastPace;
}

export interface MatrixRowMeta {
  key: MatrixRowKey;
  title: string;
  chipLabel: string;
  shortSubtitle: string;
  description: string;
  source: string;
}

export interface MatrixBenchmarkToggleViewModel {
  key: MatrixRowKey;
  label: string;
  filledCount: number;
  totalCount: number;
  active: boolean;
}

export interface MatrixSourceCitation {
  id: string;
  index: number;
  title: string;
  detail: string;
  url: string;
  urlLabel: string;
  isAuthorRun?: boolean;
}

export interface MatrixCitationPopover {
  cellKey: string;
  modelName: string;
  benchmarkTitle: string;
  scoreFormatted: string;
  citation: MatrixSourceCitation;
  leftPx: number;
  topPx: number;
  alignRight: boolean;
  pinned: boolean;
}

export interface MatrixRowViewModel {
  meta: MatrixRowMeta;
  cells: Array<{
    modelId: string;
    modelName: string;
    value: number | null;
    formatted: string;
    isWinner: boolean;
    citation: MatrixSourceCitation | null;
  }>;
}

export interface ProjectionDropdownOption {
  id: string;
  title: string;
  meta: string;
  score: number | null;
  scoreLabel?: string;
  logoUrl?: string;
  gain?: number;
  active: boolean;
  disabled?: boolean;
  disabledReason?: string;
}

export interface ProjectionDropdownSection {
  sectionId: string;
  label: string;
  selectedCount: number;
  selectableCount: number;
  options: ProjectionDropdownOption[];
}

export interface ProjectionFamilyDropdownViewModel {
  familyId: string;
  label: string;
  logoUrl?: string;
  selectedCount: number;
  selectableCount: number;
  totalCount: number;
  sections: ProjectionDropdownSection[];
}

export interface ForecastHoverPopover {
  cardId: string;
  kind: 'verified' | 'projected';
  x: number;
  y: number;
  leftPct: number;
  topPct: number;
  alignRight: boolean;
  title: string;
  dateLabel: string;
  score: number;
  rangeText: string | null;
  deltaFormatted: string;
  deltaPositive: boolean;
  targetName: string;
}

export interface DumbbellPointViewModel {
  x: number;
  score: number;
  label: string;
  date: string;
}

export interface DumbbellSegmentViewModel {
  key: string;
  fromLabel: string;
  toLabel: string;
  fromDate: string;
  toDate: string;
  fromScore: number;
  toScore: number;
  gain: number;
  gainShort: string;
  gainFull: string;
  isPositive: boolean;
  x1: number;
  x2: number;
  labelX: number;
  pillWidth: number;
  above: boolean;
  tooltip: string;
}

export interface DumbbellRowViewModel {
  id: string;
  title: string;
  sub: string;
  dateSpan: string;
  shortSpan: string;
  kind: 'lineage' | 'single' | 'no-data';
  oldScore: number;
  newScore: number;
  gain: number;
  gainFormatted: string;
  oldLabel: string;
  newLabel: string;
  oldDate: string;
  newDate: string;
  x1: number;
  x2: number;
  minX: number;
  maxX: number;
  midX: number;
  startLabelX: number;
  startLabelAnchor: 'start' | 'end';
  endLabelX: number;
  endLabelAnchor: 'start' | 'end';
  showArrowHead: boolean;
  intermediateDots: DumbbellPointViewModel[];
  allPoints: DumbbellPointViewModel[];
  segments: DumbbellSegmentViewModel[];
  allPointsSummary: string;
  cy: number;
}

export interface DumbbellHoverPopover {
  rowId: string;
  rowIndex: number;
  benchmark?: BenchmarkKey;
  benchmarkLabel?: string;
  kind: 'milestone' | 'segment';
  x: number;
  y: number;
  anchorX: number;
  rowTop: number;
  rowBottom: number;
  leftPx: number;
  topPx: number;
  alignRight: boolean;
  title: string;
  dateLabel: string;
  primaryValue: string;
  primaryTone: 'local' | 'win' | 'neg';
  deltaFormatted: string;
  deltaTone: 'win' | 'neg' | 'muted';
  subtitle: string;
}

export interface MultiDumbbellLaneViewModel {
  key: string;
  modelId: string;
  modelTitle: string;
  benchmark: BenchmarkKey | null;
  benchmarkLabel: string;
  sub: string;
  dateSpan: string;
  shortSpan: string;
  kind: 'lineage' | 'single' | 'no-data';
  oldScore: number;
  newScore: number;
  gain: number;
  gainFormatted: string;
  oldLabel: string;
  newLabel: string;
  oldDate: string;
  newDate: string;
  x1: number;
  x2: number;
  minX: number;
  maxX: number;
  midX: number;
  startLabelX: number;
  startLabelAnchor: 'start' | 'end';
  endLabelX: number;
  endLabelAnchor: 'start' | 'end';
  showArrowHead: boolean;
  intermediateDots: DumbbellPointViewModel[];
  allPoints: DumbbellPointViewModel[];
  segments: DumbbellSegmentViewModel[];
  allPointsSummary: string;
  emptyPillText?: string;
  emptyPillWidth?: number;
  y0: number;
  y1: number;
  cy: number;
}

export interface MultiDumbbellGroupViewModel {
  modelId: string;
  title: string;
  meta: string;
  hasData: boolean;
  y0: number;
  y1: number;
  midY: number;
  lanes: MultiDumbbellLaneViewModel[];
}

export interface MultiDumbbellLayoutViewModel {
  width: number;
  height: number;
  showBenchmarkCol: boolean;
  colBenchX: number;
  colGainX: number;
  trackLeft: number;
  trackRight: number;
  top: number;
  gridBottom: number;
  groups: MultiDumbbellGroupViewModel[];
  lanes: MultiDumbbellLaneViewModel[];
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
  hasHistory: boolean;
  verdictText: string;
  verdictHit: boolean;
  startScore: number;
  nowScore: number;
  endScore: number;
  endScoreConservative: number;
  endScoreModerate: number;
  endScoreOptimistic: number;
  learnedSlope: number;
  slopeSE: number;
  fitR2: number | null;
  nextYearGain: number;
  pointsUsed: number;
  histPath: string;
  activeForecastPath: string;
  altForecastPaths: string[];
  conePolygonPoints: string;
  forecastZoneX: number;
  targetY: number;
  targetLabel: string;
  startDot: ForecastPointViewModel;
  midDots: ForecastPointViewModel[];
  nowDot: ForecastPointViewModel;
  endDot: ForecastPointViewModel;
  crossoverDot: (ForecastPointViewModel & { badgeText: string }) | null;
  nowLabelAbove: boolean;
  endLabelAbove: boolean;
}

export interface MultiForecastSeriesViewModel {
  benchmark: BenchmarkKey;
  benchmarkLabel: string;
  benchmarkShortLabel: string;
  hasForecast: boolean;
  lineage: LineageDefinition;
  hasHistory: boolean;
  nowScore: number;
  endScore: number | null;
  learnedSlope: number | null;
  fitR2: number | null;
  nextYearGain: number | null;
  pointsUsed: number;
  histPath: string;
  activeForecastPath: string;
  altForecastPaths: string[];
  conePolygonPoints: string;
  forecastZoneX: number;
  target: ServerTargetOption | null;
  targetY: number | null;
  targetLabelY: number | null;
  targetLabel: string | null;
  startDot: ForecastPointViewModel;
  midDots: ForecastPointViewModel[];
  nowDot: ForecastPointViewModel;
  endDot: ForecastPointViewModel | null;
  endLabelY: number;
  crossoverDot: (ForecastPointViewModel & { badgeText: string }) | null;
  nowLabelAbove: boolean;
  endLabelAbove: boolean;
}

export interface MultiForecastCardViewModel {
  modelId: string;
  title: string;
  forecastZoneX: number;
  hasAnyForecast: boolean;
  series: MultiForecastSeriesViewModel[];
}

export interface MultiForecastHoverRow {
  benchmark: BenchmarkKey;
  benchmarkLabel: string;
  kind: 'verified' | 'projected';
  x: number;
  y: number;
  score: number;
  rangeText: string | null;
  deltaFormatted: string | null;
  deltaPositive: boolean;
  targetName: string | null;
  subtitle: string;
}

export interface MultiForecastHoverPopover {
  cardId: string;
  title: string;
  dateLabel: string;
  x: number;
  leftPct: number;
  topPct: number;
  alignRight: boolean;
  rows: MultiForecastHoverRow[];
}

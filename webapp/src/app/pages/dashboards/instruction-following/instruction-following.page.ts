import {Component, DOCUMENT, HostListener, Inject, OnInit, PLATFORM_ID} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {CdkDragDrop, moveItemInArray} from '@angular/cdk/drag-drop';
import {Title} from '@angular/platform-browser';
import {ActivatedRoute, Router} from '@angular/router';

import {BasePage} from '../../base-page';
import {
  BenchmarkKey,
  BenchmarkModel,
  DumbbellHoverPopover,
  ForecastHoverPopover,
  ForecastPace,
  InstructionFollowingDataset,
  InstructionFollowingViewState,
  LineageDefinition,
  MatrixBenchmarkToggleViewModel,
  MatrixCitationPopover,
  MatrixRowKey,
  MatrixRowMeta,
  MatrixRowViewModel,
  MatrixSourceCitation,
  ModelForecastCardViewModel,
  MultiDumbbellLayoutViewModel,
  ProjectionDropdownOption,
  ProjectionDropdownSection,
  ProjectionFamilyDropdownViewModel,
  ServerTargetOption,
  TargetFamilyGroupViewModel,
  TargetFamilyOptionViewModel,
} from './interfaces/instruction-following.interface';
import {InstructionFollowingDatasetService} from './services/instruction-following-dataset.service';
import {
  FORECAST_CHART_BOX,
  FORECAST_MAX_YEAR,
  FORECAST_MIN_YEAR,
  ForecastCalculator,
} from './util/forecast.calculator';
import {InstructionFollowingUrlSerialiser} from './util/instruction-following-url.serialiser';

const UNIFIED_BENCHMARKS: ReadonlyArray<MatrixRowMeta> = [
  {
    key: 'ifbench',
    title: 'IFBench (Thinking)',
    chipLabel: 'IFBench (Thinking)',
    shortSubtitle: '58 unseen rules · 2024→2029',
    description: '58 unseen out-of-domain rules · prompt-level loose',
    source: 'Artificial Analysis + arXiv:2607.02770 + Local IFBench (300)',
  },
  {
    key: 'ifbenchFast',
    title: 'IFBench (Fast)',
    chipLabel: 'IFBench (Fast)',
    shortSubtitle: 'Non-reasoning · 2024→2029',
    description: '58 unseen out-of-domain rules · no reasoning',
    source: 'Artificial Analysis + Local IFBench (300)',
  },
  {
    key: 'ifeval',
    title: 'IFEval',
    chipLabel: 'IFEval',
    shortSubtitle: '25 rules · 2024→2026',
    description: '25 standard verifiable formatting rules (vendor-reported)',
    source: 'Official Model Cards · Sub-metrics vary by lab',
  },
  {
    key: 'multichallenge',
    title: 'MultiChallenge',
    chipLabel: 'MultiChallenge',
    shortSubtitle: 'Multi-turn · 2024→2026',
    description: 'Multi-turn chat memory, editing & steering (Text)',
    source: 'Scale Labs SEAL + Public Split (Gemma 1.0–3 1B, 3 12B, 4 12B)',
  },
];

interface SnapshotBarRow {
  model: BenchmarkModel;
  score: number | null;
  delta: number | null;
  deltaFormatted: string;
  isTarget: boolean;
}

interface SnapshotSectionViewModel {
  benchmark: 'ifeval' | 'multichallenge';
  benchmarkLabel: string;
  title: string;
  sourceBadge: string;
  noteLead: string;
  noteBody: string;
  activeTarget: ServerTargetOption | null;
  targetFamilyGroups: TargetFamilyGroupViewModel[];
  rows: SnapshotBarRow[];
}

interface ForecastCardSlot {
  id: string;
  title: string;
  card: ModelForecastCardViewModel;
}

@Component({
  selector: 'app-instruction-following-dashboard',
  templateUrl: './instruction-following.page.html',
  styleUrl: './instruction-following.page.scss',
  standalone: false,
  host: {class: 'block h-full'},
})
export class InstructionFollowingPage extends BasePage implements OnInit {
  dataset: InstructionFollowingDataset | null = null;
  defaults: InstructionFollowingViewState | null = null;
  state: InstructionFollowingViewState = {
    cols: [],
    rows: ['ifbench', 'ifeval'],
    projectionBenchmark: 'ifbench',
    projectionTargetId: 'qwen3.8-max',
    pace: 'moderate',
  };

  loadError = false;
  addPopoverOpen = false;
  openFamilyDropdownId: string | null = null;
  openTargetDropdownKey: string | null = null;
  addSearchQuery = '';
  copiedLink = false;
  hoveredDumbbellLaneKey: string | null = null;
  hoveredDumbbellPopover: DumbbellHoverPopover | null = null;
  hoveredForecastPopover: ForecastHoverPopover | null = null;
  activeCitationPopover: MatrixCitationPopover | null = null;

  readonly benchmarks = UNIFIED_BENCHMARKS;
  readonly forecastBox = FORECAST_CHART_BOX;
  readonly pctTicks = [0, 25, 50, 75, 100];
  readonly yearTicks = [2024, 2025, 2026, 2027, 2028, 2029];

  // Derived view models (all driven by the single shared state.cols + state.rows selection)
  globalFamilyDropdowns: ProjectionFamilyDropdownViewModel[] = [];
  selectedBenchmarks: MatrixRowMeta[] = [];
  forecastTargetFamilyGroups: TargetFamilyGroupViewModel[] = [];
  matrixModels: BenchmarkModel[] = [];
  matrixRows: MatrixRowViewModel[] = [];
  benchmarkToggles: MatrixBenchmarkToggleViewModel[] = [];
  multiDumbbellLayout: MultiDumbbellLayoutViewModel = ForecastCalculator.buildMultiDumbbellLayout(
    [],
    false
  );
  forecastCardSlots: ForecastCardSlot[] = [];
  forecastMissingModels: string[] = [];
  snapshotSections: SnapshotSectionViewModel[] = [];

  private targetIdByBenchmark: Record<BenchmarkKey, string> = {
    ifbench: 'qwen3.8-max',
    ifbenchFast: 'claude-opus-4.6',
    ifeval: 'claude-3.7-sonnet',
    multichallenge: 'gemini-4-carbon',
  };
  private modelById = new Map<string, BenchmarkModel>();
  private lineageMaps: Record<BenchmarkKey, Map<string, LineageDefinition>> = {
    ifbench: new Map(),
    ifbenchFast: new Map(),
    ifeval: new Map(),
    multichallenge: new Map(),
  };
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private citationCloseTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    @Inject(DOCUMENT) document: Document,
    @Inject(PLATFORM_ID) private readonly platformId: object,
    titleService: Title,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly datasetService: InstructionFollowingDatasetService
  ) {
    super(document, titleService);
  }

  override ngOnInit(): void {
    super.ngOnInit();
    this.setTitle('Instruction Following Benchmarks');

    this.subscriptions.push(
      this.datasetService.load().subscribe({
        next: dataset => {
          this.dataset = dataset;
          this.modelById = new Map(dataset.models.map(m => [m.id, m]));
          this.lineageMaps = {
            ifbench: new Map(dataset.lineages.map(l => [l.id, l])),
            ifbenchFast: new Map(
              (dataset.benchmarkLineages?.ifbenchFast ?? []).map(l => [l.id, l])
            ),
            ifeval: new Map((dataset.benchmarkLineages?.ifeval ?? []).map(l => [l.id, l])),
            multichallenge: new Map(
              (dataset.benchmarkLineages?.multichallenge ?? []).map(l => [l.id, l])
            ),
          };
          this.defaults = InstructionFollowingUrlSerialiser.buildDefaults(dataset);

          const rawParams = this.route.snapshot.queryParams as Record<string, string | undefined>;
          this.state = InstructionFollowingUrlSerialiser.fromParams(rawParams, dataset, this.defaults);
          this.initPerBenchmarkTargets(dataset);
          this.recomputeAll();
        },
        error: () => {
          this.loadError = true;
        },
      })
    );
  }

  private initPerBenchmarkTargets(dataset: InstructionFollowingDataset): void {
    const preferredIds: Record<BenchmarkKey, string> = {
      ifbench: 'qwen3.8-max',
      ifbenchFast: 'claude-opus-4.6',
      ifeval: 'claude-3.7-sonnet',
      multichallenge: 'gemini-4-carbon',
    };
    for (const key of ['ifbench', 'ifbenchFast', 'ifeval', 'multichallenge'] as const) {
      const list = dataset.serverTargets[key] ?? [];
      const match = list.find(t => t.id === preferredIds[key]) ?? list[0];
      this.targetIdByBenchmark[key] = match?.id ?? '';
    }
    if (this.state.projectionTargetId) {
      const activeList = dataset.serverTargets[this.state.projectionBenchmark] ?? [];
      if (activeList.some(t => t.id === this.state.projectionTargetId)) {
        this.targetIdByBenchmark[this.state.projectionBenchmark] = this.state.projectionTargetId;
      }
    }
  }

  override ngOnDestroy(): void {
    super.ngOnDestroy();
    if (this.copyTimer) {
      clearTimeout(this.copyTimer);
    }
    this.cancelCitationCloseTimer();
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.closeAllPopovers();
  }

  closeAllPopovers(): void {
    this.addPopoverOpen = false;
    this.openFamilyDropdownId = null;
    this.openTargetDropdownKey = null;
    this.cancelCitationCloseTimer();
    this.activeCitationPopover = null;
  }

  // ── Matrix Source Citation Popover ──────────────────────────────────────────

  openCitationPopover(
    rowMeta: MatrixRowMeta,
    cell: MatrixRowViewModel['cells'][number],
    triggerEl: Element,
    cardEl: Element,
    pin: boolean,
    event?: MouseEvent
  ): void {
    if (event) {
      event.stopPropagation();
    }
    if (!cell.citation) {
      return;
    }
    this.cancelCitationCloseTimer();
    const cellKey = `${rowMeta.key}::${cell.modelId}`;
    if (pin && this.activeCitationPopover?.cellKey === cellKey && this.activeCitationPopover.pinned) {
      this.activeCitationPopover = null;
      return;
    }
    if (!pin && this.activeCitationPopover?.pinned && this.activeCitationPopover.cellKey !== cellKey) {
      return;
    }
    if (pin) {
      this.addPopoverOpen = false;
      this.openFamilyDropdownId = null;
      this.openTargetDropdownKey = null;
    }

    const triggerRect = triggerEl.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    const leftPx = triggerRect.left - cardRect.left + triggerRect.width / 2;
    const topPx = triggerRect.bottom - cardRect.top + 8;
    const alignRight = leftPx > cardRect.width - 280 && leftPx > 260;

    this.activeCitationPopover = {
      cellKey,
      modelName: cell.modelName,
      benchmarkTitle: rowMeta.title,
      scoreFormatted: cell.formatted,
      citation: cell.citation,
      leftPx,
      topPx,
      alignRight,
      pinned: pin || Boolean(this.activeCitationPopover?.cellKey === cellKey && this.activeCitationPopover.pinned),
    };
  }

  scheduleCitationClose(): void {
    if (!this.activeCitationPopover || this.activeCitationPopover.pinned) {
      return;
    }
    this.cancelCitationCloseTimer();
    this.citationCloseTimer = setTimeout(() => {
      if (this.activeCitationPopover && !this.activeCitationPopover.pinned) {
        this.activeCitationPopover = null;
      }
    }, 180);
  }

  cancelCitationCloseTimer(): void {
    if (this.citationCloseTimer) {
      clearTimeout(this.citationCloseTimer);
      this.citationCloseTimer = null;
    }
  }

  closeCitationPopover(event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }
    this.cancelCitationCloseTimer();
    this.activeCitationPopover = null;
  }

  // ── URL sync ────────────────────────────────────────────────────────────────

  get shareableUrlPreview(): string {
    if (!this.defaults) {
      return '?cols=...';
    }
    if (this.state.cols.length === 0) {
      return 'No models selected';
    }
    const params = InstructionFollowingUrlSerialiser.toParams(this.state, this.defaults);
    if (!params['cols']) {
      params['cols'] = this.state.cols.join(',');
    }
    if (!params['rows']) {
      params['rows'] = this.state.rows.join(',');
    }
    const qs = Object.entries(params)
      .map(([k, v]) => `${k}=${v}`)
      .join('&');
    return `?${qs}`;
  }

  async copyShareableLink(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !this.defaults) {
      return;
    }
    const params = InstructionFollowingUrlSerialiser.toParams(this.state, this.defaults);
    if (!params['cols'] && this.state.cols.length > 0) {
      params['cols'] = this.state.cols.join(',');
    }
    if (!params['rows'] && this.state.rows.length > 0) {
      params['rows'] = this.state.rows.join(',');
    }
    const url = new URL(window.location.href);
    url.search = '';
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }

    try {
      await navigator.clipboard.writeText(url.toString());
      this.copiedLink = true;
      if (this.copyTimer) {
        clearTimeout(this.copyTimer);
      }
      this.copyTimer = setTimeout(() => {
        this.copiedLink = false;
      }, 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts; fail quietly.
    }
  }

  private syncUrl(): void {
    if (!this.defaults) {
      return;
    }
    const queryParams = InstructionFollowingUrlSerialiser.toParams(this.state, this.defaults);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      replaceUrl: true,
    });
  }

  // ── Global Unified Model Selection ──────────────────────────────────────────

  toggleModel(modelId: string): void {
    const model = this.modelById.get(modelId);
    if (!model) {
      return;
    }
    if (this.state.cols.includes(modelId)) {
      this.state.cols = this.state.cols.filter(id => id !== modelId);
    } else {
      const wasEmpty = this.state.cols.length === 0;
      this.state.cols = [...this.state.cols, modelId];
      this.ensureVisibleRowsForModels([model], wasEmpty);
    }
    this.recomputeAll();
    this.syncUrl();
  }

  selectModelFamily(familyId: string, selectAll: boolean, sectionId?: string): void {
    const group = this.globalFamilyDropdowns.find(g => g.familyId === familyId);
    if (!group) {
      return;
    }
    const targetSections = sectionId
      ? group.sections.filter(s => s.sectionId === sectionId)
      : group.sections;
    const ids = targetSections.flatMap(s => s.options.filter(o => !o.disabled).map(o => o.id));
    const idSet = new Set(ids);

    if (selectAll) {
      const wasEmpty = this.state.cols.length === 0;
      const existing = new Set(this.state.cols);
      const addedIds = ids.filter(id => !existing.has(id));
      this.state.cols = [...this.state.cols, ...addedIds];
      const addedModels = addedIds
        .map(id => this.modelById.get(id))
        .filter((m): m is BenchmarkModel => Boolean(m));
      this.ensureVisibleRowsForModels(addedModels, wasEmpty);
    } else {
      this.state.cols = this.state.cols.filter(id => !idSet.has(id));
    }
    this.recomputeAll();
    this.syncUrl();
  }

  removeModel(modelId: string): void {
    this.state.cols = this.state.cols.filter(id => id !== modelId);
    if (this.hoveredForecastPopover?.cardId === modelId) {
      this.hoveredForecastPopover = null;
    }
    this.recomputeAll();
    this.syncUrl();
  }

  clearModelSelection(): void {
    this.state.cols = [];
    this.hoveredForecastPopover = null;
    this.closeAllPopovers();
    this.recomputeAll();
    this.syncUrl();
  }

  applyQuickSelection(preset: 'gemma-4' | 'gemma-all' | 'local-flagships'): void {
    if (!this.dataset) {
      return;
    }
    let nextIds: string[] = [];
    if (preset === 'gemma-4') {
      nextIds = this.dataset.models.filter(m => m.id.startsWith('gemma-4')).map(m => m.id);
    } else if (preset === 'gemma-all') {
      nextIds = this.dataset.models.filter(m => m.id.startsWith('gemma-')).map(m => m.id);
    } else if (preset === 'local-flagships') {
      nextIds = [...this.dataset.defaultTrackedLineages];
    }

    const addedModels = nextIds
      .map(id => this.modelById.get(id))
      .filter((m): m is BenchmarkModel => Boolean(m));
    this.state.cols = nextIds;
    this.ensureVisibleRowsForModels(addedModels, true);
    this.recomputeAll();
    this.syncUrl();
  }

  get allGemmaModelCount(): number {
    return this.dataset?.models.filter(m => m.id.startsWith('gemma-')).length ?? 0;
  }

  private hasAnyScore(m: BenchmarkModel): boolean {
    return (
      m.scores.ifbench !== null ||
      m.scores.ifbenchFast !== null ||
      m.scores.ifeval !== null ||
      m.scores.multichallenge !== null
    );
  }

  private ensureVisibleRowsForModels(models: BenchmarkModel[], replaceRows: boolean): void {
    if (!models.length) {
      return;
    }
    const nextRows = replaceRows ? new Set<MatrixRowKey>() : new Set<MatrixRowKey>(this.state.rows);
    for (const model of models) {
      const hasVisible = [...nextRows].some(key => model.scores[key] !== null);
      if (!hasVisible) {
        if (model.scores.ifbench !== null) {
          nextRows.add('ifbench');
        } else if (model.scores.multichallenge !== null) {
          nextRows.add('multichallenge');
        } else if (model.scores.ifeval !== null) {
          nextRows.add('ifeval');
        } else if (model.scores.ifbenchFast !== null) {
          nextRows.add('ifbenchFast');
        }
      }
    }
    if (nextRows.size > 0) {
      this.state.rows = UNIFIED_BENCHMARKS.map(r => r.key).filter(k => nextRows.has(k));
    }
  }

  // ── Benchmark Matrix actions ────────────────────────────────────────────────

  toggleMatrixRow(key: MatrixRowKey): void {
    const activeSet = new Set(this.state.rows);
    if (activeSet.has(key)) {
      if (this.state.rows.length <= 1) {
        return;
      }
      activeSet.delete(key);
    } else {
      activeSet.add(key);
    }
    this.state.rows = UNIFIED_BENCHMARKS.map(r => r.key).filter(k => activeSet.has(k));
    this.syncActiveForecastBenchmarkWithRows();
    this.hoveredDumbbellLaneKey = null;
    this.hoveredDumbbellPopover = null;
    this.hoveredForecastPopover = null;
    this.recomputeAll();
    this.syncUrl();
  }

  removeMatrixRow(key: MatrixRowKey): void {
    if (this.state.rows.length <= 1 || !this.state.rows.includes(key)) {
      return;
    }
    this.state.rows = this.state.rows.filter(r => r !== key);
    this.syncActiveForecastBenchmarkWithRows();
    this.hoveredDumbbellLaneKey = null;
    this.hoveredDumbbellPopover = null;
    this.hoveredForecastPopover = null;
    this.recomputeAll();
    this.syncUrl();
  }

  dropMatrixColumn(event: CdkDragDrop<string[]>): void {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    const updated = [...this.state.cols];
    moveItemInArray(updated, event.previousIndex, event.currentIndex);
    this.state.cols = updated;
    this.recomputeAll();
    this.syncUrl();
  }

  moveMatrixColumn(index: number, delta: -1 | 1): void {
    const target = index + delta;
    if (target < 0 || target >= this.state.cols.length) {
      return;
    }
    const updated = [...this.state.cols];
    moveItemInArray(updated, index, target);
    this.state.cols = updated;
    this.recomputeAll();
    this.syncUrl();
  }

  addMatrixColumn(modelId: string): void {
    const model = this.modelById.get(modelId);
    if (!model || this.state.cols.includes(modelId)) {
      return;
    }
    const wasEmpty = this.state.cols.length === 0;
    this.state.cols = [...this.state.cols, modelId];
    this.ensureVisibleRowsForModels([model], wasEmpty);
    this.addSearchQuery = '';
    this.addPopoverOpen = false;
    this.recomputeAll();
    this.syncUrl();
  }

  toggleAddPopover(event: MouseEvent): void {
    event.stopPropagation();
    this.addPopoverOpen = !this.addPopoverOpen;
    if (this.addPopoverOpen) {
      this.addSearchQuery = '';
    }
  }

  get filteredAddableModels(): BenchmarkModel[] {
    if (!this.dataset) {
      return [];
    }
    const active = new Set(this.state.cols);
    const q = this.addSearchQuery.trim().toLowerCase();
    return this.dataset.models.filter(m => {
      if (active.has(m.id) || !this.hasAnyScore(m)) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        m.name.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        m.paramsShort.toLowerCase().includes(q)
      );
    });
  }

  logoForModelId(id: string): string | undefined {
    if (id.startsWith('gemma')) {
      return '/images/ai-logos/gemma-color.svg';
    }
    if (id.startsWith('gemini')) {
      return '/images/ai-logos/gemini-color.svg';
    }
    if (id.startsWith('qwen')) {
      return '/images/ai-logos/qwen-color.svg';
    }
    if (id.startsWith('claude')) {
      return '/images/ai-logos/claude-color.svg';
    }
    if (id.startsWith('nemotron')) {
      return '/images/ai-logos/nvidia-color.svg';
    }
    if (id.startsWith('gpt') || id.startsWith('openai-')) {
      return '/images/ai-logos/openai.svg';
    }
    if (id.startsWith('grok')) {
      return '/images/ai-logos/grok.svg';
    }
    if (id.startsWith('deepseek')) {
      return '/images/ai-logos/deepseek-color.svg';
    }
    if (id.startsWith('kimi')) {
      return '/images/ai-logos/kimi-color.svg';
    }
    if (id.startsWith('minimax')) {
      return '/images/ai-logos/minimax-color.svg';
    }
    if (id.startsWith('glm')) {
      return '/images/ai-logos/zhipu-color.svg';
    }
    if (id.startsWith('ministral')) {
      return '/images/ai-logos/mistral-color.svg';
    }
    if (id.startsWith('llama') || id.startsWith('muse')) {
      return '/images/ai-logos/meta-color.svg';
    }
    if (id.startsWith('phi')) {
      return '/images/ai-logos/microsoft-color.svg';
    }
    if (id.startsWith('smollm')) {
      return '/images/ai-logos/huggingface-color.svg';
    }
    return undefined;
  }

  modelQuickScoreLabel(model: BenchmarkModel): string {
    if (model.scores.ifbench !== null) {
      return `${model.scores.ifbench.toFixed(1)}% IFB`;
    }
    if (model.scores.multichallenge !== null) {
      return `${model.scores.multichallenge.toFixed(1)}% MC`;
    }
    if (model.scores.ifeval !== null) {
      return `${model.scores.ifeval.toFixed(1)}% IFE`;
    }
    if (model.scores.ifbenchFast !== null) {
      return `${model.scores.ifbenchFast.toFixed(1)}% Fast`;
    }
    return '';
  }

  // ── Progress & Projections actions ──────────────────────────────────────────

  get selectedForecastBenchmarks(): Array<'ifbench' | 'ifbenchFast'> {
    return this.state.rows.filter(
      (r): r is 'ifbench' | 'ifbenchFast' => r === 'ifbench' || r === 'ifbenchFast'
    );
  }

  get activeForecastBenchmark(): 'ifbench' | 'ifbenchFast' | null {
    const forecastRows = this.selectedForecastBenchmarks;
    if (forecastRows.length === 0) {
      return null;
    }
    if (
      (this.state.projectionBenchmark === 'ifbench' ||
        this.state.projectionBenchmark === 'ifbenchFast') &&
      forecastRows.includes(this.state.projectionBenchmark)
    ) {
      return this.state.projectionBenchmark;
    }
    return forecastRows[0];
  }

  get activeForecastBenchmarkLabel(): string {
    const key = this.activeForecastBenchmark;
    if (!key) {
      return '';
    }
    return UNIFIED_BENCHMARKS.find(b => b.key === key)?.title ?? 'IFBench (Thinking)';
  }

  get activeForecastTarget(): ServerTargetOption | null {
    const bench = this.activeForecastBenchmark;
    return bench ? this.activeTargetForBenchmark(bench) : null;
  }

  get measuredProgressHeading(): string {
    if (this.selectedBenchmarks.length === 1) {
      return `Measured Progress Over Time (${this.selectedBenchmarks[0].title})`;
    }
    return 'Measured Progress Over Time';
  }

  activeTargetForBenchmark(bench: BenchmarkKey): ServerTargetOption | null {
    const targets = this.dataset?.serverTargets[bench] ?? [];
    const targetId = this.targetIdByBenchmark[bench];
    return targets.find(t => t.id === targetId) ?? targets[0] ?? null;
  }

  setForecastBenchmark(bench: 'ifbench' | 'ifbenchFast'): void {
    if (this.state.projectionBenchmark === bench) {
      return;
    }
    this.state.projectionBenchmark = bench;
    this.state.projectionTargetId = this.targetIdByBenchmark[bench] ?? '';
    this.hoveredForecastPopover = null;
    this.openTargetDropdownKey = null;
    this.recomputeProjections();
    this.syncUrl();
  }

  enableForecastBenchmark(bench: 'ifbench' | 'ifbenchFast'): void {
    if (!this.state.rows.includes(bench)) {
      const nextSet = new Set<MatrixRowKey>([...this.state.rows, bench]);
      this.state.rows = UNIFIED_BENCHMARKS.map(r => r.key).filter(k => nextSet.has(k));
    }
    this.state.projectionBenchmark = bench;
    this.state.projectionTargetId = this.targetIdByBenchmark[bench] ?? '';
    this.hoveredDumbbellLaneKey = null;
    this.hoveredDumbbellPopover = null;
    this.hoveredForecastPopover = null;
    this.recomputeAll();
    this.syncUrl();
  }

  setTargetForBenchmark(bench: BenchmarkKey, targetId: string): void {
    this.targetIdByBenchmark[bench] = targetId;
    if (bench === this.activeForecastBenchmark) {
      this.state.projectionTargetId = targetId;
      this.hoveredForecastPopover = null;
    }
    this.openTargetDropdownKey = null;
    this.recomputeProjections();
    this.syncUrl();
  }

  isTargetDropdownOpen(bench: BenchmarkKey, familyId: string): boolean {
    return this.openTargetDropdownKey === `${bench}::${familyId}`;
  }

  toggleTargetDropdown(
    bench: BenchmarkKey,
    group: TargetFamilyGroupViewModel,
    event: MouseEvent
  ): void {
    event.stopPropagation();
    this.addPopoverOpen = false;
    this.openFamilyDropdownId = null;
    if (group.options.length === 1) {
      this.setTargetForBenchmark(bench, group.options[0].id);
      return;
    }
    const key = `${bench}::${group.familyId}`;
    this.openTargetDropdownKey = this.openTargetDropdownKey === key ? null : key;
  }

  setPace(pace: ForecastPace): void {
    if (this.state.pace === pace) {
      return;
    }
    this.state.pace = pace;
    this.hoveredForecastPopover = null;
    this.recomputeProjections();
    this.syncUrl();
  }

  private syncActiveForecastBenchmarkWithRows(): void {
    const activeForecast = this.activeForecastBenchmark;
    if (activeForecast) {
      this.state.projectionBenchmark = activeForecast;
      this.state.projectionTargetId = this.targetIdByBenchmark[activeForecast] ?? '';
    }
  }

  private snapshotMetaFor(bench: 'ifeval' | 'multichallenge'): {
    benchmarkLabel: string;
    title: string;
    sourceBadge: string;
    noteLead: string;
    noteBody: string;
  } {
    if (bench === 'ifeval') {
      return {
        benchmarkLabel: 'IFEval',
        title: 'Verified IFEval Scores (25 Standard Formatting Rules)',
        sourceBadge: 'Official Model Cards',
        noteLead: 'Why no IFEval 2029 forecast curve?',
        noteBody:
          'IFEval is already saturated (Gemma 4 reaches 94.6%–98.9%), and vendor sub-metrics vary by lab (Google reports its 0-shot Gemma protocol across Gemma 2, 3, and 4 in arXiv:2503.19786 & arXiv:2607.02770). Use IFBench for unsaturated 2029 projections.',
      };
    }
    return {
      benchmarkLabel: 'MultiChallenge',
      title: 'Verified MultiChallenge Scores (Multi-Turn Chat)',
      sourceBadge: 'Scale SEAL + Public Split',
      noteLead: 'MultiChallenge methodology & harness note:',
      noteBody:
        'Cloud models, Gemma 4 E4B (43.2%), Gemma 4 E2B (36.0%), Gemma 3 4B (22.8%), and Nemotron Bolt E4B (56.0%) use Scale Labs SEAL. Gemma 1.0–3 1B, Gemma 3 12B, and Gemma 4 12B use the MultiChallenge public split rounded to whole integers (benchmark run by Etienne Noel).',
    };
  }

  dumbbellX(pct: number): number {
    const {trackLeft, trackRight} = this.multiDumbbellLayout;
    return trackLeft + (Math.max(0, Math.min(100, pct)) / 100) * (trackRight - trackLeft);
  }

  forecastYearX(year: number): number {
    return (
      this.forecastBox.left +
      ((year - FORECAST_MIN_YEAR) / (FORECAST_MAX_YEAR - FORECAST_MIN_YEAR)) *
        (this.forecastBox.right - this.forecastBox.left)
    );
  }

  forecastPctY(pct: number): number {
    return this.forecastBox.bottom - (pct / 100) * (this.forecastBox.bottom - this.forecastBox.top);
  }

  onForecastChartMouseMove(event: MouseEvent, card: ModelForecastCardViewModel): void {
    const bench = this.activeForecastBenchmark;
    const target = this.activeForecastTarget;
    const svg = event.currentTarget as SVGSVGElement | null;
    if (!bench || !target || !svg) {
      return;
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const svgX = ((event.clientX - rect.left) / rect.width) * this.forecastBox.width;
    const clampedX = Math.max(this.forecastBox.left, Math.min(this.forecastBox.right, svgX));
    const t =
      (clampedX - this.forecastBox.left) / (this.forecastBox.right - this.forecastBox.left);
    const year = FORECAST_MIN_YEAR + t * (FORECAST_MAX_YEAR - FORECAST_MIN_YEAR);
    this.hoveredForecastPopover = ForecastCalculator.evaluateHoverAtYear(
      card,
      year,
      this.state.pace,
      target,
      bench
    );
  }

  onForecastChartMouseLeave(cardId: string): void {
    if (this.hoveredForecastPopover?.cardId === cardId) {
      this.hoveredForecastPopover = null;
    }
  }

  onDumbbellMouseMove(
    event: MouseEvent,
    svgEl: Element,
    cardEl: Element
  ): void {
    const svgRect = svgEl.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    if (svgRect.width <= 0 || svgRect.height <= 0) {
      return;
    }
    const layout = this.multiDumbbellLayout;
    const svgX = ((event.clientX - svgRect.left) / svgRect.width) * layout.width;
    const svgY = ((event.clientY - svgRect.top) / svgRect.height) * layout.height;

    const hoveredLane = layout.lanes.find(l => svgY >= l.y0 && svgY <= l.y1) ?? null;
    this.hoveredDumbbellLaneKey = hoveredLane?.key ?? null;

    const pop = ForecastCalculator.evaluateMultiDumbbellHover(layout, svgX, svgY);
    if (!pop) {
      this.hoveredDumbbellPopover = null;
      return;
    }

    const leftPx =
      svgRect.left - cardRect.left + (pop.anchorX / layout.width) * svgRect.width;
    const topPx =
      svgRect.top - cardRect.top + (pop.y / layout.height) * svgRect.height;

    this.hoveredDumbbellPopover = {
      ...pop,
      leftPx,
      topPx,
    };
  }

  onDumbbellMouseLeave(): void {
    this.hoveredDumbbellLaneKey = null;
    this.hoveredDumbbellPopover = null;
  }

  // ── Recomputation helpers ───────────────────────────────────────────────────

  private recomputeAll(): void {
    this.globalFamilyDropdowns = this.buildGlobalModelDropdowns();
    this.recomputeMatrix();
    this.recomputeProjections();
  }

  private recomputeMatrix(): void {
    this.activeCitationPopover = null;
    this.matrixModels = this.state.cols
      .map(id => this.modelById.get(id))
      .filter((m): m is BenchmarkModel => Boolean(m));

    const activeRowSet = new Set<MatrixRowKey>(this.state.rows);
    const totalCount = this.matrixModels.length;
    const toggles: MatrixBenchmarkToggleViewModel[] = [];
    const visibleRows: MatrixRowViewModel[] = [];
    const citationMap = new Map<string, MatrixSourceCitation>();

    const getCitation = (bench: BenchmarkKey, model: BenchmarkModel): MatrixSourceCitation => {
      const spec = this.resolveCitationSpec(bench, model);
      let existing = citationMap.get(spec.id);
      if (!existing) {
        existing = {
          ...spec,
          index: citationMap.size + 1,
        };
        citationMap.set(spec.id, existing);
      }
      return existing;
    };

    for (const meta of UNIFIED_BENCHMARKS) {
      const rawValues = this.matrixModels.map(m => {
        const val = m.scores[meta.key];
        return {model: m, val};
      });

      const validVals = rawValues.filter(
        (r): r is {model: BenchmarkModel; val: number} => r.val !== null
      );
      const isActive = activeRowSet.has(meta.key);

      toggles.push({
        key: meta.key,
        label: meta.chipLabel,
        filledCount: validVals.length,
        totalCount,
        active: isActive,
      });

      if (!isActive) {
        continue;
      }

      const maxVal = validVals.length >= 1 ? Math.max(...validVals.map(r => r.val)) : null;

      visibleRows.push({
        meta,
        cells: rawValues.map(({model, val}) => {
          const isWinner = val !== null && maxVal !== null && val === maxVal;

          return {
            modelId: model.id,
            modelName: model.name,
            value: val,
            formatted: val !== null ? `${val.toFixed(1)}%` : '—',
            isWinner,
            citation: val !== null ? getCitation(meta.key, model) : null,
          };
        }),
      });
    }

    this.benchmarkToggles = toggles;
    this.matrixRows = visibleRows;
  }

  private resolveCitationSpec(
    bench: BenchmarkKey,
    model: BenchmarkModel
  ): {id: string; title: string; detail: string; url: string; urlLabel: string; isAuthorRun?: boolean} {
    const raw = (
      model.sources[bench] ??
      (bench === 'ifbenchFast' ? model.sources.ifbench : undefined) ??
      ''
    ).trim();

    if (raw === 'Local IFBench (300)') {
      return {
        id: 'etienne-ifbench',
        title: 'Benchmark run by Etienne Noel',
        detail:
          'Local 300-prompt IFBench (prompt-level loose) evaluation run by Etienne Noel to fill pre-Gemma 3 historical coverage.',
        url: 'https://etiennenoel.com',
        urlLabel: 'etiennenoel.com',
        isAuthorRun: true,
      };
    }
    if (raw === 'Public Split (rounded)') {
      return {
        id: 'etienne-multichallenge',
        title: 'Benchmark run by Etienne Noel',
        detail:
          'MultiChallenge public split (273 conversations), macro score rounded to whole integers, run by Etienne Noel.',
        url: 'https://etiennenoel.com',
        urlLabel: 'etiennenoel.com',
        isAuthorRun: true,
      };
    }
    if (raw === 'Scale Labs') {
      return {
        id: 'scale-multichallenge',
        title: 'Scale Labs SEAL — MultiChallenge',
        detail: 'Official public score from the Scale Labs SEAL Text MultiChallenge leaderboard.',
        url: 'https://scale.com/leaderboard/multichallenge',
        urlLabel: 'scale.com/leaderboard/multichallenge',
      };
    }
    if (raw.startsWith('arXiv:2607.02770')) {
      return {
        id: 'arxiv-gemma4',
        title: 'Gemma 4 Technical Report (arXiv:2607.02770)',
        detail: 'Official score published in the Gemma 4 Technical Report (Table 5).',
        url: 'https://arxiv.org/abs/2607.02770',
        urlLabel: 'arxiv.org/abs/2607.02770',
      };
    }
    if (raw.startsWith('arXiv:2503.19786')) {
      return {
        id: 'arxiv-gemma3',
        title: 'Gemma 3 Technical Report (arXiv:2503.19786)',
        detail: 'Official 0-shot IFEval score published in the Gemma 3 Technical Report.',
        url: 'https://arxiv.org/abs/2503.19786',
        urlLabel: 'arxiv.org/abs/2503.19786',
      };
    }
    if (raw === 'AA / HF' && bench === 'ifbench') {
      return {
        id: 'hf-qwen35-4b',
        title: 'Qwen3.5-4B Model Card (Hugging Face)',
        detail: 'Official IFBench score published on the Qwen3.5-4B Hugging Face model card.',
        url: 'https://huggingface.co/Qwen/Qwen3.5-4B',
        urlLabel: 'huggingface.co/Qwen/Qwen3.5-4B',
      };
    }
    if (raw.startsWith('AA') || bench === 'ifbench' || bench === 'ifbenchFast') {
      return {
        id: 'aa-ifbench',
        title: 'Artificial Analysis — IFBench',
        detail:
          bench === 'ifbenchFast'
            ? 'Independent Artificial Analysis IFBench evaluation (non-reasoning / fast mode, 58 out-of-domain constraints).'
            : 'Independent Artificial Analysis IFBench evaluation (58 unseen out-of-domain verifiable constraints).',
        url: 'https://artificialanalysis.ai/evaluations/ifbench',
        urlLabel: 'artificialanalysis.ai/evaluations/ifbench',
      };
    }
    if (raw === 'HF OLLv2') {
      return {
        id: 'hf-ollv2',
        title: 'Hugging Face Open LLM Leaderboard v2',
        detail: 'Verified IFEval score from the Hugging Face Open LLM Leaderboard v2.',
        url: 'https://huggingface.co/spaces/open-llm-leaderboard/open_llm_leaderboard',
        urlLabel: 'huggingface.co/spaces/open-llm-leaderboard',
      };
    }
    if (raw === 'Google') {
      if (model.id.startsWith('gemma-3')) {
        return {
          id: 'google-gemma3-card',
          title: 'Google — Gemma 3 Model Card',
          detail: 'Official IFEval score published on the Google Gemma 3 model card.',
          url: 'https://ai.google.dev/gemma/docs/core/model_card_3',
          urlLabel: 'ai.google.dev/gemma/docs/core/model_card_3',
        };
      }
      return {
        id: 'google-gemini25',
        title: 'Google DeepMind — Gemini 2.5 Pro',
        detail: 'Official IFEval score published by Google DeepMind for Gemini 2.5 Pro.',
        url: 'https://deepmind.google/models/gemini/pro/',
        urlLabel: 'deepmind.google/models/gemini/pro',
      };
    }
    if (raw === 'Qwen' || raw === 'Qwen3.5 card') {
      return {
        id: 'qwen-cards',
        title: 'Alibaba Qwen Official Model Cards',
        detail: 'Vendor-reported IFEval score from the official Alibaba Qwen model cards.',
        url: 'https://huggingface.co/Qwen',
        urlLabel: 'huggingface.co/Qwen',
      };
    }
    if (raw === 'Anthropic') {
      return {
        id: 'anthropic-claude37',
        title: 'Anthropic — Claude 3.7 Sonnet System Card',
        detail: 'Vendor-reported IFEval score from the Claude 3.7 Sonnet System Card.',
        url: 'https://www.anthropic.com/claude-3-7-sonnet-system-card',
        urlLabel: 'anthropic.com/claude-3-7-sonnet-system-card',
      };
    }
    if (raw.startsWith('Meta')) {
      return {
        id: 'meta-llama3',
        title: 'Meta — Llama 3 Model Cards',
        detail: 'Official prompt-strict IFEval score published by Meta.',
        url: 'https://huggingface.co/meta-llama',
        urlLabel: 'huggingface.co/meta-llama',
      };
    }
    if (raw.startsWith('Microsoft')) {
      return {
        id: 'microsoft-phi4',
        title: 'Microsoft — Phi-4 Technical Report',
        detail: 'Official strict IFEval score from the Microsoft Phi-4 Technical Report (arXiv:2412.08905).',
        url: 'https://arxiv.org/abs/2412.08905',
        urlLabel: 'arxiv.org/abs/2412.08905',
      };
    }
    if (raw.startsWith('Mistral')) {
      return {
        id: 'mistral-ministral3',
        title: 'Mistral AI — Ministral 3 Model Cards',
        detail: 'Official strict IFEval score published by Mistral AI.',
        url: 'https://huggingface.co/mistralai',
        urlLabel: 'huggingface.co/mistralai',
      };
    }
    if (raw === 'Hugging Face') {
      return {
        id: 'hf-smollm3',
        title: 'Hugging Face — SmolLM3-3B Model Card',
        detail: 'Official IFEval score published on the Hugging Face SmolLM3-3B model card.',
        url: 'https://huggingface.co/HuggingFaceTB/SmolLM3-3B',
        urlLabel: 'huggingface.co/HuggingFaceTB/SmolLM3-3B',
      };
    }
    return {
      id: `source-${bench}-${raw || 'default'}`,
      title: raw || 'Official Benchmark Source',
      detail: 'Verified score from the official benchmark leaderboard.',
      url: 'https://artificialanalysis.ai/evaluations/ifbench',
      urlLabel: 'artificialanalysis.ai/evaluations/ifbench',
    };
  }

  private computeCoveredAncestors(
    selectedModels: ReadonlyArray<BenchmarkModel>,
    bench: BenchmarkKey
  ): Map<string, string> {
    const activeLineageMap = this.lineageMaps[bench];
    const matchedLineages = selectedModels
      .map(m => activeLineageMap.get(m.id))
      .filter((l): l is LineageDefinition => Boolean(l && l.points.length >= 2));

    const ancestorsByTitle = new Map<string, string[]>();
    for (const lin of activeLineageMap.values()) {
      ancestorsByTitle.set(
        lin.title,
        lin.points.slice(0, -1).map(pt => pt.label)
      );
    }

    const coveredByHead = new Map<string, string>();
    const queue: Array<{label: string; head: string}> = [];
    for (const lin of matchedLineages) {
      for (const pt of lin.points.slice(0, -1)) {
        if (!coveredByHead.has(pt.label)) {
          coveredByHead.set(pt.label, lin.title);
          queue.push({label: pt.label, head: lin.title});
        }
      }
    }
    while (queue.length > 0) {
      const {label, head} = queue.shift()!;
      for (const parent of ancestorsByTitle.get(label) ?? []) {
        if (!coveredByHead.has(parent)) {
          coveredByHead.set(parent, head);
          queue.push({label: parent, head});
        }
      }
    }

    // Resolve intermediate heads (e.g. Gemma 2 9B -> Gemma 3 12B -> Gemma 4 12B) to the visible top head
    for (const [label, initialHead] of coveredByHead.entries()) {
      let resolved = initialHead;
      const seen = new Set<string>([label]);
      while (coveredByHead.has(resolved) && !seen.has(resolved)) {
        seen.add(resolved);
        resolved = coveredByHead.get(resolved)!;
      }
      coveredByHead.set(label, resolved);
    }
    return coveredByHead;
  }

  private recomputeProjections(): void {
    if (!this.dataset) {
      this.selectedBenchmarks = [];
      this.multiDumbbellLayout = ForecastCalculator.buildMultiDumbbellLayout([], false);
      this.forecastCardSlots = [];
      this.forecastMissingModels = [];
      this.forecastTargetFamilyGroups = [];
      this.snapshotSections = [];
      return;
    }

    this.syncActiveForecastBenchmarkWithRows();

    const activeRowSet = new Set<MatrixRowKey>(this.state.rows);
    this.selectedBenchmarks = UNIFIED_BENCHMARKS.filter(b => activeRowSet.has(b.key));

    const selectedModels = this.state.cols
      .map(id => this.modelById.get(id))
      .filter((m): m is BenchmarkModel => Boolean(m));

    // Per-benchmark ancestor closure so earlier generations already represented inside a
    // selected descendant's trajectory on benchmark X are folded on X, while remaining
    // visible on any other selected benchmark Y where they are the latest head.
    const coveredByBench = new Map<BenchmarkKey, Map<string, string>>();
    for (const bMeta of this.selectedBenchmarks) {
      coveredByBench.set(bMeta.key, this.computeCoveredAncestors(selectedModels, bMeta.key));
    }

    // Section 1: Unified Multi-Benchmark Measured Progress Over Time — every visible model shows
    // all selected benchmarks in exact Matrix column order, with slim muted rows for missing benchmarks.
    const groupInputs: Array<{
      modelId: string;
      title: string;
      meta: string;
      lanes: Array<
        | {kind: 'lineage'; benchmark: BenchmarkKey; benchmarkLabel: string; lineage: LineageDefinition}
        | {
            kind: 'single';
            benchmark: BenchmarkKey;
            benchmarkLabel: string;
            date: string;
            year: number;
            score: number;
          }
        | {
            kind: 'no-data';
            benchmark?: BenchmarkKey;
            benchmarkLabel?: string;
            pillText?: string;
            sub?: string;
          }
      >;
    }> = [];

    for (const model of selectedModels) {
      const lanes: (typeof groupInputs)[number]['lanes'] = [];
      let hasActiveDataLane = false;
      let foldedAnywhere = false;

      for (const bMeta of this.selectedBenchmarks) {
        const coveredHead = coveredByBench.get(bMeta.key)!.get(model.name);
        if (coveredHead) {
          foldedAnywhere = true;
          lanes.push({
            kind: 'no-data',
            benchmark: bMeta.key,
            benchmarkLabel: bMeta.title,
            pillText: `Plotted in ${coveredHead}`,
            sub: `${model.paramsShort} · ${model.releasedLabel}`,
          });
          continue;
        }
        const lin = this.lineageMaps[bMeta.key].get(model.id);
        if (lin && lin.points.length >= 2) {
          hasActiveDataLane = true;
          lanes.push({
            kind: 'lineage',
            benchmark: bMeta.key,
            benchmarkLabel: bMeta.title,
            lineage: lin,
          });
          continue;
        }
        const score = model.scores[bMeta.key];
        if (score !== null) {
          hasActiveDataLane = true;
          lanes.push({
            kind: 'single',
            benchmark: bMeta.key,
            benchmarkLabel: bMeta.title,
            date: model.releasedLabel,
            year: model.releasedYear,
            score,
          });
          continue;
        }
        lanes.push({
          kind: 'no-data',
          benchmark: bMeta.key,
          benchmarkLabel: bMeta.title,
          pillText:
            this.selectedBenchmarks.length > 1
              ? `No ${bMeta.title} data`
              : 'No data for this benchmark',
          sub: `${model.paramsShort} · ${model.releasedLabel}`,
        });
      }

      // Skip models whose only presence is being folded into a selected descendant's lineage
      if (!hasActiveDataLane && foldedAnywhere) {
        continue;
      }

      groupInputs.push({
        modelId: model.id,
        title: model.name,
        meta: `${model.paramsShort} · ${model.releasedLabel}`,
        lanes,
      });
    }

    this.multiDumbbellLayout = ForecastCalculator.buildMultiDumbbellLayout(
      groupInputs,
      this.selectedBenchmarks.length > 1
    );

    // Section 2: 2029 Forecast by Model (automatically driven by IFBench Thinking / Fast in top bar,
    // following Matrix column order and collapsing models without IFBench data into a compact footnote).
    const forecastBench = this.activeForecastBenchmark;
    const forecastTarget = this.activeForecastTarget;
    if (forecastBench && forecastTarget) {
      this.forecastTargetFamilyGroups = this.buildTargetFamilyGroups(
        this.dataset.serverTargets[forecastBench] ?? [],
        forecastTarget
      );
      const coveredForecast =
        coveredByBench.get(forecastBench) ??
        this.computeCoveredAncestors(selectedModels, forecastBench);
      const scoredSlots: ForecastCardSlot[] = [];
      const missingNames: string[] = [];

      for (const model of selectedModels) {
        if (coveredForecast.has(model.name)) {
          continue;
        }
        const lineage = this.resolveForecastLineageForModel(model.id, forecastBench);
        if (lineage) {
          scoredSlots.push({
            id: model.id,
            title: model.name,
            card: ForecastCalculator.buildForecastCard(
              lineage,
              forecastTarget,
              this.state.pace,
              forecastBench
            ),
          });
        } else {
          missingNames.push(model.name);
        }
      }

      this.forecastCardSlots = scoredSlots;
      this.forecastMissingModels = missingNames;
    } else {
      this.forecastTargetFamilyGroups = [];
      this.forecastCardSlots = [];
      this.forecastMissingModels = [];
    }

    // Section 3 (Below Forecast): Verified Scores bar list(s) for MultiChallenge / IFEval when selected above
    const nextSnapshots: SnapshotSectionViewModel[] = [];
    for (const bMeta of this.selectedBenchmarks) {
      if (bMeta.key !== 'multichallenge' && bMeta.key !== 'ifeval') {
        continue;
      }
      const snapTarget = this.activeTargetForBenchmark(bMeta.key);
      const snapTargets = this.dataset.serverTargets[bMeta.key] ?? [];
      const meta = this.snapshotMetaFor(bMeta.key);
      nextSnapshots.push({
        benchmark: bMeta.key,
        ...meta,
        activeTarget: snapTarget,
        targetFamilyGroups: this.buildTargetFamilyGroups(snapTargets, snapTarget),
        rows: this.buildSnapshotRows(
          selectedModels,
          m => m.scores[bMeta.key],
          snapTarget?.score ?? null,
          snapTarget?.id ?? null
        ),
      });
    }
    this.snapshotSections = nextSnapshots;
  }

  private buildSnapshotRows(
    models: ReadonlyArray<BenchmarkModel>,
    scoreOf: (m: BenchmarkModel) => number | null,
    targetScore: number | null,
    targetId: string | null
  ): SnapshotBarRow[] {
    const scored: SnapshotBarRow[] = [];
    const unscored: SnapshotBarRow[] = [];

    for (const model of models) {
      const score = scoreOf(model);
      if (score === null) {
        unscored.push({
          model,
          score: null,
          delta: null,
          deltaFormatted: '',
          isTarget: false,
        });
      } else {
        const delta = targetScore !== null ? score - targetScore : null;
        const deltaFormatted =
          targetId !== null && model.id === targetId
            ? 'TARGET'
            : delta === null
              ? ''
              : delta >= 0
                ? `+${delta.toFixed(1)}`
                : `−${Math.abs(delta).toFixed(1)}`;
        scored.push({
          model,
          score,
          delta,
          deltaFormatted,
          isTarget: targetId !== null && model.id === targetId,
        });
      }
    }

    scored.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    return [...scored, ...unscored];
  }

  private resolveForecastLineageForModel(
    modelId: string,
    bench: 'ifbench' | 'ifbenchFast'
  ): LineageDefinition | null {
    const explicit = this.lineageMaps[bench].get(modelId);
    if (explicit) {
      return explicit;
    }
    const model = this.modelById.get(modelId);
    const score = model?.scores[bench] ?? null;
    if (!model || score === null) {
      return null;
    }
    return {
      id: model.id,
      title: model.name,
      subtitle: '',
      shortMeta: `${model.paramsShort} · ${model.releasedLabel}`,
      dumbbellSub: '',
      points: [
        {
          year: Math.max(FORECAST_MIN_YEAR, Math.min(2028.5, model.releasedYear)),
          score,
          label: model.name,
          date: model.releasedLabel,
        },
      ],
    };
  }

  private buildGlobalModelDropdowns(): ProjectionFamilyDropdownViewModel[] {
    if (!this.dataset) {
      return [];
    }
    const activeSet = new Set(this.state.cols);
    const scoredModels = this.dataset.models.filter(m => this.hasAnyScore(m));

    const familySpecs: ReadonlyArray<{
      familyId: string;
      label: string;
      logoUrl?: string;
      sections: ReadonlyArray<{
        sectionId: string;
        label: string;
        match: (m: BenchmarkModel) => boolean;
      }>;
    }> = [
      {
        familyId: 'gemma',
        label: 'Gemma',
        logoUrl: '/images/ai-logos/gemma-color.svg',
        sections: [
          {sectionId: 'gemma-4', label: 'Gemma 4', match: m => m.id.startsWith('gemma-4')},
          {sectionId: 'gemma-3', label: 'Gemma 3', match: m => m.id.startsWith('gemma-3')},
          {sectionId: 'gemma-2', label: 'Gemma 2', match: m => m.id.startsWith('gemma-2')},
          {sectionId: 'gemma-1.1', label: 'Gemma 1.1', match: m => m.id.startsWith('gemma-1.1')},
          {sectionId: 'gemma-1', label: 'Gemma 1', match: m => m.id.startsWith('gemma-1-')},
        ],
      },
      {
        familyId: 'gemini',
        label: 'Gemini',
        logoUrl: '/images/ai-logos/gemini-color.svg',
        sections: [
          {sectionId: 'gemini-4', label: 'Gemini 4', match: m => m.id.startsWith('gemini-4')},
          {sectionId: 'gemini-3.5', label: 'Gemini 3.5', match: m => m.id.startsWith('gemini-3.5')},
          {sectionId: 'gemini-3', label: 'Gemini 3', match: m => m.id.startsWith('gemini-3-') || m.id.startsWith('gemini-3.1')},
          {sectionId: 'gemini-2.5', label: 'Gemini 2.5', match: m => m.id.startsWith('gemini-2.5')},
        ],
      },
      {
        familyId: 'openai',
        label: 'OpenAI',
        logoUrl: '/images/ai-logos/openai.svg',
        sections: [
          {sectionId: 'gpt-6', label: 'GPT-6', match: m => m.id.startsWith('gpt-6')},
          {sectionId: 'gpt-5', label: 'GPT-5', match: m => m.id.startsWith('gpt-5')},
          {sectionId: 'o-series', label: 'o-Series', match: m => m.id.startsWith('openai-o')},
          {sectionId: 'gpt-oss', label: 'Open Weights', match: m => m.id.startsWith('gpt-oss')},
        ],
      },
      {
        familyId: 'qwen',
        label: 'Qwen',
        logoUrl: '/images/ai-logos/qwen-color.svg',
        sections: [
          {sectionId: 'qwen-3.8', label: 'Qwen 3.8', match: m => m.id.startsWith('qwen3.8')},
          {sectionId: 'qwen-3.7', label: 'Qwen 3.7', match: m => m.id.startsWith('qwen3.7')},
          {sectionId: 'qwen-3.5', label: 'Qwen 3.5', match: m => m.id.startsWith('qwen3.5')},
          {sectionId: 'qwen-3', label: 'Qwen 3', match: m => m.id.startsWith('qwen3-')},
        ],
      },
      {
        familyId: 'claude',
        label: 'Claude',
        logoUrl: '/images/ai-logos/claude-color.svg',
        sections: [
          {sectionId: 'claude-5', label: 'Claude 5', match: m => m.family === 'claude' && m.id.includes('-5.')},
          {sectionId: 'claude-4', label: 'Claude 4', match: m => m.family === 'claude' && m.id.includes('-4.')},
          {sectionId: 'claude-3.7', label: 'Claude 3.7', match: m => m.id.startsWith('claude-3.7')},
        ],
      },
      {
        familyId: 'other',
        label: 'Other',
        sections: [
          {sectionId: 'grok', label: 'xAI Grok', match: m => m.id.startsWith('grok-4')},
          {sectionId: 'deepseek', label: 'DeepSeek', match: m => m.id.startsWith('deepseek-v4')},
          {sectionId: 'nvidia', label: 'NVIDIA Nemotron', match: m => m.id.startsWith('nemotron-')},
          {sectionId: 'meta', label: 'Meta', match: m => m.id.startsWith('llama-') || m.id.startsWith('muse-')},
          {sectionId: 'minimax', label: 'MiniMax', match: m => m.id.startsWith('minimax-')},
          {sectionId: 'zhipu', label: 'Z.ai GLM', match: m => m.id.startsWith('glm-')},
          {sectionId: 'kimi', label: 'Moonshot Kimi', match: m => m.id.startsWith('kimi-')},
          {sectionId: 'amazon', label: 'Amazon Nova', match: m => m.id.startsWith('nova-')},
          {sectionId: 'mistral', label: 'Mistral', match: m => m.id.startsWith('ministral-')},
          {sectionId: 'microsoft', label: 'Microsoft Phi', match: m => m.id.startsWith('phi-')},
          {sectionId: 'huggingface', label: 'HuggingFace', match: m => m.id.startsWith('smollm')},
        ],
      },
    ];

    return familySpecs
      .map(fam => {
        const sections: ProjectionDropdownSection[] = fam.sections
          .map(sec => {
            const options: ProjectionDropdownOption[] = scoredModels
              .filter(sec.match)
              .map(m => ({
                id: m.id,
                title: m.name,
                meta: `${m.paramsShort} · ${m.releasedLabel}`,
                score:
                  m.scores.ifbench ??
                  m.scores.multichallenge ??
                  m.scores.ifeval ??
                  m.scores.ifbenchFast,
                scoreLabel: this.modelQuickScoreLabel(m),
                logoUrl: this.logoForModelId(m.id),
                active: activeSet.has(m.id),
                disabled: false,
              }));

            return {
              sectionId: sec.sectionId,
              label: sec.label,
              selectedCount: options.filter(o => o.active).length,
              selectableCount: options.length,
              options,
            };
          })
          .filter(s => s.options.length > 0);

        const allOpts = sections.flatMap(s => s.options);
        return {
          familyId: fam.familyId,
          label: fam.label,
          logoUrl: fam.logoUrl,
          selectedCount: allOpts.filter(o => o.active).length,
          selectableCount: allOpts.length,
          totalCount: allOpts.length,
          sections,
        };
      })
      .filter(f => f.totalCount > 0);
  }

  private buildTargetFamilyGroups(
    targets: ReadonlyArray<ServerTargetOption>,
    activeTarget: ServerTargetOption | null
  ): TargetFamilyGroupViewModel[] {
    if (!targets.length) {
      return [];
    }

    const specs: ReadonlyArray<{
      familyId: string;
      label: string;
      logoUrl?: string;
      match: (t: ServerTargetOption) => boolean;
    }> = [
      {
        familyId: 'gemini',
        label: 'Gemini',
        logoUrl: '/images/ai-logos/gemini-color.svg',
        match: t => t.id.startsWith('gemini-'),
      },
      {
        familyId: 'openai',
        label: 'OpenAI',
        logoUrl: '/images/ai-logos/openai.svg',
        match: t => t.id.startsWith('gpt-') || t.id.startsWith('openai-'),
      },
      {
        familyId: 'claude',
        label: 'Claude',
        logoUrl: '/images/ai-logos/claude-color.svg',
        match: t => t.id.startsWith('claude-'),
      },
      {
        familyId: 'qwen',
        label: 'Qwen',
        logoUrl: '/images/ai-logos/qwen-color.svg',
        match: t => t.id.startsWith('qwen'),
      },
      {
        familyId: 'grok',
        label: 'Grok',
        logoUrl: '/images/ai-logos/grok.svg',
        match: t => t.id.startsWith('grok-'),
      },
      {
        familyId: 'deepseek',
        label: 'DeepSeek',
        logoUrl: '/images/ai-logos/deepseek-color.svg',
        match: t => t.id.startsWith('deepseek-'),
      },
    ];

    const claimed = new Set<string>();
    const enrich = (t: ServerTargetOption): TargetFamilyOptionViewModel => ({
      ...t,
      logoUrl: this.logoForModelId(t.id),
      releasedLabel: this.modelById.get(t.id)?.releasedLabel,
    });

    const groups: TargetFamilyGroupViewModel[] = [];
    for (const spec of specs) {
      const matched = targets.filter(spec.match);
      if (!matched.length) {
        continue;
      }
      matched.forEach(t => claimed.add(t.id));
      const options = matched.map(enrich);
      groups.push({
        familyId: spec.familyId,
        label: spec.label,
        logoUrl: spec.logoUrl,
        activeTarget: activeTarget ? options.find(o => o.id === activeTarget.id) ?? null : null,
        options,
      });
    }

    const otherTargets = targets.filter(t => !claimed.has(t.id)).map(enrich);
    if (otherTargets.length > 0) {
      groups.push({
        familyId: 'other',
        label: 'Other',
        activeTarget: activeTarget
          ? otherTargets.find(o => o.id === activeTarget.id) ?? null
          : null,
        options: otherTargets,
      });
    }

    return groups;
  }
}

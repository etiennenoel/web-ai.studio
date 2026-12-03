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
  DumbbellRowViewModel,
  ForecastHoverPopover,
  ForecastPace,
  InstructionFollowingDataset,
  InstructionFollowingViewState,
  LineageDefinition,
  MatrixBenchmarkToggleViewModel,
  MatrixRowKey,
  MatrixRowMeta,
  MatrixRowViewModel,
  ModelForecastCardViewModel,
  ProjectionBenchmarkKey,
  ProjectionDropdownOption,
  ProjectionDropdownSection,
  ProjectionFamilyDropdownViewModel,
  ServerTargetOption,
  TargetFamilyGroupViewModel,
  TargetFamilyOptionViewModel,
} from './interfaces/instruction-following.interface';
import {InstructionFollowingDatasetService} from './services/instruction-following-dataset.service';
import {
  DUMBBELL_CHART_BOX,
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
    source: 'Scale Labs SEAL + Public Split (Gemma 1–4 E2B, rounded)',
  },
];

interface SnapshotBarRow {
  model: BenchmarkModel;
  score: number | null;
  delta: number | null;
  deltaFormatted: string;
  isTarget: boolean;
}

interface ForecastCardSlot {
  id: string;
  title: string;
  card: ModelForecastCardViewModel | null;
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
  openTargetDropdownId: string | null = null;
  addSearchQuery = '';
  copiedLink = false;
  hoveredDumbbellId: string | null = null;
  hoveredDumbbellPopover: DumbbellHoverPopover | null = null;
  hoveredForecastPopover: ForecastHoverPopover | null = null;

  readonly benchmarks = UNIFIED_BENCHMARKS;
  readonly forecastBox = FORECAST_CHART_BOX;
  readonly dumbbellBox = DUMBBELL_CHART_BOX;
  readonly pctTicks = [0, 25, 50, 75, 100];
  readonly yearTicks = [2024, 2025, 2026, 2027, 2028, 2029];

  // Derived view models (all driven by the single shared state.cols selection)
  globalFamilyDropdowns: ProjectionFamilyDropdownViewModel[] = [];
  targetFamilyGroups: TargetFamilyGroupViewModel[] = [];
  matrixModels: BenchmarkModel[] = [];
  matrixRows: MatrixRowViewModel[] = [];
  benchmarkToggles: MatrixBenchmarkToggleViewModel[] = [];
  dumbbellRows: DumbbellRowViewModel[] = [];
  forecastCardSlots: ForecastCardSlot[] = [];
  snapshotRows: SnapshotBarRow[] = [];

  private modelById = new Map<string, BenchmarkModel>();
  private lineageMaps: Record<BenchmarkKey, Map<string, LineageDefinition>> = {
    ifbench: new Map(),
    ifbenchFast: new Map(),
    ifeval: new Map(),
    multichallenge: new Map(),
  };
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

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
          this.recomputeAll();
        },
        error: () => {
          this.loadError = true;
        },
      })
    );
  }

  override ngOnDestroy(): void {
    super.ngOnDestroy();
    if (this.copyTimer) {
      clearTimeout(this.copyTimer);
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.closeAllPopovers();
  }

  closeAllPopovers(): void {
    this.addPopoverOpen = false;
    this.openFamilyDropdownId = null;
    this.openTargetDropdownId = null;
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
    this.recomputeMatrix();
    this.syncUrl();
  }

  removeMatrixRow(key: MatrixRowKey): void {
    if (this.state.rows.length <= 1 || !this.state.rows.includes(key)) {
      return;
    }
    this.state.rows = this.state.rows.filter(r => r !== key);
    this.recomputeMatrix();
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

  get activeProjectionMeta(): MatrixRowMeta {
    return (
      UNIFIED_BENCHMARKS.find(b => b.key === this.state.projectionBenchmark) ??
      UNIFIED_BENCHMARKS[0]
    );
  }

  get isForecastBenchmark(): boolean {
    return (
      this.state.projectionBenchmark === 'ifbench' ||
      this.state.projectionBenchmark === 'ifbenchFast'
    );
  }

  get availableProjectionTargets(): ServerTargetOption[] {
    return this.dataset?.serverTargets[this.state.projectionBenchmark] ?? [];
  }

  get activeProjectionTarget(): ServerTargetOption | null {
    const targets = this.availableProjectionTargets;
    return targets.find(t => t.id === this.state.projectionTargetId) ?? targets[0] ?? null;
  }

  setProjectionBenchmark(bench: ProjectionBenchmarkKey): void {
    if (this.state.projectionBenchmark === bench) {
      return;
    }
    this.state.projectionBenchmark = bench;
    this.hoveredDumbbellId = null;
    this.hoveredDumbbellPopover = null;
    this.hoveredForecastPopover = null;
    const targets = this.availableProjectionTargets;
    const preferred =
      bench === 'ifbench'
        ? targets.find(t => t.id === 'qwen3.8-max') ?? targets[0]
        : bench === 'ifbenchFast'
          ? targets.find(t => t.id === 'claude-opus-4.6') ?? targets[0]
          : bench === 'ifeval'
            ? targets.find(t => t.id === 'claude-3.7-sonnet') ?? targets[0]
            : bench === 'multichallenge'
              ? targets.find(t => t.id === 'gemini-4-carbon') ?? targets[0]
              : targets[0];
    this.state.projectionTargetId = preferred?.id ?? '';
    this.recomputeProjections();
    this.syncUrl();
  }

  setProjectionTarget(targetId: string): void {
    this.state.projectionTargetId = targetId;
    this.hoveredForecastPopover = null;
    this.openTargetDropdownId = null;
    this.recomputeProjections();
    this.syncUrl();
  }

  toggleTargetDropdown(group: TargetFamilyGroupViewModel, event: MouseEvent): void {
    event.stopPropagation();
    this.addPopoverOpen = false;
    this.openFamilyDropdownId = null;
    if (group.options.length === 1) {
      this.setProjectionTarget(group.options[0].id);
      return;
    }
    this.openTargetDropdownId =
      this.openTargetDropdownId === group.familyId ? null : group.familyId;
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

  get projectionBenchmarkLabel(): string {
    return this.activeProjectionMeta.title;
  }

  get snapshotSectionTitle(): string {
    switch (this.state.projectionBenchmark) {
      case 'ifeval':
        return 'Verified IFEval Scores (25 Standard Formatting Rules)';
      case 'multichallenge':
        return 'Verified MultiChallenge Scores (Multi-Turn Chat)';
      default:
        return '';
    }
  }

  get snapshotSourceBadge(): string {
    switch (this.state.projectionBenchmark) {
      case 'ifeval':
        return 'Official Model Cards';
      case 'multichallenge':
        return 'Scale SEAL + Public Split';
      default:
        return '';
    }
  }

  get snapshotNoteLead(): string {
    switch (this.state.projectionBenchmark) {
      case 'ifeval':
        return 'Why no IFEval 2029 forecast curve?';
      case 'multichallenge':
        return 'MultiChallenge methodology & harness note:';
      default:
        return '';
    }
  }

  get snapshotNoteBody(): string {
    switch (this.state.projectionBenchmark) {
      case 'ifeval':
        return 'IFEval is already saturated (Gemma 4 reaches 94.6%–98.9%), and vendor sub-metrics vary by lab (Google reports its 0-shot Gemma protocol across Gemma 2, 3, and 4 in arXiv:2503.19786 & arXiv:2607.02770). Use IFBench for unsaturated 2029 projections.';
      case 'multichallenge':
        return 'Cloud models, Gemma 4 E4B (43.2%), and Nemotron Bolt E4B (56.0%) use Scale Labs SEAL. Earlier Gemma 1.0–4 E2B models use the MultiChallenge public split rounded to whole integers (calibration anchor Gemma 4 E4B sits ~3–4 pts lower on the public split than SEAL).';
      default:
        return '';
    }
  }

  get dumbbellHeight(): number {
    return (
      this.dumbbellBox.top +
      Math.max(1, this.dumbbellRows.length) * this.dumbbellBox.rowHeight +
      this.dumbbellBox.bottomPad
    );
  }

  dumbbellX(pct: number): number {
    return (
      this.dumbbellBox.left +
      (Math.max(0, Math.min(100, pct)) / 100) * (this.dumbbellBox.right - this.dumbbellBox.left)
    );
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
    const target = this.activeProjectionTarget;
    const svg = event.currentTarget as SVGSVGElement | null;
    if (!target || !svg) {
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
    const bench = this.state.projectionBenchmark === 'ifbenchFast' ? 'ifbenchFast' : 'ifbench';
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
    const svgX = ((event.clientX - svgRect.left) / svgRect.width) * this.dumbbellBox.width;
    const svgY = ((event.clientY - svgRect.top) / svgRect.height) * this.dumbbellHeight;

    const rowIndex = Math.floor((svgY - this.dumbbellBox.top) / this.dumbbellBox.rowHeight);
    this.hoveredDumbbellId =
      rowIndex >= 0 && rowIndex < this.dumbbellRows.length
        ? this.dumbbellRows[rowIndex].id
        : null;

    const pop = ForecastCalculator.evaluateDumbbellHover(this.dumbbellRows, svgX, svgY);
    if (!pop) {
      this.hoveredDumbbellPopover = null;
      return;
    }

    const leftPx =
      svgRect.left - cardRect.left + (pop.anchorX / this.dumbbellBox.width) * svgRect.width;
    const topPx =
      svgRect.top - cardRect.top + (pop.y / this.dumbbellHeight) * svgRect.height;

    this.hoveredDumbbellPopover = {
      ...pop,
      leftPx,
      topPx,
    };
  }

  onDumbbellMouseLeave(): void {
    this.hoveredDumbbellId = null;
    this.hoveredDumbbellPopover = null;
  }

  // ── Recomputation helpers ───────────────────────────────────────────────────

  private recomputeAll(): void {
    this.globalFamilyDropdowns = this.buildGlobalModelDropdowns();
    this.recomputeMatrix();
    this.recomputeProjections();
  }

  private recomputeMatrix(): void {
    this.matrixModels = this.state.cols
      .map(id => this.modelById.get(id))
      .filter((m): m is BenchmarkModel => Boolean(m));

    const activeRowSet = new Set<MatrixRowKey>(this.state.rows);
    const totalCount = this.matrixModels.length;
    const toggles: MatrixBenchmarkToggleViewModel[] = [];
    const visibleRows: MatrixRowViewModel[] = [];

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
            value: val,
            formatted: val !== null ? `${val.toFixed(1)}%` : '—',
            isWinner,
          };
        }),
      });
    }

    this.benchmarkToggles = toggles;
    this.matrixRows = visibleRows;
  }

  private recomputeProjections(): void {
    if (!this.dataset) {
      this.dumbbellRows = [];
      this.forecastCardSlots = [];
      this.snapshotRows = [];
      return;
    }

    const bench = this.state.projectionBenchmark;
    const target = this.activeProjectionTarget;
    this.targetFamilyGroups = this.buildTargetFamilyGroups(
      this.availableProjectionTargets,
      target
    );
    const selectedModels = this.state.cols
      .map(id => this.modelById.get(id))
      .filter((m): m is BenchmarkModel => Boolean(m));

    // Section 1: Measured Progress Over Time (unified across ALL 5 benchmarks, with explicit no-data rows)
    const activeLineageMap = this.lineageMaps[bench];
    const matchedLineages = selectedModels
      .map(m => activeLineageMap.get(m.id))
      .filter((l): l is LineageDefinition => Boolean(l && l.points.length >= 2));

    // Transitive ancestor closure across the active benchmark's lineages so any earlier generation
    // already represented inside a selected descendant's curve is folded into that lineage.
    const ancestorsByTitle = new Map<string, string[]>();
    for (const lin of activeLineageMap.values()) {
      ancestorsByTitle.set(
        lin.title,
        lin.points.slice(0, -1).map(pt => pt.label)
      );
    }
    const coveredAncestorLabels = new Set<string>();
    const queue: string[] = [];
    for (const lin of matchedLineages) {
      for (const pt of lin.points.slice(0, -1)) {
        if (!coveredAncestorLabels.has(pt.label)) {
          coveredAncestorLabels.add(pt.label);
          queue.push(pt.label);
        }
      }
    }
    while (queue.length > 0) {
      const label = queue.shift()!;
      for (const parent of ancestorsByTitle.get(label) ?? []) {
        if (!coveredAncestorLabels.has(parent)) {
          coveredAncestorLabels.add(parent);
          queue.push(parent);
        }
      }
    }
    const dedupedLineages = matchedLineages
      .filter(lin => !coveredAncestorLabels.has(lin.points[lin.points.length - 1].label))
      .sort(
        (a, b) => b.points[b.points.length - 1].score - a.points[a.points.length - 1].score
      );
    const plottedLineageIds = new Set(dedupedLineages.map(l => l.id));

    const singleEntries: Array<{
      kind: 'single';
      id: string;
      title: string;
      date: string;
      year: number;
      score: number;
    }> = [];
    const noDataEntries: Array<{kind: 'no-data'; id: string; title: string; sub?: string}> = [];

    for (const model of selectedModels) {
      if (plottedLineageIds.has(model.id)) {
        continue;
      }
      const score = model.scores[bench];
      if (score !== null) {
        if (!coveredAncestorLabels.has(model.name)) {
          singleEntries.push({
            kind: 'single',
            id: model.id,
            title: model.name,
            date: model.releasedLabel,
            year: model.releasedYear,
            score,
          });
        }
      } else {
        noDataEntries.push({
          kind: 'no-data',
          id: model.id,
          title: model.name,
          sub: `${model.paramsShort} · ${model.releasedLabel}`,
        });
      }
    }

    singleEntries.sort((a, b) => b.score - a.score);

    this.dumbbellRows = ForecastCalculator.buildDumbbellRows([
      ...dedupedLineages.map(lineage => ({kind: 'lineage' as const, lineage})),
      ...singleEntries,
      ...noDataEntries,
    ]);

    // Section 2: Forecast cards (for IFBench Thinking & IFBench Fast) — one card per distinct lineage head
    // (skipping superseded ancestors already plotted inside a selected descendant's historical curve)
    if ((bench === 'ifbench' || bench === 'ifbenchFast') && target) {
      const scoredSlots: ForecastCardSlot[] = [];
      const emptySlots: ForecastCardSlot[] = [];
      for (const model of selectedModels) {
        if (coveredAncestorLabels.has(model.name)) {
          continue;
        }
        const lineage = this.resolveForecastLineageForModel(model.id, bench);
        if (lineage) {
          scoredSlots.push({
            id: model.id,
            title: model.name,
            card: ForecastCalculator.buildForecastCard(lineage, target, this.state.pace, bench),
          });
        } else {
          emptySlots.push({
            id: model.id,
            title: model.name,
            card: null,
          });
        }
      }
      scoredSlots.sort((a, b) => (b.card?.nowScore ?? 0) - (a.card?.nowScore ?? 0));
      this.forecastCardSlots = [...scoredSlots, ...emptySlots];
      this.snapshotRows = [];
    } else {
      this.forecastCardSlots = [];
      this.snapshotRows = this.buildSnapshotRows(
        selectedModels,
        m => m.scores[bench],
        target?.score ?? null,
        target?.id ?? null
      );
    }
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

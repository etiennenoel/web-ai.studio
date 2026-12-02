import {Component, DOCUMENT, HostListener, Inject, OnInit, PLATFORM_ID} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {CdkDragDrop, moveItemInArray} from '@angular/cdk/drag-drop';
import {Title} from '@angular/platform-browser';
import {ActivatedRoute, Router} from '@angular/router';

import {BasePage} from '../../base-page';
import {
  BenchmarkKey,
  BenchmarkModel,
  DumbbellRowViewModel,
  ForecastPace,
  InstructionFollowingDataset,
  InstructionFollowingTab,
  InstructionFollowingViewState,
  LineageDefinition,
  MatrixBenchmarkToggleViewModel,
  MatrixPreset,
  MatrixRowKey,
  MatrixRowMeta,
  MatrixRowViewModel,
  ModelForecastCardViewModel,
  ProjectionBenchmarkKey,
  ProjectionDropdownOption,
  ProjectionFamilyDropdownViewModel,
  RankingRowViewModel,
  ServerTargetOption,
  SpotlightFamily,
} from './interfaces/instruction-following.interface';
import {InstructionFollowingDatasetService} from './services/instruction-following-dataset.service';
import {
  DUMBBELL_CHART_BOX,
  FORECAST_CHART_BOX,
  ForecastCalculator,
} from './util/forecast.calculator';
import {InstructionFollowingUrlSerialiser} from './util/instruction-following-url.serialiser';

const MATRIX_ROWS: ReadonlyArray<MatrixRowMeta> = [
  {
    key: 'ifbench',
    title: 'IFBench (Thinking)',
    chipLabel: 'IFBench (Thinking)',
    description: '58 unseen out-of-domain rules · prompt-level loose',
    source: 'Artificial Analysis + arXiv:2607.02770',
  },
  {
    key: 'ifbenchFast',
    title: 'IFBench (Fast)',
    chipLabel: 'IFBench (Fast)',
    description: '58 unseen out-of-domain rules · no reasoning',
    source: 'Artificial Analysis',
  },
  {
    key: 'thinkingLift',
    title: 'Thinking Lift (Δ)',
    chipLabel: 'Thinking Lift (Δ)',
    description: 'Accuracy gained by enabling reasoning mode',
    source: 'IFBench (Thinking) − IFBench (Fast)',
    isDelta: true,
  },
  {
    key: 'ifeval',
    title: 'IFEval',
    chipLabel: 'IFEval',
    description: '25 standard verifiable formatting rules (vendor-reported)',
    source: 'Official Reports · Sub-metrics vary by lab',
  },
  {
    key: 'multichallenge',
    title: 'MultiChallenge',
    chipLabel: 'MultiChallenge',
    description: 'Multi-turn chat memory, editing & steering (Text)',
    source: 'Scale Labs SEAL MultiChallenge ONLY',
  },
];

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
    tab: 'matrix',
    cols: [],
    rows: ['ifbench', 'ifbenchFast', 'thinkingLift'],
    rankingBenchmark: 'ifbench',
    rankingTargetId: 'gemini-3.1-pro',
    spotlight: 'gemma-4',
    projectionBenchmark: 'ifbench',
    projectionTargetId: 'qwen3.8-max',
    pace: 'conservative',
    trackedLineages: [],
    trackedMcModels: [],
  };

  loadError = false;
  addPopoverOpen = false;
  openFamilyDropdownId: string | null = null;
  addSearchQuery = '';
  copiedLink = false;
  hoveredRankingId: string | null = null;
  hoveredForecastInfo: {cardId: string; text: string} | null = null;
  activePresetIds = new Set<string>();

  readonly forecastBox = FORECAST_CHART_BOX;
  readonly dumbbellBox = DUMBBELL_CHART_BOX;
  readonly pctTicks = [0, 25, 50, 75, 100];
  readonly yearTicks = [2025, 2026, 2027, 2028, 2029];

  readonly rankingBenchmarks: ReadonlyArray<{key: BenchmarkKey; title: string; subtitle: string}> = [
    {key: 'ifbench', title: 'IFBench', subtitle: '58 unseen rules · AA'},
    {key: 'ifeval', title: 'IFEval', subtitle: '25 standard rules'},
    {key: 'multichallenge', title: 'MultiChallenge', subtitle: 'Multi-turn chat · Scale'},
  ];

  readonly spotlightOptions: ReadonlyArray<{key: SpotlightFamily; label: string}> = [
    {key: 'gemma-4', label: 'Gemma 4'},
    {key: 'gemma-3', label: 'Gemma 3'},
    {key: 'qwen', label: 'Qwen'},
    {key: 'other-local', label: 'Llama · Phi · OSS'},
    {key: 'all', label: 'All'},
  ];

  // Derived view models
  matrixModels: BenchmarkModel[] = [];
  matrixRows: MatrixRowViewModel[] = [];
  benchmarkToggles: MatrixBenchmarkToggleViewModel[] = [];
  rankingRows: RankingRowViewModel[] = [];
  dumbbellRows: DumbbellRowViewModel[] = [];
  forecastCards: ModelForecastCardViewModel[] = [];
  projectionFamilyDropdowns: ProjectionFamilyDropdownViewModel[] = [];
  selectedProjectionChips: Array<{id: string; label: string; score: number}> = [];
  multiChallengeSnapshotRows: Array<{
    model: BenchmarkModel;
    score: number;
    delta: number;
    deltaFormatted: string;
    isTarget: boolean;
  }> = [];

  private modelById = new Map<string, BenchmarkModel>();
  private lineageById = new Map<string, LineageDefinition>();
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
          this.lineageById = new Map(dataset.lineages.map(l => [l.id, l]));
          this.defaults = InstructionFollowingUrlSerialiser.buildDefaults(dataset);

          const rawParams = this.route.snapshot.queryParams as Record<string, string | undefined>;
          this.state = InstructionFollowingUrlSerialiser.fromParams(rawParams, dataset, this.defaults);
          this.reconcileActivePresetsFromState(false);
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
  }

  // ── Navigation & URL sync ───────────────────────────────────────────────────

  setTab(tab: InstructionFollowingTab): void {
    if (this.state.tab === tab) {
      return;
    }
    this.state.tab = tab;
    this.closeAllPopovers();
    this.syncUrl();
  }

  get shareableUrlPreview(): string {
    if (!this.defaults) {
      return '?cols=...';
    }
    const params = InstructionFollowingUrlSerialiser.toParams(this.state, this.defaults);
    if (this.state.tab === 'matrix') {
      if (this.state.cols.length === 0) {
        return 'No models selected';
      }
      const explicitCols = params['cols'] ?? this.state.cols.join(',');
      const explicitRows = params['rows'] ?? this.state.rows.join(',');
      return `?cols=${explicitCols}&rows=${explicitRows}`;
    }
    const entries = Object.entries(params);
    if (!entries.length) {
      return `?cols=${this.state.cols.join(',')}&rows=${this.state.rows.join(',')}`;
    }
    const qs = entries.map(([k, v]) => `${k}=${v}`).join('&');
    return `?${qs}`;
  }

  async copyShareableLink(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !this.defaults) {
      return;
    }
    const params = InstructionFollowingUrlSerialiser.toParams(this.state, this.defaults);
    if (this.state.tab === 'matrix') {
      if (!params['cols'] && this.state.cols.length > 0) {
        params['cols'] = this.state.cols.join(',');
      }
      if (!params['rows'] && this.state.rows.length > 0) {
        params['rows'] = this.state.rows.join(',');
      }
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

  // ── Tab 1: Matrix actions ───────────────────────────────────────────────────

  get modelFamilyPresets(): MatrixPreset[] {
    return this.dataset?.presets ?? [];
  }

  get hiddenBenchmarksSummary(): string {
    return this.benchmarkToggles
      .filter(t => !t.active)
      .map(t => `${t.label} ${t.filledCount}/${t.totalCount}`)
      .join(', ');
  }

  isPresetActive(presetId: string): boolean {
    return this.activePresetIds.has(presetId);
  }

  get activePresetCount(): number {
    return this.activePresetIds.size;
  }

  get isCustomMatrixSelection(): boolean {
    if (!this.dataset || this.state.cols.length === 0) {
      return false;
    }
    const activePresets = this.dataset.presets.filter(p => this.activePresetIds.has(p.id));
    if (activePresets.length === 0) {
      return true;
    }
    const expectedCols = new Set(activePresets.flatMap(p => p.cols));
    const expectedRows = new Set<MatrixRowKey>(activePresets.flatMap(p => p.rows));
    const sameCols =
      this.state.cols.length === expectedCols.size &&
      this.state.cols.every(id => expectedCols.has(id));
    const sameRows =
      this.state.rows.length === expectedRows.size &&
      this.state.rows.every(r => expectedRows.has(r));
    return !(sameCols && sameRows);
  }

  togglePreset(preset: MatrixPreset): void {
    if (!this.dataset) {
      return;
    }
    this.addPopoverOpen = false;
    const isActive = this.activePresetIds.has(preset.id);

    if (!isActive) {
      const wasEmpty = this.state.cols.length === 0;
      const nextActive = new Set(this.activePresetIds);
      nextActive.add(preset.id);
      this.activePresetIds = nextActive;

      const existingCols = new Set(this.state.cols);
      const addedCols = preset.cols.filter(id => !existingCols.has(id));
      this.state.cols = [...this.state.cols, ...addedCols];

      const mergedRows = wasEmpty
        ? new Set<MatrixRowKey>(preset.rows)
        : new Set<MatrixRowKey>([...this.state.rows, ...preset.rows]);
      this.state.rows = MATRIX_ROWS.map(r => r.key).filter(k => mergedRows.has(k));
    } else {
      const nextActive = new Set(this.activePresetIds);
      nextActive.delete(preset.id);
      this.activePresetIds = nextActive;

      const remainingPresets = this.dataset.presets.filter(p => nextActive.has(p.id));
      if (remainingPresets.length === 0) {
        const presetColSet = new Set(preset.cols);
        this.state.cols = this.state.cols.filter(id => !presetColSet.has(id));
      } else {
        const keptCols = new Set(remainingPresets.flatMap(p => p.cols));
        const removedExclusiveCols = new Set(preset.cols.filter(id => !keptCols.has(id)));
        this.state.cols = this.state.cols.filter(id => !removedExclusiveCols.has(id));

        const keptRows = new Set<MatrixRowKey>(remainingPresets.flatMap(p => p.rows));
        const removedExclusiveRows = new Set<MatrixRowKey>(preset.rows.filter(r => !keptRows.has(r)));
        const nextRows = this.state.rows.filter(r => !removedExclusiveRows.has(r));
        this.state.rows =
          nextRows.length > 0
            ? nextRows
            : MATRIX_ROWS.map(r => r.key).filter(k => keptRows.has(k));
      }
    }

    this.recomputeMatrix();
    this.syncUrl();
  }

  clearMatrixSelection(): void {
    this.activePresetIds = new Set();
    this.state.cols = [];
    this.addPopoverOpen = false;
    this.recomputeMatrix();
    this.syncUrl();
  }

  private reconcileActivePresetsFromState(preserveExisting: boolean): void {
    if (!this.dataset || this.state.cols.length === 0) {
      this.activePresetIds = new Set();
      return;
    }
    const colSet = new Set(this.state.cols);

    if (preserveExisting) {
      const next = new Set<string>();
      for (const preset of this.dataset.presets) {
        if (this.activePresetIds.has(preset.id) && preset.cols.every(id => colSet.has(id))) {
          next.add(preset.id);
        }
      }
      this.activePresetIds = next;
      return;
    }

    const exact = this.dataset.presets.find(
      p => p.cols.length === this.state.cols.length && p.cols.every((id, i) => id === this.state.cols[i])
    );
    if (exact) {
      this.activePresetIds = new Set([exact.id]);
      return;
    }

    const contained = this.dataset.presets.filter(
      p => p.cols.length > 0 && p.cols.every(id => colSet.has(id))
    );
    const next = new Set<string>();
    const covered = new Set<string>();
    for (const p of contained) {
      const otherModels = new Set(contained.filter(o => o.id !== p.id).flatMap(o => o.cols));
      if (p.cols.some(id => !otherModels.has(id))) {
        next.add(p.id);
        p.cols.forEach(id => covered.add(id));
      }
    }
    for (const p of contained) {
      if (!next.has(p.id) && p.cols.some(id => !covered.has(id))) {
        next.add(p.id);
        p.cols.forEach(id => covered.add(id));
      }
    }
    this.activePresetIds = next;
  }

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
    this.state.rows = MATRIX_ROWS.map(r => r.key).filter(k => activeSet.has(k));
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
    this.recomputeMatrix();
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
    this.recomputeMatrix();
    this.syncUrl();
  }

  removeMatrixColumn(modelId: string): void {
    this.state.cols = this.state.cols.filter(id => id !== modelId);
    this.reconcileActivePresetsFromState(true);
    this.recomputeMatrix();
    this.syncUrl();
  }

  addMatrixColumn(modelId: string): void {
    if (!this.modelById.has(modelId) || this.state.cols.includes(modelId)) {
      return;
    }
    this.state.cols = [...this.state.cols, modelId];
    this.addSearchQuery = '';
    this.addPopoverOpen = false;
    this.recomputeMatrix();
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
      if (active.has(m.id)) {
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
    return '';
  }

  // ── Tab 2: Ranking actions ──────────────────────────────────────────────────

  get availableRankingTargets(): ServerTargetOption[] {
    return this.dataset?.serverTargets[this.state.rankingBenchmark] ?? [];
  }

  get activeRankingTarget(): ServerTargetOption | null {
    const targets = this.availableRankingTargets;
    return targets.find(t => t.id === this.state.rankingTargetId) ?? targets[0] ?? null;
  }

  setRankingBenchmark(bench: BenchmarkKey): void {
    if (this.state.rankingBenchmark === bench) {
      return;
    }
    this.state.rankingBenchmark = bench;
    const targets = this.availableRankingTargets;
    if (!targets.some(t => t.id === this.state.rankingTargetId)) {
      this.state.rankingTargetId = targets[0]?.id ?? '';
    }
    this.recomputeRanking();
    this.syncUrl();
  }

  setRankingTarget(targetId: string): void {
    this.state.rankingTargetId = targetId;
    this.recomputeRanking();
    this.syncUrl();
  }

  setSpotlight(family: SpotlightFamily): void {
    this.state.spotlight = family;
    this.recomputeRanking();
    this.syncUrl();
  }

  get rankingScoreHeader(): string {
    if (this.state.rankingBenchmark === 'ifeval') {
      return 'IFEVAL';
    }
    if (this.state.rankingBenchmark === 'multichallenge') {
      return 'MULTICHALLENGE';
    }
    return 'IFBENCH';
  }

  get rankingChartHeight(): number {
    return 44 + Math.max(1, this.rankingRows.length) * 30 + 28;
  }

  rankingBarX(pct: number): number {
    const left = 278;
    const right = 730;
    return left + (Math.max(0, Math.min(100, pct)) / 100) * (right - left);
  }

  rankingTargetLabelX(pct: number): number {
    const x = this.rankingBarX(pct);
    return Math.max(278 + 102, Math.min(730 - 102, x));
  }

  get hoveredRankingRow(): RankingRowViewModel | null {
    if (!this.hoveredRankingId) {
      return null;
    }
    return this.rankingRows.find(r => r.model.id === this.hoveredRankingId) ?? null;
  }

  // ── Tab 3: Progress & Projections actions ───────────────────────────────────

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
    this.openFamilyDropdownId = null;
    const targets = this.availableProjectionTargets;
    const preferred =
      bench === 'ifbench'
        ? targets.find(t => t.id === 'qwen3.8-max') ?? targets[0]
        : targets.find(t => t.id === 'gemini-4-carbon') ?? targets[0];
    this.state.projectionTargetId = preferred?.id ?? '';
    this.recomputeProjections();
    this.syncUrl();
  }

  setProjectionTarget(targetId: string): void {
    this.state.projectionTargetId = targetId;
    this.recomputeProjections();
    this.syncUrl();
  }

  setPace(pace: ForecastPace): void {
    if (this.state.pace === pace) {
      return;
    }
    this.state.pace = pace;
    this.recomputeProjections();
    this.syncUrl();
  }

  toggleFamilyDropdown(familyId: string, event: MouseEvent): void {
    event.stopPropagation();
    this.openFamilyDropdownId = this.openFamilyDropdownId === familyId ? null : familyId;
  }

  toggleProjectionModel(id: string): void {
    if (this.state.projectionBenchmark === 'ifbench') {
      this.toggleTrackedLineage(id);
    } else {
      this.toggleTrackedMcModel(id);
    }
  }

  selectProjectionFamily(familyId: string, selectAll: boolean): void {
    const group = this.projectionFamilyDropdowns.find(g => g.familyId === familyId);
    if (!group) {
      return;
    }
    const groupIds = group.options.map(o => o.id);
    const groupSet = new Set(groupIds);

    if (this.state.projectionBenchmark === 'ifbench') {
      if (selectAll) {
        const existing = new Set(this.state.trackedLineages);
        this.state.trackedLineages = [
          ...this.state.trackedLineages,
          ...groupIds.filter(id => !existing.has(id)),
        ];
      } else {
        this.state.trackedLineages = this.state.trackedLineages.filter(id => !groupSet.has(id));
      }
    } else {
      if (selectAll) {
        const existing = new Set(this.state.trackedMcModels);
        this.state.trackedMcModels = [
          ...this.state.trackedMcModels,
          ...groupIds.filter(id => !existing.has(id)),
        ];
      } else {
        this.state.trackedMcModels = this.state.trackedMcModels.filter(id => !groupSet.has(id));
      }
    }
    this.recomputeProjections();
    this.syncUrl();
  }

  clearProjectionSelection(): void {
    if (this.state.projectionBenchmark === 'ifbench') {
      this.state.trackedLineages = [];
    } else {
      this.state.trackedMcModels = [];
    }
    this.openFamilyDropdownId = null;
    this.recomputeProjections();
    this.syncUrl();
  }

  toggleTrackedLineage(lineageId: string): void {
    if (!this.lineageById.has(lineageId)) {
      return;
    }
    if (this.state.trackedLineages.includes(lineageId)) {
      this.state.trackedLineages = this.state.trackedLineages.filter(id => id !== lineageId);
    } else {
      this.state.trackedLineages = [...this.state.trackedLineages, lineageId];
    }
    this.recomputeProjections();
    this.syncUrl();
  }

  removeTrackedLineage(lineageId: string): void {
    this.state.trackedLineages = this.state.trackedLineages.filter(id => id !== lineageId);
    this.recomputeProjections();
    this.syncUrl();
  }

  selectLineageGroup(group: 'gemma-4' | 'qwen' | 'flagships' | 'all' | 'clear'): void {
    if (!this.dataset) {
      return;
    }
    if (group === 'clear') {
      this.state.trackedLineages = [];
    } else if (group === 'all') {
      this.state.trackedLineages = this.dataset.lineages.map(l => l.id);
    } else if (group === 'flagships') {
      this.state.trackedLineages = [...this.dataset.defaultTrackedLineages];
    } else if (group === 'gemma-4') {
      this.state.trackedLineages = this.dataset.lineages
        .filter(l => l.id.startsWith('gemma-4'))
        .map(l => l.id);
    } else if (group === 'qwen') {
      this.state.trackedLineages = this.dataset.lineages
        .filter(l => l.id.startsWith('qwen'))
        .map(l => l.id);
    }
    this.recomputeProjections();
    this.syncUrl();
  }

  get allLineageOptions(): Array<{
    lineage: LineageDefinition;
    latestScore: number;
    gain: number;
    active: boolean;
  }> {
    if (!this.dataset) {
      return [];
    }
    const active = new Set(this.state.trackedLineages);
    return this.dataset.lineages.map(lineage => {
      const first = lineage.points[0];
      const last = lineage.points[lineage.points.length - 1];
      return {
        lineage,
        latestScore: last.score,
        gain: last.score - first.score,
        active: active.has(lineage.id),
      };
    });
  }

  toggleTrackedMcModel(modelId: string): void {
    const model = this.modelById.get(modelId);
    if (!model || model.scores.multichallenge === null) {
      return;
    }
    if (this.state.trackedMcModels.includes(modelId)) {
      this.state.trackedMcModels = this.state.trackedMcModels.filter(id => id !== modelId);
    } else {
      this.state.trackedMcModels = [...this.state.trackedMcModels, modelId];
    }
    this.recomputeProjections();
    this.syncUrl();
  }

  removeTrackedMcModel(modelId: string): void {
    this.state.trackedMcModels = this.state.trackedMcModels.filter(id => id !== modelId);
    this.recomputeProjections();
    this.syncUrl();
  }

  selectMcGroup(group: 'gemini-4' | 'local' | 'gemini-vs-local' | 'all' | 'clear'): void {
    if (!this.dataset) {
      return;
    }
    const mcModels = this.dataset.models
      .filter(m => m.scores.multichallenge !== null)
      .sort((a, b) => (b.scores.multichallenge ?? 0) - (a.scores.multichallenge ?? 0));

    if (group === 'clear') {
      this.state.trackedMcModels = [];
    } else if (group === 'all') {
      this.state.trackedMcModels = mcModels.map(m => m.id);
    } else if (group === 'gemini-4') {
      this.state.trackedMcModels = mcModels.filter(m => m.id.startsWith('gemini-4')).map(m => m.id);
    } else if (group === 'local') {
      this.state.trackedMcModels = mcModels.filter(m => m.deployment === 'local').map(m => m.id);
    } else if (group === 'gemini-vs-local') {
      this.state.trackedMcModels = mcModels
        .filter(m => m.id.startsWith('gemini-4') || m.deployment === 'local')
        .map(m => m.id);
    }
    this.recomputeProjections();
    this.syncUrl();
  }

  get allMultiChallengeOptions(): Array<{
    model: BenchmarkModel;
    score: number;
    active: boolean;
  }> {
    if (!this.dataset) {
      return [];
    }
    const active = new Set(this.state.trackedMcModels);
    return this.dataset.models
      .filter(m => m.scores.multichallenge !== null)
      .sort((a, b) => (b.scores.multichallenge ?? 0) - (a.scores.multichallenge ?? 0))
      .map(model => ({
        model,
        score: model.scores.multichallenge as number,
        active: active.has(model.id),
      }));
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
      ((year - 2025) / 4) * (this.forecastBox.right - this.forecastBox.left)
    );
  }

  forecastPctY(pct: number): number {
    return this.forecastBox.bottom - (pct / 100) * (this.forecastBox.bottom - this.forecastBox.top);
  }

  setHoveredForecastPoint(cardId: string, label: string, date: string, score: number): void {
    this.hoveredForecastInfo = {
      cardId,
      text: `${label} (${date}): ${score.toFixed(1)}%`,
    };
  }

  setHoveredForecastCrossover(cardId: string, label: string, score: number, date: string): void {
    this.hoveredForecastInfo = {
      cardId,
      text: `${label} (~${score.toFixed(0)}%) around ${date}`,
    };
  }

  setHoveredForecastEnd(card: ModelForecastCardViewModel): void {
    this.hoveredForecastInfo = {
      cardId: card.lineage.id,
      text: `2029 range: ${card.endScoreConservative.toFixed(1)}% (Conservative) – ${card.endScoreModerate.toFixed(1)}% (Moderate)`,
    };
  }

  // ── Recomputation helpers ───────────────────────────────────────────────────

  private recomputeAll(): void {
    this.recomputeMatrix();
    this.recomputeRanking();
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

    for (const meta of MATRIX_ROWS) {
      const rawValues = this.matrixModels.map(m => {
        const val = this.extractMatrixMetric(m, meta.key);
        return {model: m, val};
      });

      const validVals = rawValues.filter((r): r is {model: BenchmarkModel; val: number} => r.val !== null);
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

      const maxVal = validVals.length ? Math.max(...validVals.map(r => r.val)) : null;

      visibleRows.push({
        meta,
        cells: rawValues.map(({model, val}) => {
          const isWinner = val !== null && maxVal !== null && val === maxVal;

          let formatted = '—';
          if (val !== null) {
            formatted = meta.isDelta ? `+${val.toFixed(1)}` : `${val.toFixed(1)}%`;
          }
          return {
            modelId: model.id,
            value: val,
            formatted,
            isWinner,
          };
        }),
      });
    }

    this.benchmarkToggles = toggles;
    this.matrixRows = visibleRows;
  }

  private extractMatrixMetric(model: BenchmarkModel, key: MatrixRowMeta['key']): number | null {
    switch (key) {
      case 'ifeval':
        return model.scores.ifeval;
      case 'ifbench':
        return model.scores.ifbench;
      case 'ifbenchFast':
        return model.scores.ifbenchFast;
      case 'thinkingLift':
        if (model.scores.ifbench !== null && model.scores.ifbenchFast !== null) {
          const lift = model.scores.ifbench - model.scores.ifbenchFast;
          return lift > 0.5 ? lift : null;
        }
        return null;
      case 'multichallenge':
        return model.scores.multichallenge;
    }
  }

  private recomputeRanking(): void {
    if (!this.dataset) {
      this.rankingRows = [];
      return;
    }
    const bench = this.state.rankingBenchmark;
    const targetScore = this.activeRankingTarget?.score ?? 0;

    const localModels = this.dataset.models
      .filter(m => m.deployment === 'local')
      .map(m => ({model: m, score: m.scores[bench]}))
      .filter((item): item is {model: BenchmarkModel; score: number} => item.score !== null)
      .sort((a, b) => b.score - a.score);

    this.rankingRows = localModels.map(({model, score}) => {
      const fastScore =
        bench === 'ifbench' && model.scores.ifbenchFast !== null && model.scores.ifbenchFast < score - 1
          ? model.scores.ifbenchFast
          : null;
      const delta = score - targetScore;
      const deltaFormatted = delta >= 0 ? `+${delta.toFixed(1)}` : `−${Math.abs(delta).toFixed(1)}`;
      const isSpotlighted =
        this.state.spotlight === 'all' || model.family === this.state.spotlight;

      return {
        model,
        score,
        fastScore,
        delta,
        deltaFormatted,
        source: model.sources[bench] ?? 'Official',
        isSpotlighted,
        barWidthPct: score,
        fastTickPct: fastScore,
      };
    });
  }

  private recomputeProjections(): void {
    if (!this.dataset) {
      this.dumbbellRows = [];
      this.forecastCards = [];
      this.projectionFamilyDropdowns = [];
      this.selectedProjectionChips = [];
      this.multiChallengeSnapshotRows = [];
      return;
    }

    const target = this.activeProjectionTarget;
    if (this.state.projectionBenchmark === 'ifbench' && target) {
      const selectedLineages = this.state.trackedLineages
        .map(id => this.lineageById.get(id))
        .filter((l): l is LineageDefinition => Boolean(l));

      this.dumbbellRows = ForecastCalculator.buildDumbbellRows(selectedLineages);
      this.forecastCards = selectedLineages.map(lineage =>
        ForecastCalculator.buildForecastCard(lineage, target, this.state.pace)
      );
      this.selectedProjectionChips = selectedLineages.map(l => ({
        id: l.id,
        label: l.title,
        score: l.points[l.points.length - 1].score,
      }));
    } else {
      this.dumbbellRows = [];
      this.forecastCards = [];
    }

    // Build per-family dropdown view models for the active projection benchmark
    this.projectionFamilyDropdowns = this.buildProjectionFamilyDropdowns();

    // Also compute Scale Labs MultiChallenge verified snapshot rows
    const mcTargetScore =
      this.state.projectionBenchmark === 'multichallenge'
        ? target?.score ?? 85.9
        : 85.9;
    const mcTargetId =
      this.state.projectionBenchmark === 'multichallenge'
        ? target?.id ?? 'gemini-4-carbon'
        : 'gemini-4-carbon';

    const selectedMcSet = new Set(this.state.trackedMcModels);
    this.multiChallengeSnapshotRows = this.dataset.models
      .filter(m => m.scores.multichallenge !== null && selectedMcSet.has(m.id))
      .map(m => {
        const score = m.scores.multichallenge as number;
        const delta = score - mcTargetScore;
        return {
          model: m,
          score,
          delta,
          deltaFormatted:
            m.id === mcTargetId
              ? 'TARGET'
              : delta >= 0
                ? `+${delta.toFixed(1)}`
                : `−${Math.abs(delta).toFixed(1)}`,
          isTarget: m.id === mcTargetId,
        };
      })
      .sort((a, b) => b.score - a.score);

    if (this.state.projectionBenchmark === 'multichallenge') {
      this.selectedProjectionChips = this.multiChallengeSnapshotRows.map(r => ({
        id: r.model.id,
        label: r.model.name,
        score: r.score,
      }));
    }
  }

  private buildProjectionFamilyDropdowns(): ProjectionFamilyDropdownViewModel[] {
    if (!this.dataset) {
      return [];
    }

    if (this.state.projectionBenchmark === 'ifbench') {
      const activeSet = new Set(this.state.trackedLineages);
      const specs: ReadonlyArray<{familyId: string; label: string; match: (id: string) => boolean}> = [
        {familyId: 'gemma-4', label: 'Gemma 4', match: id => id.startsWith('gemma-4')},
        {familyId: 'qwen', label: 'Qwen', match: id => id.startsWith('qwen')},
        {familyId: 'gemini', label: 'Gemini', match: id => id.startsWith('gemini')},
        {familyId: 'claude', label: 'Claude', match: id => id.startsWith('claude')},
      ];

      return specs
        .map(spec => {
          const options: ProjectionDropdownOption[] = this.dataset!.lineages
            .filter(l => spec.match(l.id))
            .map(l => {
              const first = l.points[0];
              const last = l.points[l.points.length - 1];
              return {
                id: l.id,
                title: l.title,
                meta: l.shortMeta,
                score: last.score,
                gain: last.score - first.score,
                active: activeSet.has(l.id),
              };
            });
          return {
            familyId: spec.familyId,
            label: spec.label,
            selectedCount: options.filter(o => o.active).length,
            totalCount: options.length,
            options,
          };
        })
        .filter(g => g.totalCount > 0);
    }

    const activeMcSet = new Set(this.state.trackedMcModels);
    const mcModels = this.dataset.models
      .filter(m => m.scores.multichallenge !== null)
      .sort((a, b) => (b.scores.multichallenge ?? 0) - (a.scores.multichallenge ?? 0));

    const mcSpecs: ReadonlyArray<{familyId: string; label: string; match: (m: BenchmarkModel) => boolean}> = [
      {familyId: 'gemma-4', label: 'Gemma 4', match: m => m.id.startsWith('gemma-4')},
      {familyId: 'gemini-4', label: 'Gemini 4', match: m => m.id.startsWith('gemini-4')},
      {familyId: 'gemini-3', label: 'Gemini 2.5 / 3', match: m => m.family === 'gemini' && !m.id.startsWith('gemini-4')},
      {familyId: 'claude', label: 'Claude', match: m => m.family === 'claude'},
      {familyId: 'nemotron', label: 'Nemotron', match: m => m.id.startsWith('nemotron')},
    ];

    return mcSpecs
      .map(spec => {
        const options: ProjectionDropdownOption[] = mcModels
          .filter(spec.match)
          .map(m => ({
            id: m.id,
            title: m.name,
            meta: m.paramsDetail,
            score: m.scores.multichallenge as number,
            active: activeMcSet.has(m.id),
          }));
        return {
          familyId: spec.familyId,
          label: spec.label,
          selectedCount: options.filter(o => o.active).length,
          totalCount: options.length,
          options,
        };
      })
      .filter(g => g.totalCount > 0);
  }
}

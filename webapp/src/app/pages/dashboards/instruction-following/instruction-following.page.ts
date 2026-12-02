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
  };

  loadError = false;
  addPopoverOpen = false;
  addSearchQuery = '';
  lineageSearchQuery = '';
  copiedLink = false;
  hoveredRankingId: string | null = null;
  hoveredForecastInfo: {cardId: string; text: string} | null = null;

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
    this.addPopoverOpen = false;
  }

  // ── Navigation & URL sync ───────────────────────────────────────────────────

  setTab(tab: InstructionFollowingTab): void {
    if (this.state.tab === tab) {
      return;
    }
    this.state.tab = tab;
    this.addPopoverOpen = false;
    this.syncUrl();
  }

  get shareableUrlPreview(): string {
    if (!this.defaults) {
      return '?cols=...';
    }
    const params = InstructionFollowingUrlSerialiser.toParams(this.state, this.defaults);
    if (this.state.tab === 'matrix') {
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

  get familyPresets(): MatrixPreset[] {
    return this.dataset?.presets.filter(p => p.group === 'family') ?? [];
  }

  get comparisonPresets(): MatrixPreset[] {
    return this.dataset?.presets.filter(p => p.group === 'comparison') ?? [];
  }

  get hiddenBenchmarksSummary(): string {
    return this.benchmarkToggles
      .filter(t => !t.active)
      .map(t => `${t.label} ${t.filledCount}/${t.totalCount}`)
      .join(', ');
  }

  get activeFamilyPresetId(): string | null {
    const activeRowSet = new Set(this.state.rows);
    for (const preset of this.familyPresets) {
      const sameCols =
        preset.cols.length === this.state.cols.length &&
        preset.cols.every((id, i) => id === this.state.cols[i]);
      const sameRows =
        preset.rows.length === activeRowSet.size &&
        preset.rows.every(r => activeRowSet.has(r));
      if (sameCols && sameRows) {
        return preset.id;
      }
    }
    return null;
  }

  get activeComparisonPresets(): MatrixPreset[] {
    const colSet = new Set(this.state.cols);
    return this.comparisonPresets.filter(
      preset => preset.cols.length > 0 && preset.cols.every(id => colSet.has(id))
    );
  }

  isComparisonActive(presetId: string): boolean {
    return this.activeComparisonPresets.some(p => p.id === presetId);
  }

  get isCustomMatrixSelection(): boolean {
    if (this.activeFamilyPresetId !== null) {
      return false;
    }
    const activeComps = this.activeComparisonPresets;
    if (activeComps.length === 0) {
      return true;
    }
    const expectedCols = new Set(activeComps.flatMap(p => p.cols));
    const expectedRows = new Set<MatrixRowKey>(activeComps.flatMap(p => p.rows));
    const sameCols =
      this.state.cols.length === expectedCols.size &&
      this.state.cols.every(id => expectedCols.has(id));
    const sameRows =
      this.state.rows.length === expectedRows.size &&
      this.state.rows.every(r => expectedRows.has(r));
    return !(sameCols && sameRows);
  }

  applyFamilyPreset(preset: MatrixPreset): void {
    this.state.cols = [...preset.cols];
    this.state.rows = [...preset.rows];
    this.addPopoverOpen = false;
    this.recomputeMatrix();
    this.syncUrl();
  }

  toggleComparisonPreset(preset: MatrixPreset): void {
    const activeComps = this.activeComparisonPresets;
    const alreadyActive = activeComps.some(p => p.id === preset.id);
    this.addPopoverOpen = false;

    if (activeComps.length === 0) {
      // Switching from a model family or custom view into head-to-head comparisons.
      this.state.cols = [...preset.cols];
      this.state.rows = [...preset.rows];
    } else if (!alreadyActive) {
      // Multi-select: append new models and union benchmark rows in canonical order.
      const existingCols = new Set(this.state.cols);
      const addedCols = preset.cols.filter(id => !existingCols.has(id));
      this.state.cols = [...this.state.cols, ...addedCols];

      const mergedRows = new Set<MatrixRowKey>([...this.state.rows, ...preset.rows]);
      this.state.rows = MATRIX_ROWS.map(r => r.key).filter(k => mergedRows.has(k));
    } else {
      // Deselect one comparison while keeping at least one active.
      const remaining = activeComps.filter(p => p.id !== preset.id);
      if (remaining.length === 0) {
        return;
      }

      const keptCols = new Set(remaining.flatMap(p => p.cols));
      const removedExclusiveCols = new Set(preset.cols.filter(id => !keptCols.has(id)));
      const nextCols = this.state.cols.filter(id => !removedExclusiveCols.has(id));
      this.state.cols = nextCols.length > 0 ? nextCols : [...remaining[0].cols];

      const keptRows = new Set<MatrixRowKey>(remaining.flatMap(p => p.rows));
      const removedExclusiveRows = new Set<MatrixRowKey>(preset.rows.filter(r => !keptRows.has(r)));
      const nextRows = this.state.rows.filter(r => !removedExclusiveRows.has(r));
      this.state.rows =
        nextRows.length > 0
          ? nextRows
          : MATRIX_ROWS.map(r => r.key).filter(k => keptRows.has(k));
    }

    this.recomputeMatrix();
    this.syncUrl();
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
    if (this.state.cols.length <= 1) {
      return;
    }
    this.state.cols = this.state.cols.filter(id => id !== modelId);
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

  addTrackedLineage(lineageId: string): void {
    if (!this.lineageById.has(lineageId) || this.state.trackedLineages.includes(lineageId)) {
      return;
    }
    this.state.trackedLineages = [...this.state.trackedLineages, lineageId];
    this.lineageSearchQuery = '';
    this.recomputeProjections();
    this.syncUrl();
  }

  removeTrackedLineage(lineageId: string): void {
    if (this.state.trackedLineages.length <= 1) {
      return;
    }
    this.state.trackedLineages = this.state.trackedLineages.filter(id => id !== lineageId);
    this.recomputeProjections();
    this.syncUrl();
  }

  get availableAddableLineages(): Array<{
    lineage: LineageDefinition;
    latestScore: number;
    gain: number;
  }> {
    if (!this.dataset) {
      return [];
    }
    const active = new Set(this.state.trackedLineages);
    const q = this.lineageSearchQuery.trim().toLowerCase();
    return this.dataset.lineages
      .filter(l => {
        if (active.has(l.id)) {
          return false;
        }
        if (!q) {
          return true;
        }
        return (
          l.title.toLowerCase().includes(q) ||
          l.subtitle.toLowerCase().includes(q) ||
          l.shortMeta.toLowerCase().includes(q)
        );
      })
      .map(lineage => {
        const first = lineage.points[0];
        const last = lineage.points[lineage.points.length - 1];
        return {
          lineage,
          latestScore: last.score,
          gain: last.score - first.score,
        };
      });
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
      const localVals = validVals.filter(r => r.model.deployment === 'local');
      const maxLocalVal = localVals.length ? Math.max(...localVals.map(r => r.val)) : null;

      const winnerIsServer =
        maxVal !== null &&
        validVals.some(r => r.val === maxVal && r.model.deployment === 'server') &&
        !validVals.some(r => r.val === maxVal && r.model.deployment === 'local');

      visibleRows.push({
        meta,
        cells: rawValues.map(({model, val}) => {
          const isWinner = val !== null && maxVal !== null && val === maxVal;
          const isLocalBest =
            !isWinner &&
            winnerIsServer &&
            val !== null &&
            maxLocalVal !== null &&
            model.deployment === 'local' &&
            val === maxLocalVal;

          let formatted = '—';
          if (val !== null) {
            formatted = meta.isDelta ? `+${val.toFixed(1)}` : `${val.toFixed(1)}%`;
          }
          return {
            modelId: model.id,
            value: val,
            formatted,
            isWinner,
            isLocalBest,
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
    } else {
      this.dumbbellRows = [];
      this.forecastCards = [];
    }

    // Also compute Scale Labs MultiChallenge verified snapshot rows
    const mcTargetScore =
      this.state.projectionBenchmark === 'multichallenge'
        ? target?.score ?? 85.9
        : 85.9;
    const mcTargetId =
      this.state.projectionBenchmark === 'multichallenge'
        ? target?.id ?? 'gemini-4-carbon'
        : 'gemini-4-carbon';

    this.multiChallengeSnapshotRows = this.dataset.models
      .filter(m => m.scores.multichallenge !== null)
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
  }
}

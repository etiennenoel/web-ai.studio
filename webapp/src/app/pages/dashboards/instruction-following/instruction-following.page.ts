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
  ForecastBenchmarkKey,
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
  MultiDumbbellLayoutViewModel,
  MultiForecastCardViewModel,
  MultiForecastHoverPopover,
  ProjectionDropdownOption,
  ProjectionDropdownSection,
  ProjectionFamilyDropdownViewModel,
  ServerTargetOption,
  TargetBenchmarkScore,
  TargetFamilyGroupViewModel,
  TargetFamilyOptionViewModel,
  TargetFamilySectionViewModel,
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
    source: 'Artificial Analysis + arXiv:2607.02770 + Local & Gemini API IFBench (300)',
  },
  {
    key: 'ifbenchFast',
    title: 'IFBench (Fast / Low)',
    chipLabel: 'IFBench (Fast / Low)',
    shortSubtitle: 'Non-reasoning or lowest thinking · 2024→2029',
    description: '58 unseen out-of-domain rules · no reasoning or lowest thinking',
    source: 'Artificial Analysis + Local & Gemini API IFBench (300)',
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
    shortSubtitle: 'Multi-turn · 2024→2029',
    description: 'Multi-turn chat memory, editing & steering (Text)',
    source: 'Scale Labs SEAL + Public Split (Gemma 1.0–3 1B, 3 12B, 4 12B)',
  },
];

const BENCHMARK_SHORT_LABELS: Record<BenchmarkKey, string> = {
  ifbench: 'IFBench',
  ifbenchFast: 'IFBench Fast/Low',
  ifeval: 'IFEval',
  multichallenge: 'MultiChallenge',
};

const GEMINI_API_IFBENCH_BASE_METHODOLOGY =
  'Self-evaluated on official allenai/IFBench (IFBench_test.jsonl, 300 prompts, prompt-level loose; official strict & loose verifiers) via Gemini Interactions API (google-genai, max_output_tokens=65536, seed=42).';

const GEMINI_API_IFBENCH_CITATION_META: Readonly<
  Record<string, {id: string; note: string}>
> = {
  'gemini-4-carbon::ifbench': {
    id: 'etienne-gemini-ifbench-carbon-medium',
    note: 'thinking_level="medium" (~4,373 thought toks/prompt; strict 78.0%, inst loose 84.9%). 1 safety block (key 94) and 1 empty at 65K (key 216) scored 0.',
  },
  'gemini-4-carbon::ifbenchFast': {
    id: 'etienne-gemini-ifbench-carbon-low',
    note: 'thinking_level="low" (near-zero thinking: ~42 thought toks/prompt vs 1,530 on Hydrogen low & 2,020 on Neon low; strict 56.7%, inst loose 65.4%). 2 safety blocks scored 0.',
  },
  'gemini-4-hydrogen::ifbench': {
    id: 'etienne-gemini-ifbench-hydrogen-high',
    note: 'thinking_level="high" (~5,725 thought toks/prompt; strict 74.7%, inst loose 82.3%). 1 empty at 65K (key 216) scored 0.',
  },
  'gemini-4-hydrogen::ifbenchFast': {
    id: 'etienne-gemini-ifbench-hydrogen-low',
    note: 'thinking_level="low" (~1,530 thought toks/prompt vs 42 on Carbon low & 2,020 on Neon low; strict 71.0%, inst loose 80.2%; 0 empty; minimal unsupported).',
  },
  'gemini-4-neon::ifbench': {
    id: 'etienne-gemini-ifbench-neon-high',
    note: 'thinking_level="high" (~7,110 thought toks/prompt; strict 76.0%, inst loose 84.3%). 2 empty at 65K (keys 213, 216) scored 0.',
  },
  'gemini-4-neon::ifbenchFast': {
    id: 'etienne-gemini-ifbench-neon-low',
    note: 'thinking_level="low" (~2,020 thought toks/prompt vs 42 on Carbon low & 1,530 on Hydrogen low; strict 76.3%, inst loose 85.5%; 0 empty; outperforms high on every metric; minimal unsupported).',
  },
  'gemini-3.8-flash::ifbench': {
    id: 'etienne-gemini-ifbench-38flash-medium',
    note: 'thinking_level="medium" (~3,981 thought toks/prompt; strict 79.0%, inst loose 84.9%; 0 empty).',
  },
  'gemini-3.8-flash::ifbenchFast': {
    id: 'etienne-gemini-ifbench-38flash-low',
    note: 'thinking_level="low" (~837 thought toks/prompt; strict 61.0%, inst loose 68.9%; 0 empty; minimal unsupported).',
  },
  'gemini-3.6-flash::ifbench': {
    id: 'etienne-gemini-ifbench-36flash-medium',
    note: 'thinking_level="medium" (~3,761 thought toks/prompt; strict 70.3%, inst loose 79.4%; 0 empty).',
  },
  'gemini-3.6-flash::ifbenchFast': {
    id: 'etienne-gemini-ifbench-36flash-minimal',
    note: 'thinking_level="minimal" (0 thought toks/prompt — true 0-thought baseline, closest apples-to-apples comparison to non-reasoning on-device models; strict 42.3%, inst loose 50.6%; 0 empty).',
  },
  'gemini-3.5-flash-lite::ifbenchFast': {
    id: 'etienne-gemini-ifbench-35flashlite-minimal',
    note: 'thinking_level="minimal" (0 thought toks/prompt — true 0-thought baseline, closest apples-to-apples comparison to non-reasoning on-device models; strict 43.7%, inst loose 52.0%; 0 empty).',
  },
};

interface ModelFamilySpec {
  familyId: string;
  label: string;
  logoUrl?: string;
  sections: ReadonlyArray<{
    sectionId: string;
    label: string;
    matchId: (id: string) => boolean;
  }>;
}

const MODEL_FAMILY_SPECS: ReadonlyArray<ModelFamilySpec> = [
  {
    familyId: 'gemma',
    label: 'Gemma',
    logoUrl: '/images/ai-logos/gemma-color.svg',
    sections: [
      {sectionId: 'gemma-4', label: 'Gemma 4', matchId: id => id.startsWith('gemma-4')},
      {sectionId: 'gemma-3n', label: 'Gemma 3n', matchId: id => id.startsWith('gemma-3n')},
      {sectionId: 'gemma-3', label: 'Gemma 3', matchId: id => id.startsWith('gemma-3-')},
      {sectionId: 'gemma-2', label: 'Gemma 2', matchId: id => id.startsWith('gemma-2')},
      {sectionId: 'gemma-1.1', label: 'Gemma 1.1', matchId: id => id.startsWith('gemma-1.1')},
      {sectionId: 'gemma-1', label: 'Gemma 1', matchId: id => id.startsWith('gemma-1-')},
    ],
  },
  {
    familyId: 'gemini',
    label: 'Gemini',
    logoUrl: '/images/ai-logos/gemini-color.svg',
    sections: [
      {sectionId: 'gemini-4', label: 'Gemini 4', matchId: id => id.startsWith('gemini-4')},
      {sectionId: 'gemini-3.8', label: 'Gemini 3.8', matchId: id => id.startsWith('gemini-3.8')},
      {sectionId: 'gemini-3.6', label: 'Gemini 3.6', matchId: id => id.startsWith('gemini-3.6')},
      {sectionId: 'gemini-3.5', label: 'Gemini 3.5', matchId: id => id.startsWith('gemini-3.5')},
      {
        sectionId: 'gemini-3',
        label: 'Gemini 3',
        matchId: id => id.startsWith('gemini-3-') || id.startsWith('gemini-3.1'),
      },
      {sectionId: 'gemini-2.5', label: 'Gemini 2.5', matchId: id => id.startsWith('gemini-2.5')},
    ],
  },
  {
    familyId: 'openai',
    label: 'OpenAI',
    logoUrl: '/images/ai-logos/openai.svg',
    sections: [
      {sectionId: 'gpt-6', label: 'GPT-6', matchId: id => id.startsWith('gpt-6')},
      {sectionId: 'gpt-5', label: 'GPT-5', matchId: id => id.startsWith('gpt-5')},
      {sectionId: 'o-series', label: 'o-Series', matchId: id => id.startsWith('openai-o')},
      {sectionId: 'gpt-oss', label: 'Open Weights', matchId: id => id.startsWith('gpt-oss')},
    ],
  },
  {
    familyId: 'qwen',
    label: 'Qwen',
    logoUrl: '/images/ai-logos/qwen-color.svg',
    sections: [
      {sectionId: 'qwen-3.8', label: 'Qwen 3.8', matchId: id => id.startsWith('qwen3.8')},
      {sectionId: 'qwen-3.7', label: 'Qwen 3.7', matchId: id => id.startsWith('qwen3.7')},
      {sectionId: 'qwen-3.5', label: 'Qwen 3.5', matchId: id => id.startsWith('qwen3.5')},
      {sectionId: 'qwen-3', label: 'Qwen 3', matchId: id => id.startsWith('qwen3-')},
    ],
  },
  {
    familyId: 'claude',
    label: 'Claude',
    logoUrl: '/images/ai-logos/claude-color.svg',
    sections: [
      {
        sectionId: 'claude-5',
        label: 'Claude 5',
        matchId: id => id.startsWith('claude-') && id.includes('-5.'),
      },
      {
        sectionId: 'claude-4',
        label: 'Claude 4',
        matchId: id => id.startsWith('claude-') && id.includes('-4.'),
      },
      {sectionId: 'claude-3.7', label: 'Claude 3.7', matchId: id => id.startsWith('claude-3.7')},
    ],
  },
  {
    familyId: 'other',
    label: 'Other',
    sections: [
      {sectionId: 'grok', label: 'xAI Grok', matchId: id => id.startsWith('grok-')},
      {sectionId: 'deepseek', label: 'DeepSeek', matchId: id => id.startsWith('deepseek-')},
      {sectionId: 'nvidia', label: 'NVIDIA Nemotron', matchId: id => id.startsWith('nemotron-')},
      {
        sectionId: 'meta',
        label: 'Meta',
        matchId: id => id.startsWith('llama-') || id.startsWith('muse-'),
      },
      {sectionId: 'minimax', label: 'MiniMax', matchId: id => id.startsWith('minimax-')},
      {sectionId: 'zhipu', label: 'Z.ai GLM', matchId: id => id.startsWith('glm-')},
      {sectionId: 'kimi', label: 'Moonshot Kimi', matchId: id => id.startsWith('kimi-')},
      {sectionId: 'amazon', label: 'Amazon Nova', matchId: id => id.startsWith('nova-')},
      {sectionId: 'mistral', label: 'Mistral', matchId: id => id.startsWith('ministral-')},
      {sectionId: 'microsoft', label: 'Microsoft Phi', matchId: id => id.startsWith('phi-')},
      {sectionId: 'huggingface', label: 'HuggingFace', matchId: id => id.startsWith('smollm')},
    ],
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
    cols: [],
    plottedCols: [],
    rows: ['ifbench', 'ifbenchFast', 'multichallenge'],
    projectionBenchmark: 'ifbench',
    projectionTargetId: 'gemini-3.5-flash',
    pace: 'optimistic',
  };

  loadError = false;
  addPopoverOpen = false;
  openFamilyDropdownId: string | null = null;
  openTargetDropdownKey: string | null = null;
  addSearchQuery = '';
  copiedLink = false;
  hoveredDumbbellLaneKey: string | null = null;
  hoveredDumbbellPopover: DumbbellHoverPopover | null = null;
  hoveredForecastPopover: MultiForecastHoverPopover | null = null;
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
  multiForecastCards: MultiForecastCardViewModel[] = [];
  forecastMissingModels: string[] = [];

  private plottedSet = new Set<string>();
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
      this.state.plottedCols = this.state.plottedCols.filter(id => id !== modelId);
    } else {
      const wasEmpty = this.state.cols.length === 0;
      this.state.cols = [...this.state.cols, modelId];
      this.state.plottedCols = [...this.state.plottedCols, modelId];
      this.ensureVisibleRowsForModels([model], wasEmpty);
    }
    this.syncPlottedOrder();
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
      this.state.plottedCols = [...this.state.plottedCols, ...addedIds];
      const addedModels = addedIds
        .map(id => this.modelById.get(id))
        .filter((m): m is BenchmarkModel => Boolean(m));
      this.ensureVisibleRowsForModels(addedModels, wasEmpty);
    } else {
      this.state.cols = this.state.cols.filter(id => !idSet.has(id));
      this.state.plottedCols = this.state.plottedCols.filter(id => !idSet.has(id));
    }
    this.syncPlottedOrder();
    this.recomputeAll();
    this.syncUrl();
  }

  removeModel(modelId: string): void {
    this.state.cols = this.state.cols.filter(id => id !== modelId);
    this.state.plottedCols = this.state.plottedCols.filter(id => id !== modelId);
    if (this.hoveredForecastPopover?.cardId === modelId) {
      this.hoveredForecastPopover = null;
    }
    this.recomputeAll();
    this.syncUrl();
  }

  clearModelSelection(): void {
    this.state.cols = [];
    this.state.plottedCols = [];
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
    this.state.plottedCols = [...nextIds];
    this.ensureVisibleRowsForModels(addedModels, true);
    this.recomputeAll();
    this.syncUrl();
  }

  // ── Per-Column Chart Plotting Selection ─────────────────────────────────────

  isModelPlotted(modelId: string): boolean {
    return this.plottedSet.has(modelId);
  }

  get plottedModelCount(): number {
    return this.state.plottedCols.length;
  }

  get localMatrixModelCount(): number {
    return this.matrixModels.filter(m => m.deployment === 'local').length;
  }

  get isAllPlotted(): boolean {
    return this.matrixModels.length > 0 && this.plottedModelCount === this.matrixModels.length;
  }

  get isOnlyLocalPlotted(): boolean {
    const localCount = this.localMatrixModelCount;
    if (localCount === 0 || this.plottedModelCount !== localCount) {
      return false;
    }
    return this.matrixModels
      .filter(m => m.deployment === 'local')
      .every(m => this.plottedSet.has(m.id));
  }

  togglePlotModel(modelId: string): void {
    if (!this.state.cols.includes(modelId)) {
      return;
    }
    if (this.plottedSet.has(modelId)) {
      this.state.plottedCols = this.state.plottedCols.filter(id => id !== modelId);
      if (this.hoveredForecastPopover?.cardId === modelId) {
        this.hoveredForecastPopover = null;
      }
    } else {
      this.state.plottedCols = [...this.state.plottedCols, modelId];
    }
    this.syncPlottedOrder();
    this.hoveredDumbbellLaneKey = null;
    this.hoveredDumbbellPopover = null;
    this.recomputeProjections();
    this.syncUrl();
  }

  setPlottedPreset(preset: 'all' | 'local' | 'none'): void {
    if (preset === 'all') {
      this.state.plottedCols = [...this.state.cols];
    } else if (preset === 'local') {
      this.state.plottedCols = this.matrixModels
        .filter(m => m.deployment === 'local')
        .map(m => m.id);
    } else {
      this.state.plottedCols = [];
    }
    this.syncPlottedOrder();
    this.hoveredDumbbellLaneKey = null;
    this.hoveredDumbbellPopover = null;
    this.hoveredForecastPopover = null;
    this.recomputeProjections();
    this.syncUrl();
  }

  private syncPlottedOrder(): void {
    const keep = new Set(this.state.plottedCols);
    this.state.plottedCols = this.state.cols.filter(id => keep.has(id));
    this.plottedSet = new Set(this.state.plottedCols);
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
    this.syncPlottedOrder();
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
    this.syncPlottedOrder();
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
    this.state.plottedCols = [...this.state.plottedCols, modelId];
    this.syncPlottedOrder();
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

  get selectedForecastBenchmarks(): ForecastBenchmarkKey[] {
    return this.state.rows.filter(
      (r): r is ForecastBenchmarkKey =>
        r === 'ifbench' || r === 'ifbenchFast' || r === 'multichallenge'
    );
  }

  get measuredProgressHeading(): string {
    if (this.selectedBenchmarks.length === 1) {
      return `Measured Progress Over Time (${this.selectedBenchmarks[0].title})`;
    }
    return 'Measured Progress Over Time';
  }

  get forecastSectionHeading(): string {
    if (this.selectedForecastBenchmarks.length === 0) {
      return 'Verified Benchmark Curves (IFEval)';
    }
    if (this.selectedBenchmarks.length === 1) {
      return `2029 Forecast by Model (${this.selectedBenchmarks[0].title})`;
    }
    return '2029 Forecast by Model';
  }

  get forecastMissingLabel(): string {
    if (this.selectedBenchmarks.length === 1) {
      return `No ${this.selectedBenchmarks[0].title} data`;
    }
    return 'No selected benchmark data';
  }

  get hasIfevalSelected(): boolean {
    return this.state.rows.includes('ifeval');
  }

  get hasMultiChallengeSelected(): boolean {
    return this.state.rows.includes('multichallenge');
  }

  shortBenchmarkLabel(bench: BenchmarkKey): string {
    return BENCHMARK_SHORT_LABELS[bench];
  }

  targetForBenchmark(bench: ForecastBenchmarkKey): ServerTargetOption | null {
    const raw = this.dataset?.serverTargets[bench]?.find(
      t => t.id === this.state.projectionTargetId
    );
    if (!raw) {
      return null;
    }
    const cleanName =
      this.modelById.get(raw.id)?.name ?? raw.name.replace(/\s*\((Fast|Low)\)$/, '');
    return {...raw, name: cleanName};
  }

  enableForecastBenchmark(bench: ForecastBenchmarkKey): void {
    if (!this.state.rows.includes(bench)) {
      const nextSet = new Set<MatrixRowKey>([...this.state.rows, bench]);
      this.state.rows = UNIFIED_BENCHMARKS.map(r => r.key).filter(k => nextSet.has(k));
    }
    this.syncActiveForecastBenchmarkWithRows();
    this.hoveredDumbbellLaneKey = null;
    this.hoveredDumbbellPopover = null;
    this.hoveredForecastPopover = null;
    this.recomputeAll();
    this.syncUrl();
  }

  setTargetServer(targetId: string): void {
    this.state.projectionTargetId = targetId;
    this.hoveredForecastPopover = null;
    this.openTargetDropdownKey = null;
    this.recomputeProjections();
    this.syncUrl();
  }

  isTargetDropdownOpen(familyId: string): boolean {
    return this.openTargetDropdownKey === familyId;
  }

  toggleTargetDropdown(group: TargetFamilyGroupViewModel, event: MouseEvent): void {
    event.stopPropagation();
    this.addPopoverOpen = false;
    this.openFamilyDropdownId = null;
    if (group.options.length === 1) {
      this.setTargetServer(group.options[0].id);
      return;
    }
    this.openTargetDropdownKey =
      this.openTargetDropdownKey === group.familyId ? null : group.familyId;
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
    const forecastRows = this.selectedForecastBenchmarks;
    if (forecastRows.length === 0) {
      return;
    }
    this.state.projectionBenchmark = forecastRows[0];
    if (!this.dataset) {
      return;
    }
    const validIds = new Set(
      forecastRows.flatMap(b => (this.dataset!.serverTargets[b] ?? []).map(t => t.id))
    );
    if (validIds.has(this.state.projectionTargetId)) {
      return;
    }
    const preferredOrder = ['gemini-3.1-pro', 'qwen3.8-max', 'gemini-4-carbon', 'claude-opus-4.6'];
    const fallback =
      preferredOrder.find(id => validIds.has(id)) ??
      this.dataset.serverTargets[forecastRows[0]]?.[0]?.id ??
      '';
    this.state.projectionTargetId = fallback;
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

  onForecastChartMouseMove(event: MouseEvent, card: MultiForecastCardViewModel): void {
    const svg = event.currentTarget as SVGSVGElement | null;
    if (!svg) {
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
    this.hoveredForecastPopover = ForecastCalculator.evaluateMultiForecastHover(
      card,
      year,
      this.state.pace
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

    if (raw === 'Gemini API IFBench (300)') {
      const meta = GEMINI_API_IFBENCH_CITATION_META[`${model.id}::${bench}`];
      if (meta) {
        return {
          id: meta.id,
          title: 'Benchmark run by Etienne Noel',
          detail: `${GEMINI_API_IFBENCH_BASE_METHODOLOGY} ${meta.note}`,
          url: 'https://etiennenoel.com',
          urlLabel: 'etiennenoel.com',
          isAuthorRun: true,
        };
      }
      return {
        id: bench === 'ifbenchFast' ? 'etienne-gemini-ifbench-fast' : 'etienne-gemini-ifbench',
        title: 'Benchmark run by Etienne Noel',
        detail: `${GEMINI_API_IFBENCH_BASE_METHODOLOGY} Run Dec 3–4, 2026.`,
        url: 'https://etiennenoel.com',
        urlLabel: 'etiennenoel.com',
        isAuthorRun: true,
      };
    }
    if (raw === 'Local IFBench (300)') {
      return {
        id: 'etienne-ifbench',
        title: 'Benchmark run by Etienne Noel',
        detail:
          'Local BF16 300-prompt AllenAI IFBench (prompt-level loose, non-reasoning) evaluation run by Etienne Noel across Gemma 1.0–4 models (calibrated on Gemma 3 4B IT: 27.3% local vs 28.3% Artificial Analysis).',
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
      this.multiForecastCards = [];
      this.forecastMissingModels = [];
      this.forecastTargetFamilyGroups = [];
      return;
    }

    this.syncPlottedOrder();
    this.syncActiveForecastBenchmarkWithRows();

    const activeRowSet = new Set<MatrixRowKey>(this.state.rows);
    this.selectedBenchmarks = UNIFIED_BENCHMARKS.filter(b => activeRowSet.has(b.key));

    const selectedModels = this.state.plottedCols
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

    // Section 2: Unified Multi-Benchmark 2029 Forecast by Model — overlays every selected benchmark
    // on the same graph per model card in exact Matrix column order, compared against ONE single
    // chosen Target Server across all active forecast benchmarks.
    const forecastBenchmarks = this.selectedForecastBenchmarks;
    this.forecastTargetFamilyGroups =
      forecastBenchmarks.length > 0
        ? this.buildUnifiedTargetFamilyGroups(forecastBenchmarks, this.state.projectionTargetId)
        : [];

    const cards: MultiForecastCardViewModel[] = [];
    const missingNames: string[] = [];

    for (const model of selectedModels) {
      const seriesInputs: Array<{
        benchmark: BenchmarkKey;
        benchmarkLabel: string;
        benchmarkShortLabel: string;
        lineage: LineageDefinition;
        target: ServerTargetOption | null;
      }> = [];
      let foldedAnywhere = false;

      for (const bMeta of this.selectedBenchmarks) {
        if (coveredByBench.get(bMeta.key)!.has(model.name)) {
          foldedAnywhere = true;
          continue;
        }
        const lineage = this.resolveForecastLineageForModel(model.id, bMeta.key);
        if (!lineage) {
          continue;
        }
        seriesInputs.push({
          benchmark: bMeta.key,
          benchmarkLabel: bMeta.title,
          benchmarkShortLabel: BENCHMARK_SHORT_LABELS[bMeta.key],
          lineage,
          target: bMeta.key === 'ifeval' ? null : this.targetForBenchmark(bMeta.key),
        });
      }

      if (seriesInputs.length > 0) {
        cards.push(
          ForecastCalculator.buildMultiForecastCard(
            model.id,
            model.name,
            seriesInputs,
            this.state.pace
          )
        );
      } else if (!foldedAnywhere) {
        missingNames.push(model.name);
      }
    }

    this.multiForecastCards = cards;
    this.forecastMissingModels = missingNames;
  }

  private resolveForecastLineageForModel(
    modelId: string,
    bench: BenchmarkKey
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

    return MODEL_FAMILY_SPECS.map(fam => {
      const sections: ProjectionDropdownSection[] = fam.sections
        .map(sec => {
          const options: ProjectionDropdownOption[] = scoredModels
            .filter(m => sec.matchId(m.id))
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
    }).filter(f => f.totalCount > 0);
  }

  private buildUnifiedTargetFamilyGroups(
    forecastBenchmarks: ReadonlyArray<ForecastBenchmarkKey>,
    activeTargetId: string
  ): TargetFamilyGroupViewModel[] {
    if (!this.dataset || !forecastBenchmarks.length) {
      return [];
    }

    const mergedById = new Map<string, TargetFamilyOptionViewModel>();
    for (const bench of forecastBenchmarks) {
      for (const raw of this.dataset.serverTargets[bench] ?? []) {
        const existing = mergedById.get(raw.id);
        const entry: TargetBenchmarkScore = {
          benchmark: bench,
          score: raw.score,
          estimated: raw.estimated,
        };
        if (existing) {
          existing.benchmarkScores.push(entry);
        } else {
          const cleanName =
            this.modelById.get(raw.id)?.name ?? raw.name.replace(/\s*\((Fast|Low)\)$/, '');
          mergedById.set(raw.id, {
            id: raw.id,
            name: cleanName,
            score: raw.score,
            estimated: raw.estimated,
            logoUrl: this.logoForModelId(raw.id),
            releasedLabel: this.modelById.get(raw.id)?.releasedLabel,
            benchmarkScores: [entry],
          });
        }
      }
    }

    const allTargets = [...mergedById.values()];
    if (!allTargets.length) {
      return [];
    }

    const sortOptions = (opts: TargetFamilyOptionViewModel[]): TargetFamilyOptionViewModel[] =>
      [...opts].sort((a, b) => {
        if (b.benchmarkScores.length !== a.benchmarkScores.length) {
          return b.benchmarkScores.length - a.benchmarkScores.length;
        }
        return b.score - a.score;
      });

    const claimed = new Set<string>();
    const groups: TargetFamilyGroupViewModel[] = [];

    for (const fam of MODEL_FAMILY_SPECS) {
      const sections: TargetFamilySectionViewModel[] = [];
      for (const sec of fam.sections) {
        const matched = allTargets.filter(t => !claimed.has(t.id) && sec.matchId(t.id));
        if (!matched.length) {
          continue;
        }
        matched.forEach(t => claimed.add(t.id));
        sections.push({
          sectionId: sec.sectionId,
          label: sec.label,
          options: sortOptions(matched),
        });
      }

      if (sections.length === 0) {
        continue;
      }

      const options = sections.flatMap(s => s.options);
      groups.push({
        familyId: fam.familyId,
        label: fam.label,
        logoUrl: fam.logoUrl,
        activeTarget: options.find(o => o.id === activeTargetId) ?? null,
        options,
        sections,
      });
    }

    const remaining = sortOptions(allTargets.filter(t => !claimed.has(t.id)));
    if (remaining.length > 0) {
      const existingOther = groups.find(g => g.familyId === 'other');
      if (existingOther) {
        existingOther.sections.push({
          sectionId: 'other-more',
          label: 'More',
          options: remaining,
        });
        existingOther.options = [...existingOther.options, ...remaining];
        if (!existingOther.activeTarget) {
          existingOther.activeTarget = remaining.find(o => o.id === activeTargetId) ?? null;
        }
      } else {
        groups.push({
          familyId: 'other',
          label: 'Other',
          activeTarget: remaining.find(o => o.id === activeTargetId) ?? null,
          options: remaining,
          sections: [
            {
              sectionId: 'other-more',
              label: 'Other',
              options: remaining,
            },
          ],
        });
      }
    }

    return groups;
  }
}

import {Component, DOCUMENT, HostListener, Inject, OnDestroy, OnInit, PLATFORM_ID} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {Title} from '@angular/platform-browser';
import {ActivatedRoute, Router} from '@angular/router';
import {Subject, debounceTime} from 'rxjs';

import {RouteEnum} from '../../../enums/route.enum';
import {BasePage} from '../../base-page';
import {HardwareInfoService} from '../../cortex/services/hardware-info.service';
import {
  CONSUMER_TYPE_BLURBS,
  CONSUMER_TYPE_LABELS,
  CONSUMER_TYPE_ORDER,
} from './constants/consumer-types.constant';
import {
  HARDWARE_SEGMENT_BLURBS,
  HARDWARE_SEGMENT_LABELS,
  HARDWARE_SEGMENT_ORDER,
} from './constants/hardware-segments.constant';
import {
  DEFAULT_HORIZON_CLASS_BY_MODE,
  MODEL_CLASSES_BY_MODE,
  MODEL_CLASS_BY_KEY,
  MOE_MODEL_CLASS,
  PROJECTED_MODEL_CLASSES,
  TEXT_MODEL_CLASSES_WITH_MOE,
  isDerivedModelClass,
} from './constants/model-classes.constant';
import {
  DEFAULT_FLOP_PER_BYTE,
  DEFAULT_TOKENS_PER_SECOND_OF_AUDIO,
  FLOP_PER_BYTE_RANGE,
  TOKENS_PER_SECOND_RANGE,
} from './constants/speech-model.constant';
import {
  CONTEXT_STEPS,
  DEFAULT_CONTEXT_TOKENS,
  DEFAULT_KV_CACHE_QUANT,
  DEFAULT_REALISED_BANDWIDTH,
  DEFAULT_TOKEN_OVERHEAD_MS,
  DEFAULT_WEIGHT_QUANT,
  KV_CACHE_QUANT_OPTIONS,
  MATRIX_MIN_MEMORY_OPTIONS,
  REALISED_BANDWIDTH_RANGE,
  TOKEN_OVERHEAD_RANGE,
  WEIGHT_QUANT_OPTIONS,
} from './constants/throughput-model.constant';
import {BAND_EDGES_BY_MODE, DEFAULT_REFERENCE_BAND_INDEX} from './constants/speed-bands.constant';
import {TASK_COPY, TaskCopyInterface} from './constants/task-copy.constant';
import {BandConflictKindEnum} from './enums/band-conflict-kind.enum';
import {ConsumerHardwareTabEnum} from './enums/consumer-hardware-tab.enum';
import {ConsumerTypeEnum} from './enums/consumer-type.enum';
import {HardwareSegmentEnum} from './enums/hardware-segment.enum';
import {KvCacheQuantEnum} from './enums/kv-cache-quant.enum';
import {MatrixGroupingEnum} from './enums/matrix-grouping.enum';
import {ModelClassEnum} from './enums/model-class.enum';
import {SourceColumnEnum} from './enums/source-column.enum';
import {TaskModeEnum} from './enums/task-mode.enum';
import {ThroughputSourceEnum} from './enums/throughput-source.enum';
import {WeightQuantEnum} from './enums/weight-quant.enum';
import {BandConflictInterface} from './interfaces/band-conflict.interface';
import {DashboardViewStateInterface} from './interfaces/dashboard-view-state.interface';
import {HardwareDatasetInterface} from './interfaces/hardware-dataset.interface';
import {HardwareDeviceInterface} from './interfaces/hardware-device.interface';
import {LogTrendInterface} from './interfaces/log-trend.interface';
import {ModelClassInterface} from './interfaces/model-class.interface';
import {SpeedBandInterface} from './interfaces/speed-band.interface';
import {HardwareDatasetService} from './services/hardware-dataset.service';
import {BandwidthLawCalculator} from './util/bandwidth-law.calculator';
import {DashboardUrlSerialiser} from './util/dashboard-url.serialiser';
import {LogTrendCalculator} from './util/log-trend.calculator';
import {SpeedBandScale} from './util/speed-band.scale';
import {ThroughputModel} from './util/throughput-model';
import {AxisTickViewModel} from './view-models/axis-tick.view-model';
import {BandSliderViewModel} from './view-models/band-slider.view-model';
import {CategoryChipViewModel} from './view-models/category-chip.view-model';
import {EfficiencyItemViewModel} from './view-models/efficiency-item.view-model';
import {ExplorerCellViewModel} from './view-models/explorer-cell.view-model';
import {ExplorerColumnViewModel} from './view-models/explorer-column.view-model';
import {ExplorerRowViewModel} from './view-models/explorer-row.view-model';
import {HeroCellViewModel} from './view-models/hero-cell.view-model';
import {HeroRowViewModel} from './view-models/hero-row.view-model';
import {HorizonBandViewModel} from './view-models/horizon-band.view-model';
import {HorizonChartViewModel} from './view-models/horizon-chart.view-model';
import {HorizonPointViewModel} from './view-models/horizon-point.view-model';
import {HorizonSeriesViewModel} from './view-models/horizon-series.view-model';
import {HoverCardViewModel} from './view-models/hover-card.view-model';
import {
  ComparisonColumnViewModel,
  MachineVerdictCellViewModel,
  MachineVerdictViewModel,
} from './view-models/machine-verdict.view-model';
import {MatrixCellViewModel} from './view-models/matrix-cell.view-model';
import {MatrixGroupViewModel} from './view-models/matrix-group.view-model';
import {MatrixRowViewModel} from './view-models/matrix-row.view-model';
import {AudioWorkedExampleViewModel, TextWorkedExampleViewModel} from './view-models/worked-example.view-model';
import {YearTickViewModel} from './view-models/year-tick.view-model';

/** A value that is measured, modelled, out of memory, or simply absent. */
type Throughput = number | 'wont-fit' | null;

/** Slider positions run on a square-root scale, so the low end is not cramped. */
const SLIDER_POSITIONS = 1000;

/** Geometry of the Horizon chart. The right margin holds the category labels. */
const HORIZON = {width: 940, labelWidth: 52, rightMargin: 184, topMargin: 32, bottomMargin: 34, height: 430};

/** How far ahead the projection can be asked to run, in years past the last real one. */
const HORIZON_HORIZONS = [3, 5];

/** View tabs in display and keyboard-navigation order. */
const VIEW_TABS: ConsumerHardwareTabEnum[] = [
  ConsumerHardwareTabEnum.Horizon,
  ConsumerHardwareTabEnum.Matrix,
  ConsumerHardwareTabEnum.Explorer,
  ConsumerHardwareTabEnum.Notes,
];

/** Line-stacking order, fastest category first — also the colour-slot order. */
const HORIZON_CATEGORY_ORDER: ConsumerTypeEnum[] = [
  ConsumerTypeEnum.FlagshipGraphicsCard,
  ConsumerTypeEnum.MidRangeGraphicsCard,
  ConsumerTypeEnum.ProLaptop,
  ConsumerTypeEnum.AppleDesktop,
  ConsumerTypeEnum.MiniAiDesktop,
  ConsumerTypeEnum.AppleLaptop,
  ConsumerTypeEnum.MainstreamLaptop,
  ConsumerTypeEnum.DesktopCpu,
  ConsumerTypeEnum.BoardOrPhone,
];

/** The five a reader is most likely to be choosing between. */
const HORIZON_DEFAULT_CATEGORIES: ConsumerTypeEnum[] = [
  ConsumerTypeEnum.MainstreamLaptop,
  ConsumerTypeEnum.AppleLaptop,
  ConsumerTypeEnum.ProLaptop,
  ConsumerTypeEnum.MidRangeGraphicsCard,
  ConsumerTypeEnum.FlagshipGraphicsCard,
];

@Component({
  selector: 'app-consumer-hardware-analysis',
  templateUrl: './consumer-hardware-analysis.page.html',
  styleUrl: './consumer-hardware-analysis.page.scss',
  standalone: false,
  // The layout hands each page a fixed-height, overflow-hidden slot: without a
  // full-height block host, the page's own scroll container has nothing to size
  // against and the content is simply clipped.
  host: {class: 'block h-full'},
})
export class ConsumerHardwareAnalysisPage extends BasePage implements OnInit, OnDestroy {

  readonly routeEnum = RouteEnum;
  readonly tabEnum = ConsumerHardwareTabEnum;
  readonly viewTabs = VIEW_TABS;
  readonly sourceEnum = ThroughputSourceEnum;
  readonly groupingEnum = MatrixGroupingEnum;
  readonly modeEnum = TaskModeEnum;
  readonly modelClassEnum = ModelClassEnum;
  readonly kvQuantEnum = KvCacheQuantEnum;
  readonly horizonHorizons = HORIZON_HORIZONS;
  readonly projectedClasses = PROJECTED_MODEL_CLASSES;
  readonly sliderMax = SLIDER_POSITIONS;

  readonly weightQuantOptions = WEIGHT_QUANT_OPTIONS;
  readonly kvCacheQuantOptions = KV_CACHE_QUANT_OPTIONS;
  readonly matrixMinMemoryOptions = MATRIX_MIN_MEMORY_OPTIONS;

  dataset?: HardwareDatasetInterface;
  loadFailed = false;

  activeTab = ConsumerHardwareTabEnum.Horizon;

  /**
   * Which task the page describes. It is not a filter over the same numbers: transcription
   * has its own model sizes, its own arithmetic, its own unit and its own idea of fast.
   */
  mode = TaskModeEnum.Text;

  /** The five speed bands and the four edges the reader can drag. */
  readonly scale = new SpeedBandScale();

  /** Context length, precision levers, realised bandwidth and per-token overhead. */
  readonly model = new ThroughputModel();

  readonly contextSteps = CONTEXT_STEPS;
  readonly realisedRange = REALISED_BANDWIDTH_RANGE;
  readonly overheadRange = TOKEN_OVERHEAD_RANGE;
  readonly audioTokensRange = TOKENS_PER_SECOND_RANGE;
  readonly flopPerByteRange = FLOP_PER_BYTE_RANGE;
  readonly segments = HARDWARE_SEGMENT_ORDER;
  readonly segmentLabels = HARDWARE_SEGMENT_LABELS;

  advancedOpen = false;
  copiedLink = false;
  copiedCompareLink = false;

  /** Optional sparse Mixture-of-Experts column (30B total / 3B active) in Text mode. */
  showMoe = false;

  /** Fill gaps with `bandwidth × fitted slope` where the source has no figure. */
  showModelledValues = true;

  /** Hero: the year the reader is asking about, plus automated 2015→2026 timelapse. */
  year = 0;
  timelapsePlaying = false;

  /** Feature 3: collapsible "Check your machine" finder & custom spec simulator. */
  machineFinderOpen = false;
  selectedMachine = '';
  machinePickerMode: 'catalog' | 'custom' = 'catalog';
  customRamGb = 32;
  customBandwidthGbps = 256;
  customSegment = HardwareSegmentEnum.AppleSoc;
  detectedMachineName = '';
  detectedHardwareSummary = '';
  machineVerdict?: MachineVerdictViewModel;
  groupedCatalogDevices: {label: string, devices: HardwareDeviceInterface[]}[] = [];

  /** Feature 4: Matrix filters, sortable model columns, and side-by-side comparison. */
  matrixGrouping = MatrixGroupingEnum.Type;
  matrixFilter: string = 'all';
  matrixMinMemoryGb = 0;
  matrixSortColumn = 'default';
  matrixSortDirection: 1 | -1 = -1;
  matrixSearch = '';
  comparedMachines: string[] = [];
  comparisonColumns: ComparisonColumnViewModel[] = [];

  explorerSearch = '';
  sortColumn = 'bandwidth';
  sortDirection: 1 | -1 = -1;

  /** Feature 2: Horizon model size, pickable Goal band, hover-to-isolate, and projection length. */
  horizonClass = DEFAULT_HORIZON_CLASS_BY_MODE[TaskModeEnum.Text];
  goalBandIndex = DEFAULT_REFERENCE_BAND_INDEX;
  horizonYears = HORIZON_HORIZONS[HORIZON_HORIZONS.length - 1];
  horizonCategories = new Set<ConsumerTypeEnum>(HORIZON_DEFAULT_CATEGORIES);
  hoveredHorizonCategory: ConsumerTypeEnum | null = null;

  hoverCard?: HoverCardViewModel;
  private hoverPinned = false;
  private copyResetTimer?: ReturnType<typeof setTimeout>;
  private copyCompareResetTimer?: ReturnType<typeof setTimeout>;
  private timelapseTimer?: ReturnType<typeof setInterval>;
  private extensionPollTimer?: ReturnType<typeof setInterval>;
  private savedBandsByMode: Partial<Record<TaskModeEnum, {lows: number[], highs: number[]}>> = {};

  /** Coalesces URL writes: a slider drag fires input events far faster than history. */
  private readonly urlSync = new Subject<void>();

  // hero
  heroRows: HeroRowViewModel[] = [];
  yearTicks: YearTickViewModel[] = [];
  yearHint = '';
  efficiencyItems: EfficiencyItemViewModel[] = [];

  // bands
  bandSliders: BandSliderViewModel[] = [];
  bandConflicts: BandConflictInterface[] = [];
  bandConflictNote = '';

  // matrix
  matrixGroups: MatrixGroupViewModel[] = [];
  matrixChips: {key: string, label: string, count: number}[] = [];
  matrixShownCount = 0;

  // explorer
  explorerColumns: ExplorerColumnViewModel[] = [];
  explorerRows: ExplorerRowViewModel[] = [];

  // horizon
  horizonChart?: HorizonChartViewModel;
  categoryChips: CategoryChipViewModel[] = [];
  horizonHeadline = '';
  horizonNote = '';
  horizonCaveat = '';

  /** The capacity-versus-bandwidth caveat, measured rather than asserted. */
  capacityCaveat?: {
    label: string,
    fromYear: number,
    memoryFrom: number,
    memoryTo: number,
    bandwidthFrom: number,
    bandwidthTo: number,
    bandwidthPercent: string,
  };

  // how it works — live worked examples driven by the current model settings
  textWorkedExamples: TextWorkedExampleViewModel[] = [];
  audioWorkedExamples: AudioWorkedExampleViewModel[] = [];

  /** Headline numbers for the hero and footer, all derived from the dataset and the current model. */
  realisedRangeLabel = '';
  overheadRangeLabel = '';
  engineShareRangeLabel = '';
  rSquaredRangeLabel = '';
  yearRangeLabel = '';

  constructor(@Inject(DOCUMENT) document: Document,
              title: Title,
              @Inject(PLATFORM_ID) private readonly platformId: Object,
              private readonly router: Router,
              private readonly route: ActivatedRoute,
              private readonly datasetService: HardwareDatasetService,
              private readonly hardwareInfo: HardwareInfoService) {
    super(document, title);
    this.setTitle('Consumer Hardware Analysis');
  }

  override ngOnInit() {
    super.ngOnInit();

    // Read the shared view before the data lands, so the first paint is already the view
    // the link described rather than the default flashing past.
    this.applyUrlState();

    this.subscriptions.push(this.urlSync.pipe(debounceTime(200)).subscribe(() => this.writeUrlState()));

    if (isPlatformBrowser(this.platformId)) {
      this.hardwareInfo.detectExtension();
      this.startExtensionWatch();
    }

    this.subscriptions.push(this.datasetService.load().subscribe({
      next: dataset => {
        this.dataset = dataset;
        this.year = this.clampYear(this.requestedYear ?? dataset.years[dataset.years.length - 1] ?? this.currentYear);
        this.buildCatalogGroups();
        this.cleanComparedMachines();
        this.tryAutoDetectMachine();
        this.rebuildAll();
      },
      error: () => this.loadFailed = true,
    }));
  }

  override ngOnDestroy() {
    this.stopTimelapse();
    if (this.copyResetTimer) {
      clearTimeout(this.copyResetTimer);
    }
    if (this.copyCompareResetTimer) {
      clearTimeout(this.copyCompareResetTimer);
    }
    if (this.extensionPollTimer) {
      clearInterval(this.extensionPollTimer);
    }
    super.ngOnDestroy();
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.hoverCard) {
      this.hideHoverCard(true);
    } else if (this.advancedOpen) {
      this.toggleAdvanced();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event) {
    if (!this.hoverPinned) {
      return;
    }
    const target = event.target as Element | null;
    if (!target?.closest('.chw-tooltip-trigger')) {
      this.hideHoverCard(true);
    }
  }

  // ── shareable view ──────────────────────────────────────────────────────────

  /** A year asked for by the URL, held until the dataset says which years exist. */
  private requestedYear: number | null = null;

  private defaultStateFor(mode: TaskModeEnum): DashboardViewStateInterface {
    return {
      mode: TaskModeEnum.Text,
      tab: ConsumerHardwareTabEnum.Horizon,
      year: this.dataset?.years[this.dataset.years.length - 1] ?? this.currentYear,
      showModelledValues: true,
      advancedOpen: false,
      bandLows: [...BAND_EDGES_BY_MODE[mode]],
      bandHighs: [...BAND_EDGES_BY_MODE[mode]],
      contextTokens: DEFAULT_CONTEXT_TOKENS,
      weightQuant: DEFAULT_WEIGHT_QUANT,
      kvCacheQuant: DEFAULT_KV_CACHE_QUANT,
      showMoe: false,
      realisedBandwidth: this.asPercent(DEFAULT_REALISED_BANDWIDTH),
      overheadMsPerToken: {...DEFAULT_TOKEN_OVERHEAD_MS},
      tokensPerSecondOfAudio: DEFAULT_TOKENS_PER_SECOND_OF_AUDIO,
      flopPerByte: {...DEFAULT_FLOP_PER_BYTE},
      matrixGrouping: MatrixGroupingEnum.Type,
      matrixFilter: 'all',
      matrixMinMemoryGb: 0,
      matrixSortColumn: 'default',
      matrixSortDirection: -1,
      matrixSearch: '',
      comparedMachines: [],
      selectedMachine: '',
      explorerSearch: '',
      sortColumn: 'bandwidth',
      sortDirection: -1,
      horizonClass: DEFAULT_HORIZON_CLASS_BY_MODE[mode],
      goalBandIndex: DEFAULT_REFERENCE_BAND_INDEX,
      horizonYears: HORIZON_HORIZONS[HORIZON_HORIZONS.length - 1],
      horizonCategories: [...HORIZON_DEFAULT_CATEGORIES],
    };
  }

  private get defaultState(): DashboardViewStateInterface {
    return this.defaultStateFor(this.mode);
  }

  private get currentState(): DashboardViewStateInterface {
    return {
      mode: this.mode,
      tab: this.activeTab,
      year: this.year,
      showModelledValues: this.showModelledValues,
      advancedOpen: this.advancedOpen,
      bandLows: this.scale.lowEdges,
      bandHighs: this.scale.highEdges,
      contextTokens: this.model.contextTokens,
      weightQuant: this.model.weightQuant,
      kvCacheQuant: this.model.kvCacheQuant,
      showMoe: this.showMoe,
      realisedBandwidth: this.asPercent(this.model.realisedBandwidth),
      overheadMsPerToken: {...this.model.overheadMsPerToken},
      tokensPerSecondOfAudio: this.model.tokensPerSecondOfAudio,
      flopPerByte: {...this.model.flopPerByte},
      matrixGrouping: this.matrixGrouping,
      matrixFilter: this.matrixFilter,
      matrixMinMemoryGb: this.matrixMinMemoryGb,
      matrixSortColumn: this.matrixSortColumn,
      matrixSortDirection: this.matrixSortDirection,
      matrixSearch: this.matrixSearch,
      comparedMachines: [...this.comparedMachines],
      selectedMachine: this.selectedMachine,
      explorerSearch: this.explorerSearch,
      sortColumn: this.sortColumn,
      sortDirection: this.sortDirection,
      horizonClass: this.horizonClass,
      goalBandIndex: this.goalBandIndex,
      horizonYears: this.horizonYears,
      horizonCategories: [...this.horizonCategories],
    };
  }

  private applyUrlState() {
    const params: Record<string, string> = {};
    for (const key of this.route.snapshot.queryParamMap.keys) {
      params[key] = this.route.snapshot.queryParamMap.get(key) ?? '';
    }
    if (!Object.keys(params).length) {
      return;
    }

    const requestedMode = DashboardUrlSerialiser
      .fromParams(params, this.defaultStateFor(TaskModeEnum.Text)).mode;
    const state = DashboardUrlSerialiser.fromParams(params, this.defaultStateFor(requestedMode));

    this.applyMode(state.mode);

    this.activeTab = state.tab;
    this.requestedYear = state.year;
    this.showModelledValues = state.showModelledValues;
    this.advancedOpen = state.advancedOpen;
    this.scale.setEdges(state.bandLows, state.bandHighs);
    this.model.contextTokens = state.contextTokens;
    this.model.weightQuant = state.weightQuant;
    this.model.kvCacheQuant = state.kvCacheQuant;
    this.showMoe = state.showMoe;
    this.model.realisedBandwidth = this.asFraction(state.realisedBandwidth);
    this.model.overheadMsPerToken = {...state.overheadMsPerToken};
    this.model.tokensPerSecondOfAudio = state.tokensPerSecondOfAudio;
    this.model.flopPerByte = {...state.flopPerByte};
    this.matrixGrouping = state.matrixGrouping;
    this.matrixFilter = state.matrixFilter;
    this.matrixMinMemoryGb = state.matrixMinMemoryGb;
    this.matrixSortColumn = state.matrixSortColumn;
    this.matrixSortDirection = state.matrixSortDirection;
    this.matrixSearch = state.matrixSearch;
    this.comparedMachines = [...state.comparedMachines];
    this.selectedMachine = state.selectedMachine;
    if (this.selectedMachine) {
      this.machineFinderOpen = true;
    }
    this.explorerSearch = state.explorerSearch;
    this.sortColumn = state.sortColumn;
    this.sortDirection = state.sortDirection;
    this.horizonClass = state.horizonClass;
    this.goalBandIndex = state.goalBandIndex;
    this.horizonYears = state.horizonYears;
    this.horizonCategories = new Set(state.horizonCategories);

    this.settleSelectionsForMode();
  }

  private queueUrlSync() {
    this.urlSync.next();
  }

  private writeUrlState() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: DashboardUrlSerialiser.toParams(this.currentState, this.defaultState),
      replaceUrl: true,
    });
  }

  private clampYear(year: number): number {
    if (!this.dataset?.years.length) {
      return year;
    }
    const first = this.dataset.years[0];
    const last = this.dataset.years[this.dataset.years.length - 1];
    return Math.min(last, Math.max(first, Math.round(year)));
  }

  private asPercent(bySegment: Record<HardwareSegmentEnum, number>): Record<HardwareSegmentEnum, number> {
    return HARDWARE_SEGMENT_ORDER.reduce((map, segment) => {
      map[segment] = Math.round(bySegment[segment] * 100);
      return map;
    }, {} as Record<HardwareSegmentEnum, number>);
  }

  private asFraction(bySegment: Record<HardwareSegmentEnum, number>): Record<HardwareSegmentEnum, number> {
    return HARDWARE_SEGMENT_ORDER.reduce((map, segment) => {
      map[segment] = bySegment[segment] / 100;
      return map;
    }, {} as Record<HardwareSegmentEnum, number>);
  }

  // ── the task ────────────────────────────────────────────────────────────────

  /** The sizes this task is shown in, in column order. */
  get modelClasses(): ModelClassInterface[] {
    if (!this.isAudio && this.showMoe) {
      return TEXT_MODEL_CLASSES_WITH_MOE;
    }
    return MODEL_CLASSES_BY_MODE[this.mode];
  }

  get isAudio(): boolean {
    return this.mode === TaskModeEnum.Audio;
  }

  get unit(): string {
    return this.scale.unit;
  }

  get unitLong(): string {
    return this.scale.unitLong;
  }

  get taskCopy(): TaskCopyInterface {
    return TASK_COPY[this.mode];
  }

  taskCopyFor(mode: TaskModeEnum): TaskCopyInterface {
    return TASK_COPY[mode];
  }

  onModeChange(mode: TaskModeEnum) {
    if (mode === this.mode) {
      return;
    }
    this.savedBandsByMode[this.mode] = {
      lows: [...this.scale.lowEdges],
      highs: [...this.scale.highEdges],
    };
    if (!this.isAudio) {
      this.modelledValuesInText = this.showModelledValues;
    }
    this.applyMode(mode);
    const saved = this.savedBandsByMode[mode];
    if (saved) {
      this.scale.setEdges(saved.lows, saved.highs);
    }
    this.showModelledValues = this.modelledValuesInText;
    this.settleSelectionsForMode();
    this.hideHoverCard(true);
    this.rebuildAll();
    this.queueUrlSync();
  }

  private applyMode(mode: TaskModeEnum) {
    this.mode = mode;
    this.scale.useMode(mode);
  }

  private modelledValuesInText = true;

  private settleSelectionsForMode() {
    if (this.isAudio) {
      this.showModelledValues = true;
    }
    if (!this.modelClasses.some(modelClass => modelClass.key === this.horizonClass)) {
      this.horizonClass = DEFAULT_HORIZON_CLASS_BY_MODE[this.mode];
    }
    if (this.sortColumn.startsWith('class:')
      && !this.modelClasses.some(modelClass => `class:${modelClass.key}` === this.sortColumn)) {
      this.sortColumn = 'bandwidth';
      this.sortDirection = -1;
    }
    if (this.matrixSortColumn.startsWith('class:')
      && !this.modelClasses.some(modelClass => `class:${modelClass.key}` === this.matrixSortColumn)) {
      this.matrixSortColumn = 'default';
      this.matrixSortDirection = -1;
    }
    if (!this.isAudio && this.goalBandIndex < 2) {
      this.goalBandIndex = DEFAULT_REFERENCE_BAND_INDEX;
    }
  }

  // ── reader controls ─────────────────────────────────────────────────────────

  tabLabel(tab: ConsumerHardwareTabEnum): string {
    if (tab === ConsumerHardwareTabEnum.Explorer) {
      return 'Data Explorer';
    }
    return tab === ConsumerHardwareTabEnum.Notes ? 'How it works' : tab;
  }

  onTabChange(tab: ConsumerHardwareTabEnum) {
    this.activeTab = tab;
    this.hideHoverCard(true);
    this.queueUrlSync();
  }

  /** Standard ARIA tablist keyboard navigation (ArrowLeft, ArrowRight, Home, End). */
  onTabKeydown(event: KeyboardEvent, currentIndex: number) {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % this.viewTabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + this.viewTabs.length) % this.viewTabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = this.viewTabs.length - 1;
    }

    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const nextTab = this.viewTabs[nextIndex];
    this.onTabChange(nextTab);
    this.document.getElementById(`chw-tab-${nextTab}`)?.focus();
  }

  async copyShareableLink(forCompare = false) {
    if (!isPlatformBrowser(this.platformId) || !this.window) {
      return;
    }
    this.writeUrlState();
    const tree = this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: DashboardUrlSerialiser.toParams(this.currentState, this.defaultState),
    });
    const url = `${this.window.location.origin}${this.router.serializeUrl(tree)}`;
    try {
      await navigator.clipboard.writeText(url);
      if (forCompare) {
        this.copiedCompareLink = true;
        if (this.copyCompareResetTimer) {
          clearTimeout(this.copyCompareResetTimer);
        }
        this.copyCompareResetTimer = setTimeout(() => this.copiedCompareLink = false, 2000);
      } else {
        this.copiedLink = true;
        if (this.copyResetTimer) {
          clearTimeout(this.copyResetTimer);
        }
        this.copyResetTimer = setTimeout(() => this.copiedLink = false, 2000);
      }
    } catch {
      // Clipboard API may be blocked in non-secure contexts; the address bar is already updated.
    }
  }

  toggleAdvanced() {
    this.advancedOpen = !this.advancedOpen;
    this.queueUrlSync();
  }

  goToHowItWorks() {
    this.onTabChange(ConsumerHardwareTabEnum.Notes);
    if (isPlatformBrowser(this.platformId)) {
      setTimeout(() => this.document.getElementById('chw-panel-notes')?.scrollIntoView({behavior: 'smooth', block: 'start'}), 40);
    }
  }

  /** Feature 1: Clicking a Hero category row jumps straight to that category in Matrix. */
  jumpToCategoryInMatrix(type: ConsumerTypeEnum) {
    this.activeTab = ConsumerHardwareTabEnum.Matrix;
    this.matrixGrouping = MatrixGroupingEnum.Type;
    this.matrixFilter = type;
    this.matrixSearch = '';
    this.matrixSortColumn = 'default';
    this.matrixSortDirection = -1;
    this.hideHoverCard(true);
    this.buildMatrix();
    this.queueUrlSync();
    if (isPlatformBrowser(this.platformId)) {
      setTimeout(() => this.document.getElementById('chw-panel-matrix')?.scrollIntoView({behavior: 'smooth', block: 'start'}), 40);
    }
  }

  /** Feature 1: Automated 2015→2026 timelapse player on the Hero timeline. */
  toggleTimelapse() {
    if (this.timelapsePlaying) {
      this.stopTimelapse();
      return;
    }
    if (!this.dataset?.years.length || !isPlatformBrowser(this.platformId)) {
      return;
    }
    if (this.year >= this.yearCeiling) {
      this.setYear(this.yearFloor, false);
    }
    this.timelapsePlaying = true;
    this.timelapseTimer = setInterval(() => {
      if (this.year >= this.yearCeiling) {
        this.stopTimelapse();
        return;
      }
      this.setYear(this.year + 1, false);
    }, 850);
  }

  stopTimelapse() {
    this.timelapsePlaying = false;
    if (this.timelapseTimer) {
      clearInterval(this.timelapseTimer);
      this.timelapseTimer = undefined;
    }
  }

  onYearInput(event: Event) {
    const value = Number.parseInt((event.target as HTMLInputElement).value, 10);
    if (!Number.isNaN(value)) {
      this.setYear(value);
    }
  }

  setYear(year: number, stopPlayback = true) {
    if (stopPlayback && this.timelapsePlaying) {
      this.stopTimelapse();
    }
    if (!this.dataset?.years.length) {
      return;
    }
    const first = this.dataset.years[0];
    const last = this.dataset.years[this.dataset.years.length - 1];
    this.year = Math.min(last, Math.max(first, Math.round(year)));
    this.buildHero();
    this.buildHorizonChart();
    this.queueUrlSync();
  }

  get yearFloor(): number {
    return this.dataset?.years[0] ?? 0;
  }

  get yearCeiling(): number {
    return this.dataset?.years[this.dataset.years.length - 1] ?? 0;
  }

  onBandEdgeInput(index: number, edge: 'low' | 'high', event: Event) {
    const position = Number.parseInt((event.target as HTMLInputElement).value, 10);
    const value = this.positionToValue(position);
    if (edge === 'low') {
      this.scale.setLow(index, value);
    } else {
      this.scale.setHigh(index, value);
    }
    this.onBandsChanged();
  }

  resetBands() {
    this.scale.reset();
    this.onBandsChanged();
  }

  reconcileBands() {
    this.scale.reconcile();
    this.onBandsChanged();
  }

  onContextStep(event: Event) {
    this.model.setContextStep(Number.parseInt((event.target as HTMLInputElement).value, 10));
    this.onModelChanged();
  }

  /** Feature 5: Weight quantisation preset (FP16..Q2). */
  onWeightQuant(quant: WeightQuantEnum) {
    if (this.model.weightQuant === quant) {
      return;
    }
    this.model.weightQuant = quant;
    this.onModelChanged();
  }

  /** Feature 5: KV-cache precision preset (FP16 or Q8). */
  onKvCacheQuant(quant: KvCacheQuantEnum) {
    if (this.model.kvCacheQuant === quant) {
      return;
    }
    this.model.kvCacheQuant = quant;
    this.onModelChanged();
  }

  /** Feature 5: Toggle optional sparse MoE 30B / 3B active column. */
  onToggleMoe(enabled: boolean) {
    if (this.showMoe === enabled) {
      return;
    }
    this.showMoe = enabled;
    this.settleSelectionsForMode();
    this.onModelChanged();
  }

  onRealisedBandwidth(segment: HardwareSegmentEnum, event: Event) {
    const percent = Number.parseFloat((event.target as HTMLInputElement).value);
    if (percent >= this.realisedRange.min && percent <= this.realisedRange.max) {
      this.model.realisedBandwidth[segment] = percent / 100;
      this.onModelChanged();
    }
  }

  onTokenOverhead(segment: HardwareSegmentEnum, event: Event) {
    const milliseconds = Number.parseFloat((event.target as HTMLInputElement).value);
    if (milliseconds >= this.overheadRange.min && milliseconds <= this.overheadRange.max) {
      this.model.overheadMsPerToken[segment] = milliseconds;
      this.onModelChanged();
    }
  }

  onAudioTokens(event: Event) {
    const tokens = Number.parseFloat((event.target as HTMLInputElement).value);
    if (tokens >= this.audioTokensRange.min && tokens <= this.audioTokensRange.max) {
      this.model.tokensPerSecondOfAudio = tokens;
      this.onModelChanged();
    }
  }

  onFlopPerByte(segment: HardwareSegmentEnum, event: Event) {
    const flopPerByte = Number.parseFloat((event.target as HTMLInputElement).value);
    if (flopPerByte >= this.flopPerByteRange.min && flopPerByte <= this.flopPerByteRange.max) {
      this.model.flopPerByte[segment] = flopPerByte;
      this.onModelChanged();
    }
  }

  resetModel() {
    this.model.reset();
    this.showMoe = false;
    this.settleSelectionsForMode();
    this.onModelChanged();
  }

  private onModelChanged() {
    this.onBandsChanged();
  }

  onModelledToggle(event: Event) {
    this.showModelledValues = (event.target as HTMLInputElement).checked;
    this.buildHero();
    this.buildMachineVerdict();
    this.buildMatrix();
    this.buildExplorer();
    this.buildHorizonChart();
    this.queueUrlSync();
  }

  // ── Feature 2: Horizon controls ─────────────────────────────────────────────

  get goalBandOptions(): {index: number, label: string}[] {
    const indices = this.isAudio ? [1, 2, 3, 4] : [2, 3, 4];
    return indices.map(index => {
      const band = this.scale.bandAt(index);
      const name = band.name === 'readable' ? 'Reading pace' : band.name.charAt(0).toUpperCase() + band.name.slice(1);
      return {
        index,
        label: `${name} (${this.withUnit(`${SpeedBandScale.format(band.low)}+`)})`,
      };
    });
  }

  onGoalBandChange(event: Event) {
    const parsed = Number.parseInt((event.target as HTMLSelectElement).value, 10);
    if (parsed >= 1 && parsed <= this.scale.topIndex) {
      this.goalBandIndex = parsed;
      this.buildHorizonChart();
      this.queueUrlSync();
    }
  }

  setHoveredHorizonCategory(type: ConsumerTypeEnum | null) {
    this.hoveredHorizonCategory = type;
  }

  onHorizonYearClick(year: number) {
    if (year < this.firstMeasuredYear || year > this.lastMeasuredYear) {
      return;
    }
    this.setYear(year);
  }

  onHorizonClass(modelClass: ModelClassEnum) {
    this.horizonClass = modelClass;
    this.buildHorizonChart();
    this.queueUrlSync();
  }

  onHorizonYears(years: number) {
    this.horizonYears = years;
    this.buildHorizonChart();
    this.queueUrlSync();
  }

  toggleCategory(type: ConsumerTypeEnum) {
    if (this.horizonCategories.has(type)) {
      this.horizonCategories.delete(type);
      if (this.hoveredHorizonCategory === type) {
        this.hoveredHorizonCategory = null;
      }
    } else {
      this.horizonCategories.add(type);
    }
    this.buildHorizonChart();
    this.queueUrlSync();
  }

  showAllCategories() {
    this.horizonCategories = new Set(HORIZON_CATEGORY_ORDER);
    this.buildHorizonChart();
    this.queueUrlSync();
  }

  clearCategories() {
    this.horizonCategories = new Set();
    this.hoveredHorizonCategory = null;
    this.buildHorizonChart();
    this.queueUrlSync();
  }

  resetCategories() {
    this.horizonCategories = new Set(HORIZON_DEFAULT_CATEGORIES);
    this.hoveredHorizonCategory = null;
    this.buildHorizonChart();
    this.queueUrlSync();
  }

  // ── Feature 3: "Check your machine" controls ───────────────────────────────

  toggleMachineFinder() {
    this.machineFinderOpen = !this.machineFinderOpen;
    if (this.machineFinderOpen && !this.machineVerdict) {
      this.buildMachineVerdict();
    }
  }

  onSelectCatalogMachine(event: Event) {
    const name = (event.target as HTMLSelectElement).value;
    this.machinePickerMode = 'catalog';
    this.selectedMachine = name;
    this.buildMachineVerdict();
    this.queueUrlSync();
  }

  onCustomRamInput(event: Event) {
    const value = Number.parseFloat((event.target as HTMLInputElement).value);
    if (Number.isFinite(value) && value >= 1 && value <= 2048) {
      this.customRamGb = value;
      if (this.machinePickerMode === 'custom') {
        this.buildMachineVerdict();
      }
    }
  }

  onCustomBandwidthInput(event: Event) {
    const value = Number.parseFloat((event.target as HTMLInputElement).value);
    if (Number.isFinite(value) && value >= 5 && value <= 10000) {
      this.customBandwidthGbps = value;
      if (this.machinePickerMode === 'custom') {
        this.buildMachineVerdict();
      }
    }
  }

  onCustomSegmentChange(event: Event) {
    const value = (event.target as HTMLSelectElement).value as HardwareSegmentEnum;
    if (Object.values(HardwareSegmentEnum).includes(value)) {
      this.customSegment = value;
      if (this.machinePickerMode === 'custom') {
        this.buildMachineVerdict();
      }
    }
  }

  applyCustomMachine() {
    this.machinePickerMode = 'custom';
    this.buildMachineVerdict();
  }

  useCatalogMachine() {
    this.machinePickerMode = 'catalog';
    this.buildMachineVerdict();
  }

  private startExtensionWatch() {
    let checks = 0;
    this.extensionPollTimer = setInterval(() => {
      checks++;
      if (this.hardwareInfo.hardwareInfo?.cpu?.modelName) {
        if (this.extensionPollTimer) {
          clearInterval(this.extensionPollTimer);
          this.extensionPollTimer = undefined;
        }
        this.tryAutoDetectMachine();
      } else if (checks >= 20 && this.extensionPollTimer) {
        clearInterval(this.extensionPollTimer);
        this.extensionPollTimer = undefined;
      }
    }, 100);
  }

  private tryAutoDetectMachine() {
    if (!this.dataset || !this.hardwareInfo.hardwareInfo?.cpu?.modelName) {
      return;
    }
    const rawCpu: string = String(this.hardwareInfo.hardwareInfo.cpu.modelName);
    const ramBytes: number = Number(this.hardwareInfo.hardwareInfo.memory?.capacity ?? 0);
    const ramGb = ramBytes > 0 ? Math.round(ramBytes / (1024 * 1024 * 1024)) : null;

    const normalise = (text: string) => text
      .toLowerCase()
      .replace(/\(r\)|\(tm\)/g, '')
      .replace(/\b(apple|intel|amd|qualcomm|nvidia|processor|cpu)\b/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

    const cpuNorm = normalise(rawCpu);
    let best: HardwareDeviceInterface | undefined;
    let bestScore = 0;

    for (const device of this.dataset.devices) {
      const devNorm = normalise(device.name);
      if (devNorm.length >= 2 && cpuNorm.includes(devNorm) && devNorm.length > bestScore) {
        best = device;
        bestScore = devNorm.length;
      }
    }

    if (best) {
      this.detectedMachineName = best.name;
      this.detectedHardwareSummary = ramGb ? `${best.name} · ${ramGb} GB detected` : `${best.name} detected`;
      if (!this.selectedMachine) {
        this.selectedMachine = best.name;
      }
      this.buildMachineVerdict();
    } else if (ramGb) {
      this.detectedHardwareSummary = `${rawCpu} · ${ramGb} GB`;
      this.customRamGb = ramGb;
    }
  }

  private buildCatalogGroups() {
    if (!this.dataset) {
      return;
    }
    this.groupedCatalogDevices = CONSUMER_TYPE_ORDER
      .map(type => ({
        label: CONSUMER_TYPE_LABELS[type],
        devices: this.dataset!.devices
          .filter(device => device.consumerType === type)
          .sort((left, right) => (right.year ?? 0) - (left.year ?? 0) || (right.bandwidthGbps ?? 0) - (left.bandwidthGbps ?? 0)),
      }))
      .filter(group => group.devices.length > 0);
  }

  get effectivePreviewMachineName(): string {
    if (this.selectedMachine && this.dataset?.devices.some(d => d.name === this.selectedMachine)) {
      return this.selectedMachine;
    }
    if (this.detectedMachineName && this.dataset?.devices.some(d => d.name === this.detectedMachineName)) {
      return this.detectedMachineName;
    }
    const preferred = ['M5 Max', 'M4 Max', 'RTX 5090', 'RTX 4090'];
    for (const name of preferred) {
      if (this.dataset?.devices.some(d => d.name === name)) {
        return name;
      }
    }
    return this.dataset?.devices[0]?.name ?? '';
  }

  private buildMachineVerdict() {
    if (!this.dataset) {
      return;
    }

    const isCustom = this.machinePickerMode === 'custom';
    let device: HardwareDeviceInterface | undefined;

    if (isCustom) {
      const emptyCell = {tokensPerSecond: null, wontFit: false, sourceRange: null};
      device = {
        manufacturer: 'Custom',
        name: 'Custom machine',
        year: this.currentYear,
        minMemoryGb: this.customRamGb,
        maxMemoryGb: this.customRamGb,
        memoryType: HARDWARE_SEGMENT_LABELS[this.customSegment],
        bandwidthGbps: this.customBandwidthGbps,
        segment: this.customSegment,
        consumerType: ConsumerTypeEnum.ProLaptop,
        throughput: {
          [SourceColumnEnum.Tiny]: emptyCell,
          [SourceColumnEnum.Nano]: emptyCell,
          [SourceColumnEnum.Light]: emptyCell,
          [SourceColumnEnum.Mid]: emptyCell,
          [SourceColumnEnum.Large]: emptyCell,
          [SourceColumnEnum.Xl]: emptyCell,
        },
      };
    } else {
      const targetName = this.effectivePreviewMachineName;
      device = this.dataset.devices.find(candidate => candidate.name === targetName);
    }

    if (!device) {
      this.machineVerdict = undefined;
      return;
    }

    const activeDevice = device;
    const cells: MachineVerdictCellViewModel[] = this.modelClasses.map(modelClass => {
      const value = this.throughputFor(activeDevice, modelClass, true);
      const title = `${activeDevice.name} · ${modelClass.name} ${modelClass.sizeLabel}`;

      if (value === 'wont-fit') {
        return {
          key: modelClass.key,
          name: modelClass.name,
          sizeLabel: modelClass.sizeLabel,
          capabilityLabel: modelClass.capabilityLabel ?? '',
          valueLabel: 'won\u2019t fit',
          shortDisplay: `needs ${this.formatRate(this.model.memoryNeededGb(modelClass))} GB`,
          rampStep: null,
          modelled: false,
          wontFit: true,
          isMoe: modelClass.key === ModelClassEnum.Moe30B,
          tooltipTitle: title,
          tooltipLines: [
            `${this.formatRate(this.model.memoryNeededGb(modelClass))} GB needed at ${this.model.weightQuantLabel} / ${this.model.contextLabel} context`,
            activeDevice.maxMemoryGb !== null
              ? `${this.formatNumber(activeDevice.maxMemoryGb)} GB available`
              : 'not enough memory',
          ],
        };
      }

      if (value === null) {
        return {
          key: modelClass.key,
          name: modelClass.name,
          sizeLabel: modelClass.sizeLabel,
          capabilityLabel: modelClass.capabilityLabel ?? '',
          valueLabel: '—',
          shortDisplay: 'engine-bound',
          rampStep: null,
          modelled: false,
          wontFit: false,
          isMoe: modelClass.key === ModelClassEnum.Moe30B,
          tooltipTitle: title,
          tooltipLines: ['Sub-billion models are engine-bound, not bandwidth-bound, so they are only reported when measured.'],
        };
      }

      const band = this.scale.bandFor(value);
      const measured = !isCustom && this.isMeasured(activeDevice, modelClass);
      const scaled = !isCustom && this.isScaledFromBucket(activeDevice, modelClass);

      return {
        key: modelClass.key,
        name: modelClass.name,
        sizeLabel: modelClass.sizeLabel,
        capabilityLabel: modelClass.capabilityLabel ?? '',
        valueLabel: this.isAudio ? this.formatValue(value) : this.formatRate(value),
        shortDisplay: this.shortBandLabel(band.name),
        rampStep: band.index,
        modelled: !measured,
        wontFit: false,
        isMoe: modelClass.key === ModelClassEnum.Moe30B,
        tooltipTitle: title,
        tooltipLines: [
          `${this.formatValue(value)} — ${band.name} (${this.withUnit(band.rangeLabel)})`,
          ...this.costBreakdownLines(activeDevice, modelClass, measured, scaled),
        ],
      };
    });

    // Plain-English headline summarising largest comfortable model + largest fitting model.
    const denseClasses = this.modelClasses.filter(c => c.key !== ModelClassEnum.Moe30B);
    const evalPairs = denseClasses.map(c => ({
      modelClass: c,
      value: this.throughputFor(activeDevice, c, true),
    }));
    const numericPairs = evalPairs.filter((p): p is {modelClass: ModelClassInterface, value: number} => typeof p.value === 'number');
    const comfortable = [...numericPairs].reverse().find(p => this.scale.bandFor(p.value).index >= 3);
    const readable = [...numericPairs].reverse().find(p => this.scale.bandFor(p.value).index >= 2);
    const largestFit = [...numericPairs].reverse()[0];
    const firstWontFit = evalPairs.find(p => p.value === 'wont-fit');

    let headlinePrefix = '';
    let headlineHighlight = '';
    let headlineSuffix = '';

    if (this.isAudio) {
      const target = comfortable ?? readable ?? largestFit;
      if (target) {
        headlinePrefix = 'Transcribes up to ';
        headlineHighlight = `${target.modelClass.name} (${target.modelClass.sizeLabel}) at ${this.formatValue(target.value)} realtime`;
        headlineSuffix = '.';
      } else {
        headlinePrefix = 'No transcription size ';
        headlineHighlight = 'fits within current specs';
        headlineSuffix = '.';
      }
    } else if (comfortable) {
      const bandWord = this.scale.bandFor(comfortable.value).index === 4 ? 'instantly' : 'conversationally';
      headlinePrefix = 'Runs up to ';
      headlineHighlight = `${comfortable.modelClass.name} (${comfortable.modelClass.sizeLabel}) ${bandWord}`;
      if (largestFit && largestFit.modelClass.key !== comfortable.modelClass.key) {
        headlineSuffix = ` (${this.formatValue(comfortable.value)}), and fits ${largestFit.modelClass.name} ${largestFit.modelClass.sizeLabel} locally.`;
      } else {
        headlineSuffix = ` (${this.formatValue(comfortable.value)}).`;
      }
    } else if (readable) {
      headlinePrefix = 'Best at reading pace up to ';
      headlineHighlight = `${readable.modelClass.name} (${readable.modelClass.sizeLabel})`;
      headlineSuffix = ` (${this.formatValue(readable.value)}).`;
    } else if (largestFit) {
      headlinePrefix = 'Runs slowly on ';
      headlineHighlight = `${largestFit.modelClass.name} (${largestFit.modelClass.sizeLabel})`;
      headlineSuffix = ` (${this.formatValue(largestFit.value)}).`;
    } else {
      headlinePrefix = 'Limited by memory capacity — ';
      headlineHighlight = 'try Q3/Q2 quantisation or a smaller context';
      headlineSuffix = '.';
    }

    const specsSummary = [
      this.memoryLabelFor(activeDevice),
      activeDevice.bandwidthGbps !== null ? `${this.formatNumber(activeDevice.bandwidthGbps)} GB/s` : 'bus n/a',
      HARDWARE_SEGMENT_LABELS[activeDevice.segment],
    ].join(' · ');

    const overhead = this.model.overheadMsPerToken[activeDevice.segment];
    const ramClause = firstWontFit
      ? `RAM blocks ${firstWontFit.modelClass.name} ${firstWontFit.modelClass.sizeLabel} (needs ${this.formatRate(this.model.memoryNeededGb(firstWontFit.modelClass))} GB)`
      : 'fits every model size on this page';
    const bottleneckNote = this.isAudio
      ? `${specsSummary} · ${this.model.flopPerByte[activeDevice.segment]} FLOP/B encoder estimate, ${overhead} ms decoder overhead.`
      : `${specsSummary} at ${this.model.weightQuantLabel} / ${this.model.contextLabel} context · Bottleneck: ${ramClause}; ${overhead} ms/tok overhead caps 1B–4B.`;

    this.machineVerdict = {
      machineLabel: activeDevice.name,
      specsSummary,
      autoDetected: !isCustom && this.detectedMachineName === activeDevice.name,
      isCustom,
      headlinePrefix,
      headlineHighlight,
      headlineSuffix,
      bottleneckNote,
      cells,
    };
  }

  // ── Feature 4: Matrix filter, column sort & comparison controls ─────────────

  onGroupingChange(grouping: MatrixGroupingEnum) {
    this.matrixGrouping = grouping;
    this.matrixFilter = 'all';
    this.buildMatrix();
    this.queueUrlSync();
  }

  onMatrixFilter(key: string) {
    this.matrixFilter = key;
    this.buildMatrix();
    this.queueUrlSync();
  }

  onMatrixMinMemory(minGb: number) {
    this.matrixMinMemoryGb = minGb;
    this.buildMatrix();
    this.queueUrlSync();
  }

  onMatrixSortColumn(modelClass: ModelClassEnum) {
    const key = `class:${modelClass}`;
    if (this.matrixSortColumn !== key) {
      this.matrixSortColumn = key;
      this.matrixSortDirection = -1;
    } else if (this.matrixSortDirection === -1) {
      this.matrixSortDirection = 1;
    } else {
      this.matrixSortColumn = 'default';
      this.matrixSortDirection = -1;
    }
    this.buildMatrix();
    this.queueUrlSync();
  }

  resetMatrixSort() {
    this.matrixSortColumn = 'default';
    this.matrixSortDirection = -1;
    this.buildMatrix();
    this.queueUrlSync();
  }

  matrixSortDirectionFor(modelClass: ModelClassEnum): 'ascending' | 'descending' | 'none' {
    if (this.matrixSortColumn !== `class:${modelClass}`) {
      return 'none';
    }
    return this.matrixSortDirection === 1 ? 'ascending' : 'descending';
  }

  get isMatrixRanked(): boolean {
    return this.matrixSortColumn.startsWith('class:');
  }

  onMatrixSearch(event: Event) {
    this.matrixSearch = (event.target as HTMLInputElement).value;
    this.buildMatrix();
    this.queueUrlSync();
  }

  toggleCompareMachine(deviceName: string) {
    const index = this.comparedMachines.indexOf(deviceName);
    if (index >= 0) {
      this.comparedMachines = this.comparedMachines.filter(name => name !== deviceName);
    } else if (this.comparedMachines.length < 4) {
      this.comparedMachines = [...this.comparedMachines, deviceName];
    }
    this.buildMatrix();
    this.queueUrlSync();
  }

  clearComparison() {
    this.comparedMachines = [];
    this.buildMatrix();
    this.queueUrlSync();
  }

  private cleanComparedMachines() {
    if (!this.dataset || !this.comparedMachines.length) {
      return;
    }
    const validNames = new Set(this.dataset.devices.map(d => d.name));
    this.comparedMachines = this.comparedMachines.filter(name => validNames.has(name)).slice(0, 4);
  }

  // ── Explorer controls ───────────────────────────────────────────────────────

  onExplorerSearch(event: Event) {
    this.explorerSearch = (event.target as HTMLInputElement).value;
    this.buildExplorer();
    this.queueUrlSync();
  }

  sortBy(column: ExplorerColumnViewModel) {
    if (this.sortColumn === column.key) {
      this.sortDirection = this.sortDirection === 1 ? -1 : 1;
    } else {
      this.sortColumn = column.key;
      this.sortDirection = column.numeric ? -1 : 1;
    }
    this.buildExplorer();
    this.queueUrlSync();
  }

  sortDirectionFor(column: ExplorerColumnViewModel): 'ascending' | 'descending' | 'none' {
    if (this.sortColumn !== column.key) {
      return 'none';
    }
    return this.sortDirection === 1 ? 'ascending' : 'descending';
  }

  /** Rebuilds every view that reads the bands or the loss/software model, then queues the URL. */
  private onBandsChanged() {
    this.buildBandSliders();
    this.buildHeadlines();
    this.buildHero();
    this.buildMachineVerdict();
    this.buildMatrix();
    this.buildExplorer();
    this.buildHorizonChart();
    this.buildWorkedExamples();
    this.queueUrlSync();
  }

  // ── hover card ──────────────────────────────────────────────────────────────

  showHoverCard(event: Event, title: string, lines: string[], pin = false) {
    const estimatedWidth = 268;
    const estimatedHeight = 30 + lines.length * 17;

    let clientX: number;
    let clientY: number;

    if ('clientX' in event && (event as MouseEvent).clientX !== 0) {
      clientX = (event as MouseEvent).clientX + 14;
      clientY = (event as MouseEvent).clientY + 16;
    } else {
      const rect = (event.currentTarget as Element ?? event.target as Element).getBoundingClientRect();
      clientX = rect.left;
      clientY = rect.bottom + 8;
    }

    const viewportWidth = this.window?.innerWidth ?? 1280;
    const viewportHeight = this.window?.innerHeight ?? 800;

    if (clientX + estimatedWidth > viewportWidth - 8) {
      clientX = Math.max(8, viewportWidth - estimatedWidth - 8);
    }
    if (clientY + estimatedHeight > viewportHeight - 8) {
      clientY = Math.max(8, clientY - estimatedHeight - 30);
    }

    this.hoverPinned = pin;
    this.hoverCard = {x: clientX, y: clientY, title, lines};
  }

  toggleHoverCard(event: Event, title: string, lines: string[]) {
    event.stopPropagation();
    if (this.hoverPinned && this.hoverCard?.title === title) {
      this.hideHoverCard(true);
      return;
    }
    this.showHoverCard(event, title, lines, true);
  }

  hideHoverCard(force = false) {
    if (this.hoverPinned && !force) {
      return;
    }
    this.hoverPinned = false;
    this.hoverCard = undefined;
  }

  // ── formatting & shared maths ───────────────────────────────────────────────

  formatRate(value: number): string {
    return value >= 10 ? Math.round(value).toString() : value.toFixed(1);
  }

  formatNumber(value: number): string {
    return Number.isFinite(value) ? Math.round(value).toLocaleString('en-US') : '∞';
  }

  formatPercent(value: number, digits = 1): string {
    return `${(value * 100).toFixed(digits)}%`;
  }

  formatValue(value: number): string {
    return this.withUnit(this.formatRate(value));
  }

  withUnit(label: string): string {
    return this.isAudio ? `${label}${this.unit}` : `${label} ${this.unit}`;
  }

  shortBandLabel(bandName: string): string {
    switch (bandName) {
      case 'conversational':
        return 'conv.';
      case 'readable':
        return 'reading';
      case 'crawling':
        return 'crawl';
      default:
        return bandName;
    }
  }

  get bands(): SpeedBandInterface[] {
    return this.scale.bands;
  }

  get bandsFastestFirst(): SpeedBandInterface[] {
    return this.scale.bandsFastestFirst;
  }

  get referenceBand(): SpeedBandInterface {
    return this.scale.bandAt(this.goalBandIndex);
  }

  get advancedSummary(): string {
    if (this.isAudio) {
      return `bands ${this.scale.edgeSummary} · ${this.audioContextCap}-tok window`;
    }
    const parts: string[] = [this.model.weightQuantLabel];
    if (this.model.kvCacheQuant === KvCacheQuantEnum.Q8) {
      parts.push('KV Q8');
    }
    if (this.showMoe) {
      parts.push('+MoE');
    }
    parts.push(`${this.model.contextLabel} ctx`);
    return parts.join(' · ');
  }

  get chargedNote(): string {
    if (this.isAudio) {
      return `Q4 decoder · estimated compute · ${this.audioContextCap}-token window${this.model.isTuned ? ' · tuned' : ''}`;
    }
    const parts = [
      `${this.model.weightQuantLabel} weights`,
      `${this.model.kvCacheQuantLabel} KV`,
      `${this.model.contextLabel} context`,
    ];
    if (this.showMoe) {
      parts.push('+MoE 30B/3B');
    }
    if (this.model.isTuned) {
      parts.push('tuned');
    }
    return parts.join(' · ');
  }

  get audioContextCap(): number {
    return this.modelClasses[0]?.contextCapTokens ?? 0;
  }

  get contextCostHint(): string {
    if (this.model.contextTokens === 0) {
      return 'no KV cache charged — the figures as the source reports them';
    }

    const at = (key: ModelClassEnum) => this.model.contextCostPercent(MODEL_CLASS_BY_KEY[key]);

    if (this.isAudio) {
      return `capped at ${this.audioContextCap} tokens, the window these models work in — `
        + `costs ${at(ModelClassEnum.WhisperTiny)}% at Tiny, ${at(ModelClassEnum.WhisperLarge)}% at Large`;
    }

    const kvNote = this.model.kvCacheQuant === KvCacheQuantEnum.Q8 ? ' (Q8 KV halves cache traffic)' : '';
    return `costs ${at(ModelClassEnum.Nano1B)}% at 1B, ${at(ModelClassEnum.Light)}% at 8B, `
      + `${at(ModelClassEnum.Xl)}% at 70B${kvNote}`;
  }

  get contextValueLabel(): string {
    return this.model.contextTokens === 0 ? 'as published' : `${this.model.contextTokens / 1024}K tokens`;
  }

  get moeExplanationNote(): string {
    const totalGb = this.model.totalWeightsGb(MOE_MODEL_CLASS);
    const activeGb = this.model.activeWeightsGb(MOE_MODEL_CLASS);
    return `MoE 30B/3B needs ${totalGb.toFixed(1)} GB RAM to hold all experts at ${this.model.weightQuantLabel}, `
      + `but streams only ${activeGb.toFixed(1)} GB active weights per token`;
  }

  private get currentYear(): number {
    return new Date().getFullYear();
  }

  private positionToValue(position: number): number {
    return Math.round(Math.pow(position / SLIDER_POSITIONS, 2) * this.scale.sliderMax * 2) / 2;
  }

  private valueToPosition(value: number): number {
    const max = this.scale.sliderMax;
    return Math.round(Math.sqrt(Math.min(value, max) / max) * SLIDER_POSITIONS);
  }

  private throughputFor(device: HardwareDeviceInterface,
                        modelClass: ModelClassInterface,
                        allowModelled = this.showModelledValues): Throughput {
    const fitsInMemory = device.maxMemoryGb === null
      || device.maxMemoryGb >= this.model.memoryNeededGb(modelClass);

    if (!modelClass.sourceColumn) {
      if (device.bandwidthGbps === null) {
        return null;
      }
      return fitsInMemory
        ? this.adjusted(device.bandwidthGbps * this.dataset!.fits[modelClass.key].tokensPerGbps, modelClass, device)
        : 'wont-fit';
    }

    const figure = device.throughput[modelClass.sourceColumn];

    if (figure.tokensPerSecond !== null) {
      const raw = figure.tokensPerSecond * modelClass.multiplier;
      return fitsInMemory ? this.adjusted(raw, modelClass, device) : 'wont-fit';
    }

    // At Q4 (or higher precision), respect the dataset's explicit won't-fit mark.
    // At Q3/Q2, if the smaller footprint now fits in RAM, fall through to bandwidth modelling.
    if (figure.wontFit && (!fitsInMemory || (modelClass.multiplier === 1 && this.model.weightScaleFor(modelClass) >= 1))) {
      return 'wont-fit';
    }

    if (!allowModelled || !modelClass.followsBandwidthLaw || device.bandwidthGbps === null) {
      return null;
    }
    if (!fitsInMemory) {
      return 'wont-fit';
    }
    return this.adjusted(device.bandwidthGbps * this.dataset!.fits[modelClass.key].tokensPerGbps, modelClass, device);
  }

  private adjusted(tokensPerSecond: number,
                   modelClass: ModelClassInterface,
                   device: HardwareDeviceInterface): number {
    const sourceEfficiency = this.dataset!.fits[modelClass.key].bandwidthEfficiency;

    if (this.isAudio) {
      return this.model.realtimeFactor(
        tokensPerSecond, modelClass, device.segment, sourceEfficiency, device.bandwidthGbps ?? 0);
    }

    return this.model.adjust(tokensPerSecond, modelClass, device.segment, sourceEfficiency);
  }

  private isMeasured(device: HardwareDeviceInterface, modelClass: ModelClassInterface): boolean {
    return modelClass.sourceColumn !== undefined
      && modelClass.multiplier === 1
      && device.throughput[modelClass.sourceColumn].tokensPerSecond !== null;
  }

  private isScaledFromBucket(device: HardwareDeviceInterface, modelClass: ModelClassInterface): boolean {
    return modelClass.sourceColumn !== undefined
      && modelClass.multiplier !== 1
      && device.throughput[modelClass.sourceColumn].tokensPerSecond !== null;
  }

  // ── build ───────────────────────────────────────────────────────────────────

  private rebuildAll() {
    this.buildHeadlines();
    this.buildCapacityCaveat();
    this.buildBandSliders();
    this.buildHero();
    this.buildMachineVerdict();
    this.buildMatrix();
    this.buildExplorer();
    this.buildHorizonChart();
    this.buildWorkedExamples();
  }

  private buildHeadlines() {
    if (!this.dataset) {
      return;
    }

    const lawful = PROJECTED_MODEL_CLASSES.map(modelClass => this.dataset!.fits[modelClass.key]);
    const rSquaredValues = lawful
      .map(fit => fit.rSquared)
      .filter((rSquared): rSquared is number => rSquared !== null);
    this.rSquaredRangeLabel = `${Math.min(...rSquaredValues).toFixed(2)}–${Math.max(...rSquaredValues).toFixed(2)}`;

    const years = this.dataset.years;
    this.yearRangeLabel = years.length ? `${years[0]}–${years[years.length - 1]}` : '';

    const realised = HARDWARE_SEGMENT_ORDER.map(segment => this.model.realisedBandwidth[segment]);
    this.realisedRangeLabel = `${Math.round(Math.min(...realised) * 100)}–${Math.round(Math.max(...realised) * 100)}%`;

    const overheads = HARDWARE_SEGMENT_ORDER.map(segment => this.model.overheadMsPerToken[segment]);
    const minOverhead = Math.min(...overheads);
    const maxOverhead = Math.max(...overheads);
    this.overheadRangeLabel = minOverhead === maxOverhead ? `${minOverhead}` : `${minOverhead}–${maxOverhead}`;

    const shares = PROJECTED_MODEL_CLASSES.map(modelClass => {
      const perDevice = this.dataset!.devices
        .filter(device => device.bandwidthGbps !== null)
        .map(device => {
          const raw = device.bandwidthGbps as number * this.dataset!.fits[modelClass.key].tokensPerGbps;
          const streaming = this.model.streamMilliseconds(
            raw, modelClass, device.segment, this.dataset!.fits[modelClass.key].bandwidthEfficiency);
          return streaming / (streaming + this.model.overheadMsPerToken[device.segment]);
        })
        .sort((left, right) => left - right);
      return perDevice.length ? perDevice[Math.floor(perDevice.length / 2)] : 0;
    });
    this.engineShareRangeLabel = shares.length
      ? `${Math.round(shares[0] * 100)}–${Math.round(shares[shares.length - 1] * 100)}%`
      : '';

    this.efficiencyItems = HARDWARE_SEGMENT_ORDER.map(segment => {
      const label = HARDWARE_SEGMENT_LABELS[segment];
      const overhead = this.model.overheadMsPerToken[segment];
      const realisedPct = Math.round(this.model.realisedBandwidth[segment] * 100);
      if (this.isAudio) {
        const flopPerByte = this.model.flopPerByte[segment];
        return {
          name: label,
          valueLabel: `${flopPerByte} FLOP/B · ${overhead} ms`,
          tooltipTitle: label,
          tooltipLines: [
            `${flopPerByte} FLOP/B assumed for the compute-bound encoder pass`,
            `${overhead} ms per decoder token × ${this.model.tokensPerSecondOfAudio} tokens per second of audio`,
            `realises ${realisedPct}% of rated memory bandwidth`,
          ],
        };
      }
      return {
        name: label,
        valueLabel: `${overhead} ms`,
        tooltipTitle: label,
        tooltipLines: [
          `${overhead} ms per token before a single weight is read`,
          `and it realises ${realisedPct}% of its rated bandwidth`,
          'a 4B model streams in about 6 ms on a fast bus, so this overhead — not bandwidth — is what it runs into',
        ],
      };
    });
  }

  private buildWorkedExamples() {
    if (!this.dataset) {
      return;
    }

    const byName = (matcher: (device: HardwareDeviceInterface) => boolean) =>
      this.dataset!.devices.find(matcher);

    const textSpecs: {
      label: string,
      match: (d: HardwareDeviceInterface) => boolean,
      modelClass: ModelClassEnum,
      sizeShort: string,
    }[] = [
      {label: 'RTX 4090', match: d => d.name === 'RTX 4090', modelClass: ModelClassEnum.Light, sizeShort: '8B'},
      {label: 'M4 Max', match: d => d.name === 'M4 Max', modelClass: ModelClassEnum.Mid, sizeShort: '14B'},
      {
        label: 'Lunar Lake laptop',
        match: d => d.name.includes('Lunar Lake'),
        modelClass: ModelClassEnum.Nano4B,
        sizeShort: '4B',
      },
    ];

    this.textWorkedExamples = textSpecs.flatMap(spec => {
      const device = byName(spec.match);
      if (!device || device.bandwidthGbps === null) {
        return [];
      }
      const modelClass = MODEL_CLASS_BY_KEY[spec.modelClass];
      const fit = this.dataset!.fits[modelClass.key];
      const figure = modelClass.sourceColumn ? device.throughput[modelClass.sourceColumn] : null;
      const raw = figure?.tokensPerSecond !== null && figure?.tokensPerSecond !== undefined
        ? figure.tokensPerSecond * modelClass.multiplier
        : device.bandwidthGbps * fit.tokensPerGbps;
      const realised = this.model.realisedBandwidth[device.segment];
      const effectiveBw = device.bandwidthGbps * realised;
      const totalGb = this.model.activeWeightsGb(modelClass) + this.model.contextGb(modelClass);
      const streamMs = this.model.streamMilliseconds(raw, modelClass, device.segment, fit.bandwidthEfficiency);
      const overheadMs = this.model.overheadMsPerToken[device.segment];
      const tps = 1000 / (streamMs + overheadMs);

      return [{
        machine: spec.label,
        modelLabel: `${spec.sizeShort} ${this.model.weightQuantLabel}`,
        bandwidthCalc: `${this.formatNumber(device.bandwidthGbps)} × ${Math.round(realised * 100)}% = ${this.formatNumber(effectiveBw)} GB/s`,
        streamCalc: `${totalGb.toFixed(1)} GB → ${this.formatRate(streamMs)} ms`,
        overheadLabel: `${overheadMs} ms`,
        resultLabel: `${this.formatRate(tps)} tok/s`,
      }];
    });

    const audioSpecs: {
      label: string,
      match: (d: HardwareDeviceInterface) => boolean,
      modelClass: ModelClassEnum,
      modelShort: string,
      withRealtimeSuffix: boolean,
    }[] = [
      {label: 'RTX 4090', match: d => d.name === 'RTX 4090', modelClass: ModelClassEnum.WhisperLarge, modelShort: 'large-v3', withRealtimeSuffix: true},
      {label: 'M4 Max', match: d => d.name === 'M4 Max', modelClass: ModelClassEnum.WhisperLarge, modelShort: 'large-v3', withRealtimeSuffix: false},
      {label: 'Lunar Lake laptop', match: d => d.name.includes('Lunar Lake'), modelClass: ModelClassEnum.WhisperLarge, modelShort: 'large-v3', withRealtimeSuffix: false},
      {label: 'Raspberry Pi 5', match: d => d.name.startsWith('Raspberry Pi 5'), modelClass: ModelClassEnum.WhisperSmall, modelShort: 'small', withRealtimeSuffix: false},
    ];

    this.audioWorkedExamples = audioSpecs.flatMap(spec => {
      const device = byName(spec.match);
      if (!device || device.bandwidthGbps === null) {
        return [];
      }
      const modelClass = MODEL_CLASS_BY_KEY[spec.modelClass];
      const fit = this.dataset!.fits[modelClass.key];
      const raw = device.bandwidthGbps * fit.tokensPerGbps;
      const tflops = this.model.effectiveGflops(device.segment, device.bandwidthGbps) / 1000;
      const encoderMs = this.model.encoderMilliseconds(modelClass, device.segment, device.bandwidthGbps);
      const decodeTps = this.model.adjust(raw, modelClass, device.segment, fit.bandwidthEfficiency);
      const decoderMs = this.model.decoderMilliseconds(decodeTps);
      const realtime = 1000 / (encoderMs + decoderMs);

      return [{
        machine: spec.label,
        modelLabel: spec.modelShort,
        computeLabel: `${tflops >= 1 ? tflops.toFixed(1) : tflops.toFixed(2)} TFLOPS`,
        encoderLabel: `${encoderMs.toFixed(1)} ms`,
        decoderLabel: `${decoderMs.toFixed(1)} ms`,
        resultLabel: `${this.formatRate(realtime)}×${spec.withRealtimeSuffix ? ' realtime' : ''}`,
      }];
    });
  }

  // ── 1. bands ────────────────────────────────────────────────────────────────

  private buildBandSliders() {
    this.bandConflicts = this.scale.conflicts();

    this.bandSliders = this.scale.bands.map(band => {
      const conflicted = this.bandConflicts.some(conflict =>
        conflict.index === band.index || conflict.neighbourIndex === band.index);
      const highValue = band.index === this.scale.topIndex ? this.scale.sliderMax : band.high;

      return {
        index: band.index,
        name: band.name,
        rangeLabel: band.rangeLabel,
        lowPosition: this.valueToPosition(band.low),
        highPosition: this.valueToPosition(highValue),
        fillLeftPercent: this.valueToPosition(band.low) / SLIDER_POSITIONS * 100,
        fillRightPercent: 100 - this.valueToPosition(highValue) / SLIDER_POSITIONS * 100,
        lowLocked: band.index === 0,
        highLocked: band.index === this.scale.topIndex,
        conflicted,
        tooltipTitle: band.name,
        tooltipLines: [
          this.withUnit(band.rangeLabel),
          ...(band.index === 0 ? ['starts at zero — drag the right handle'] : []),
          ...(band.index === this.scale.topIndex ? ['no upper limit — drag the left handle'] : []),
        ],
      };
    });

    this.bandConflictNote = this.bandConflicts.some(conflict => conflict.kind === BandConflictKindEnum.Overlap)
      ? 'Overlaps resolve to the faster band; gaps fall to the band beneath.'
      : 'Gaps fall to the band beneath.';
  }

  // ── 2. hero: every kind of machine, as of one year ──────────────────────────

  private buildCapacityCaveat() {
    const family = (this.dataset?.devices ?? [])
      .filter(device => device.consumerType === ConsumerTypeEnum.AppleDesktop
        && device.year !== null && device.bandwidthGbps !== null && device.maxMemoryGb !== null)
      .sort((left, right) => (left.year as number) - (right.year as number));

    if (family.length < 2) {
      this.capacityCaveat = undefined;
      return;
    }

    const oldest = family[0];
    const newest = family[family.length - 1];

    this.capacityCaveat = {
      label: CONSUMER_TYPE_LABELS[ConsumerTypeEnum.AppleDesktop],
      fromYear: oldest.year as number,
      memoryFrom: Math.round(oldest.maxMemoryGb as number),
      memoryTo: Math.round(newest.maxMemoryGb as number),
      bandwidthFrom: Math.round(oldest.bandwidthGbps as number),
      bandwidthTo: Math.round(newest.bandwidthGbps as number),
      bandwidthPercent: this.formatPercent(BandwidthLawCalculator.compoundAnnualGrowth(
        oldest.bandwidthGbps as number,
        newest.bandwidthGbps as number,
        (newest.year as number) - (oldest.year as number))),
    };
  }

  private annualBuckets(): {type: ConsumerTypeEnum, year: number, devices: HardwareDeviceInterface[]}[] {
    const buckets = new Map<string, {type: ConsumerTypeEnum, year: number, devices: HardwareDeviceInterface[]}>();
    for (const device of this.dataset?.devices ?? []) {
      if (device.year === null) {
        continue;
      }
      const key = `${device.consumerType}|${device.year}`;
      if (!buckets.has(key)) {
        buckets.set(key, {type: device.consumerType, year: device.year, devices: []});
      }
      buckets.get(key)!.devices.push(device);
    }
    return [...buckets.values()];
  }

  private summariseBucket(devices: HardwareDeviceInterface[], modelClass: ModelClassInterface): {
    mean: number | null,
    values: number[],
    sources: string[],
    wontFitCount: number,
    modelledCount: number,
  } {
    const values: number[] = [];
    const sources: string[] = [];
    let wontFitCount = 0;
    let modelledCount = 0;

    for (const device of devices) {
      const value = this.throughputFor(device, modelClass);
      if (value === 'wont-fit') {
        wontFitCount++;
        continue;
      }
      if (value === null) {
        continue;
      }
      values.push(value);
      if (!this.isMeasured(device, modelClass)) {
        modelledCount++;
      }
      sources.push(`${device.name} ${this.formatValue(value)}`);
    }

    return {
      mean: values.length ? values.reduce((total, value) => total + value, 0) / values.length : null,
      values,
      sources,
      wontFitCount,
      modelledCount,
    };
  }

  private buildHero() {
    if (!this.dataset) {
      return;
    }

    const newestFirst = this.annualBuckets().sort((left, right) => right.year - left.year);
    let carriedOver = 0;
    let notYet = 0;

    this.heroRows = CONSUMER_TYPE_ORDER.map(type => {
      const eligible = newestFirst.filter(candidate => candidate.type === type && candidate.year <= this.year);
      const bucket = eligible.find(candidate =>
        this.modelClasses.some(modelClass =>
          candidate.devices.some(device => this.throughputFor(device, modelClass) !== null)))
        ?? eligible[0];
      const label = CONSUMER_TYPE_LABELS[type];

      if (!bucket) {
        notYet++;
        return {
          type,
          label,
          detail: 'none yet',
          present: false,
          cells: this.modelClasses.map(() => ({
            rampStep: null,
            display: '',
            shortDisplay: '',
            valueLabel: '',
            modelled: false,
            wontFit: false,
            tooltipTitle: label,
            tooltipLines: [`nothing of this kind in the dataset by ${this.year}`],
          })),
          tooltipTitle: label,
          tooltipLines: [CONSUMER_TYPE_BLURBS[type], `nothing of this kind by ${this.year}`],
        };
      }

      if (bucket.year < this.year) {
        carriedOver++;
      }

      return {
        type,
        label,
        detail: `${bucket.year} · ${bucket.devices.length} chip${bucket.devices.length > 1 ? 's' : ''}`,
        present: true,
        cells: this.modelClasses.map(modelClass => this.buildHeroCell(bucket, modelClass, label)),
        tooltipTitle: label,
        tooltipLines: [
          CONSUMER_TYPE_BLURBS[type],
          `newest by ${this.year}: ${bucket.year} · click row to filter Matrix`,
          ...bucket.devices.map(device => device.name),
        ],
      };
    });

    this.yearHint = [
      carriedOver ? `${carriedOver} carried over` : '',
      notYet ? `${notYet} not made yet` : '',
    ].filter(Boolean).join(' · ') || 'all current';

    this.buildYearTicks();
  }

  private buildHeroCell(bucket: {year: number, devices: HardwareDeviceInterface[]},
                        modelClass: ModelClassInterface,
                        typeLabel: string): HeroCellViewModel {
    const title = `${bucket.year} ${typeLabel} · ${modelClass.name} ${modelClass.sizeLabel}`;
    const summary = this.summariseBucket(bucket.devices, modelClass);

    if (summary.mean === null) {
      return summary.wontFitCount
        ? {
          rampStep: null,
          display: 'won\u2019t fit',
          shortDisplay: '',
          valueLabel: '',
          modelled: false,
          wontFit: true,
          tooltipTitle: title,
          tooltipLines: [`none of these ${bucket.devices.length} machines has the `
            + `${this.formatRate(this.model.memoryNeededGb(modelClass))} GB to hold it at ${this.model.weightQuantLabel} / ${this.model.contextLabel} context`],
        }
        : {
          rampStep: null,
          display: '·',
          shortDisplay: '',
          valueLabel: '',
          modelled: false,
          wontFit: false,
          tooltipTitle: title,
          tooltipLines: [
            'no figures in the source',
            ...(modelClass.followsBandwidthLaw ? [] : ['sub-billion models are never modelled']),
          ],
        };
    }

    const band = this.scale.bandFor(summary.mean);

    return {
      rampStep: band.index,
      display: band.name,
      shortDisplay: this.shortBandLabel(band.name),
      valueLabel: this.isAudio ? this.formatValue(summary.mean) : this.formatRate(summary.mean),
      modelled: summary.modelledCount === summary.values.length,
      wontFit: false,
      tooltipTitle: title,
      tooltipLines: [
        `${this.formatValue(summary.mean)} — ${band.name}`,
        ...(summary.values.length > 1
          ? [`mean of ${summary.values.length} machines (${this.formatRate(Math.min(...summary.values))}–${this.formatRate(Math.max(...summary.values))})`]
          : []),
        ...(summary.wontFitCount ? [`${summary.wontFitCount} more can't hold it at all`] : []),
        ...(summary.modelledCount ? [`${summary.modelledCount} of ${summary.values.length} not measured directly`] : []),
        summary.sources.slice(0, 4).join(' · '),
      ],
    };
  }

  private buildYearTicks() {
    if (!this.dataset?.years.length) {
      return;
    }
    const first = this.yearFloor;
    const last = this.yearCeiling;
    const span = Math.max(last - first, 1);

    this.yearTicks = this.dataset.years.map(year => ({
      year,
      offsetStyle: `calc(10px + ${((year - first) / span).toFixed(4)} * (100% - 20px))`,
      active: year === this.year,
      tooltipTitle: year.toString(),
      tooltipLines: [`${this.dataset!.devices.filter(device => device.year === year).length} machines released`],
    }));
  }

  // ── 3. matrix & side-by-side comparison ─────────────────────────────────────

  private groupKeyOf(device: HardwareDeviceInterface): string {
    return this.matrixGrouping === MatrixGroupingEnum.Type ? device.consumerType : device.segment;
  }

  private groupOrder(): string[] {
    return this.matrixGrouping === MatrixGroupingEnum.Type ? CONSUMER_TYPE_ORDER : HARDWARE_SEGMENT_ORDER;
  }

  private groupLabel(key: string): string {
    return this.matrixGrouping === MatrixGroupingEnum.Type
      ? CONSUMER_TYPE_LABELS[key as ConsumerTypeEnum]
      : HARDWARE_SEGMENT_LABELS[key as HardwareSegmentEnum];
  }

  private groupBlurb(key: string): string {
    return this.matrixGrouping === MatrixGroupingEnum.Type
      ? CONSUMER_TYPE_BLURBS[key as ConsumerTypeEnum]
      : HARDWARE_SEGMENT_BLURBS[key as HardwareSegmentEnum];
  }

  private buildMatrix() {
    if (!this.dataset) {
      return;
    }

    const query = this.matrixSearch.trim().toLowerCase();
    const widestBus = Math.max(...this.dataset.devices.map(device => device.bandwidthGbps ?? 0), 1);

    const ramFiltered = this.dataset.devices.filter(device =>
      this.matrixMinMemoryGb === 0
      || (device.maxMemoryGb !== null && device.maxMemoryGb >= this.matrixMinMemoryGb));

    const matches = ramFiltered
      .filter(device => this.matrixFilter === 'all' || this.groupKeyOf(device) === this.matrixFilter)
      .filter(device => !query || `${device.name} ${device.manufacturer} ${device.memoryType}`.toLowerCase().includes(query));

    const counts = new Map<string, number>();
    for (const device of ramFiltered) {
      const key = this.groupKeyOf(device);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    this.matrixChips = [
      {key: 'all', label: 'All', count: ramFiltered.length},
      ...this.groupOrder()
        .filter(key => counts.has(key))
        .map(key => ({key, label: this.groupLabel(key), count: counts.get(key) ?? 0})),
    ];

    if (this.matrixSortColumn.startsWith('class:')) {
      const sortKey = this.matrixSortColumn.replace('class:', '') as ModelClassEnum;
      const sortClass = MODEL_CLASS_BY_KEY[sortKey];
      const ranked = [...matches].sort((left, right) => {
        const diff = this.matrixSortDirection
          * (this.explorerRank(left, this.matrixSortColumn) - this.explorerRank(right, this.matrixSortColumn));
        return diff || (right.bandwidthGbps ?? 0) - (left.bandwidthGbps ?? 0);
      });
      this.matrixGroups = ranked.length
        ? [{
          key: 'ranked',
          label: `Ranked by ${sortClass.name} ${sortClass.sizeLabel} (${this.matrixSortDirection === -1 ? 'fastest first' : 'slowest first'})`,
          blurb: 'click column header again to flip or return to grouped view',
          rows: ranked.map(device => this.buildMatrixRow(device, widestBus)),
        }]
        : [];
    } else {
      const orderedMatches = [...matches].sort((left, right) =>
        (right.year ?? 0) - (left.year ?? 0) || (right.bandwidthGbps ?? 0) - (left.bandwidthGbps ?? 0));
      const groups = this.matrixFilter === 'all' ? this.groupOrder() : [this.matrixFilter];

      this.matrixGroups = groups
        .map(key => ({
          key,
          label: this.groupLabel(key),
          blurb: this.groupBlurb(key),
          rows: orderedMatches.filter(device => this.groupKeyOf(device) === key)
            .map(device => this.buildMatrixRow(device, widestBus)),
        }))
        .filter(group => group.rows.length > 0);
    }

    this.matrixShownCount = matches.length;
    this.buildComparison();
  }

  private buildMatrixRow(device: HardwareDeviceInterface, widestBus: number): MatrixRowViewModel {
    return {
      deviceName: device.name,
      yearLabel: device.year !== null ? device.year.toString() : 'n/a',
      bandwidthLabel: device.bandwidthGbps !== null ? `${this.formatNumber(device.bandwidthGbps)} GB/s` : 'bus n/a',
      memoryLabel: this.memoryLabelFor(device),
      bandwidthBarPercent: Math.round(100 * (device.bandwidthGbps ?? 0) / widestBus),
      selected: this.comparedMachines.includes(device.name),
      categoryLabel: CONSUMER_TYPE_LABELS[device.consumerType],
      cells: this.modelClasses.map(modelClass => this.buildMatrixCell(device, modelClass)),
      tooltipTitle: device.name,
      tooltipLines: [
        `${device.manufacturer} · ${device.year ?? 'year not listed'} · ${CONSUMER_TYPE_LABELS[device.consumerType]}`,
        `${this.memoryLabelFor(device)}${device.memoryType ? ' · ' + device.memoryType : ''}`,
        device.bandwidthGbps !== null
          ? `${this.formatNumber(device.bandwidthGbps)} GB/s of memory bandwidth`
          : 'bandwidth not listed in the source',
      ],
    };
  }

  private buildComparison() {
    if (!this.dataset || !this.comparedMachines.length) {
      this.comparisonColumns = [];
      return;
    }

    const frontierKey = this.isAudio ? ModelClassEnum.WhisperLarge : ModelClassEnum.Xl;
    const frontierClass = MODEL_CLASS_BY_KEY[frontierKey];

    this.comparisonColumns = this.comparedMachines.flatMap(name => {
      const device = this.dataset!.devices.find(candidate => candidate.name === name);
      if (!device) {
        return [];
      }

      const sizeCells = this.modelClasses.map(modelClass => {
        const value = this.throughputFor(device, modelClass);
        if (value === 'wont-fit') {
          return {
            key: modelClass.key,
            name: modelClass.name,
            sizeLabel: modelClass.sizeLabel,
            display: 'won\u2019t fit',
            valueLabel: '',
            rampStep: null,
            wontFit: true,
            modelled: false,
          };
        }
        if (value === null) {
          return {
            key: modelClass.key,
            name: modelClass.name,
            sizeLabel: modelClass.sizeLabel,
            display: 'n/a',
            valueLabel: '',
            rampStep: null,
            wontFit: false,
            modelled: false,
          };
        }
        const band = this.scale.bandFor(value);
        return {
          key: modelClass.key,
          name: modelClass.name,
          sizeLabel: modelClass.sizeLabel,
          display: this.shortBandLabel(band.name),
          valueLabel: this.formatValue(value),
          rampStep: band.index,
          wontFit: false,
          modelled: !this.isMeasured(device, modelClass),
        };
      });

      const dense = this.modelClasses.filter(c => c.key !== ModelClassEnum.Moe30B);
      const scored = dense
        .map(c => ({modelClass: c, value: this.throughputFor(device, c)}))
        .filter((item): item is {modelClass: ModelClassInterface, value: number} => typeof item.value === 'number');
      const comfortable = [...scored].reverse().find(item => this.scale.bandFor(item.value).index >= 3);
      const readable = [...scored].reverse().find(item => this.scale.bandFor(item.value).index >= 2);
      const best = comfortable ?? readable ?? scored[scored.length - 1];

      let fastestComfortableLabel = 'None in range';
      let fastestComfortableStep: number | null = null;
      if (best) {
        const band = this.scale.bandFor(best.value);
        fastestComfortableLabel = `${best.modelClass.name} ${best.modelClass.sizeLabel} · ${this.formatValue(best.value)}`;
        fastestComfortableStep = band.index;
      }

      const frontierValue = this.throughputFor(device, frontierClass);
      let frontierLabel = 'n/a';
      let frontierStep: number | null = null;
      let frontierWontFit = false;
      if (frontierValue === 'wont-fit') {
        frontierWontFit = true;
        frontierLabel = `Won\u2019t fit (needs ${this.formatRate(this.model.memoryNeededGb(frontierClass))} GB)`;
      } else if (typeof frontierValue === 'number') {
        const band = this.scale.bandFor(frontierValue);
        frontierStep = band.index;
        frontierLabel = `${this.formatValue(frontierValue)} (${this.shortBandLabel(band.name)}, fits)`;
      }

      const bw = device.bandwidthGbps ?? 0;
      const ram = device.maxMemoryGb ?? 0;
      let tradeoffNote = CONSUMER_TYPE_BLURBS[device.consumerType];
      if (!this.isAudio) {
        if (bw >= 900 && frontierWontFit) {
          tradeoffNote = 'Fastest ≤32B speed; VRAM-capped before 70B+';
        } else if (bw >= 700 && !frontierWontFit) {
          tradeoffNote = 'Huge models at high desktop speed';
        } else if (ram >= 64 && bw >= 350) {
          tradeoffNote = 'Strong 14B–32B daily driver; fits 70B+';
        } else if (ram >= 96 && bw < 350) {
          tradeoffNote = 'High capacity for large models; moderate bus';
        } else if (device.segment === HardwareSegmentEnum.CpuIntegrated) {
          tradeoffNote = `Capped by ${this.model.overheadMsPerToken[device.segment]} ms/tok overhead`;
        } else if (ram <= 16) {
          tradeoffNote = 'Best for 1B–8B local models';
        }
      }

      return [{
        deviceName: device.name,
        yearLabel: device.year !== null ? String(device.year) : 'n/a',
        categoryLabel: CONSUMER_TYPE_LABELS[device.consumerType],
        memoryAndBus: `${this.memoryLabelFor(device)} · ${device.bandwidthGbps !== null ? `${this.formatNumber(device.bandwidthGbps)} GB/s` : 'bus n/a'}`,
        fastestComfortableLabel,
        fastestComfortableStep,
        frontierLabel,
        frontierStep,
        frontierWontFit,
        tradeoffNote,
        sizeCells,
      }];
    });
  }

  private costBreakdownLines(device: HardwareDeviceInterface,
                             modelClass: ModelClassInterface,
                             measured: boolean,
                             scaled: boolean): string[] {
    if (!modelClass.followsBandwidthLaw || device.bandwidthGbps === null) {
      return [];
    }

    const fit = this.dataset!.fits[modelClass.key];
    const raw = (measured || scaled) && modelClass.sourceColumn
      ? (device.throughput[modelClass.sourceColumn].tokensPerSecond as number) * modelClass.multiplier
      : device.bandwidthGbps * fit.tokensPerGbps;
    const streaming = this.model.streamMilliseconds(raw, modelClass, device.segment, fit.bandwidthEfficiency);
    const overhead = this.model.overheadMsPerToken[device.segment];

    if (!this.isAudio) {
      return [`${this.formatRate(streaming)} ms streaming + ${overhead} ms overhead`];
    }

    const encoder = this.model.encoderMilliseconds(modelClass, device.segment, device.bandwidthGbps);
    const decoder = this.model.decoderMilliseconds(1000 / (streaming + overhead));
    return [
      `per second of audio: ${this.formatRate(encoder)} ms encoder + ${this.formatRate(decoder)} ms decoder`,
      `${this.formatRate(this.model.effectiveGflops(device.segment, device.bandwidthGbps) / 1000)} TFLOPS assumed`
        + ` (${this.model.flopPerByte[device.segment]} FLOP per byte of bandwidth)`,
    ];
  }

  private buildMatrixCell(device: HardwareDeviceInterface, modelClass: ModelClassInterface): MatrixCellViewModel {
    const title = `${device.name} · ${modelClass.name} ${modelClass.sizeLabel}`;
    const value = this.throughputFor(device, modelClass);
    const figure = modelClass.sourceColumn ? device.throughput[modelClass.sourceColumn] : null;

    if (value === 'wont-fit') {
      return {
        modelClass: modelClass.key,
        source: ThroughputSourceEnum.WontFit,
        tokensPerSecond: null,
        display: 'won’t fit',
        detail: modelClass.key === ModelClassEnum.Moe30B
          ? `needs ${this.formatRate(this.model.memoryNeededGb(modelClass))} GB`
          : '',
        rampStep: null,
        tooltipTitle: title,
        tooltipLines: [
          `${this.formatRate(this.model.memoryNeededGb(modelClass))} GB needed at ${this.model.weightQuantLabel} / ${this.model.contextLabel} context`,
          device.maxMemoryGb !== null ? `${this.formatNumber(device.maxMemoryGb)} GB available` : 'not enough memory',
        ],
      };
    }

    if (value === null) {
      return {
        modelClass: modelClass.key,
        source: ThroughputSourceEnum.Missing,
        tokensPerSecond: null,
        display: 'n/a',
        detail: '',
        rampStep: null,
        tooltipTitle: title,
        tooltipLines: [
          'no figure in the source',
          ...(modelClass.followsBandwidthLaw
            ? [this.showModelledValues ? 'and no bandwidth to model one from' : 'switch on modelled values to fill it in']
            : ['sub-billion models are engine-bound, so they are never modelled']),
        ],
      };
    }

    const band = this.scale.bandFor(value);
    const measured = this.isMeasured(device, modelClass);
    const scaled = this.isScaledFromBucket(device, modelClass);
    const fit = this.dataset!.fits[modelClass.key];

    return {
      modelClass: modelClass.key,
      source: measured ? ThroughputSourceEnum.Measured : ThroughputSourceEnum.Modelled,
      tokensPerSecond: value,
      display: this.isAudio ? this.formatValue(value) : this.formatRate(value),
      detail: this.shortBandLabel(band.name),
      rampStep: band.index,
      tooltipTitle: title,
      tooltipLines: [
        `${this.formatValue(value)} — ${band.name} (${this.withUnit(band.rangeLabel)})`,
        measured
          ? 'measured figure from the source dataset'
          : scaled
            ? `scaled from this machine's 1–4B figure (×${modelClass.multiplier})`
            : modelClass.key === ModelClassEnum.Moe30B
              ? `sparse MoE: ${this.model.totalWeightsGb(modelClass).toFixed(1)} GB resident, ${this.model.activeWeightsGb(modelClass).toFixed(1)} GB active/token`
              : this.isAudio
                ? 'modelled — nothing in the source was benchmarked on transcription'
                : `modelled: ${this.formatNumber(device.bandwidthGbps as number)} GB/s × ${fit.tokensPerGbps.toFixed(3)} tok/s per GB/s`,
        ...this.costBreakdownLines(device, modelClass, measured, scaled),
        ...(figure?.sourceRange
          ? [`source publishes a ${this.formatRate(figure.sourceRange[0])}–${this.formatRate(figure.sourceRange[1])} tok/s spread`]
          : []),
      ],
    };
  }

  private memoryLabelFor(device: HardwareDeviceInterface): string {
    if (device.maxMemoryGb === null) {
      return 'system RAM';
    }
    if (device.minMemoryGb !== null && device.minMemoryGb !== device.maxMemoryGb) {
      return `${this.formatNumber(device.minMemoryGb)}–${this.formatNumber(device.maxMemoryGb)} GB`;
    }
    return `${this.formatNumber(device.maxMemoryGb)} GB`;
  }

  // ── 4. explorer ─────────────────────────────────────────────────────────────

  private buildExplorer() {
    if (!this.dataset) {
      return;
    }

    this.explorerColumns = [
      {key: 'name', label: 'Machine', numeric: false, throughput: false},
      {key: 'manufacturer', label: 'Maker', numeric: false, throughput: false},
      {key: 'type', label: 'Kind', numeric: false, throughput: false},
      {key: 'year', label: 'Year', numeric: true, throughput: false},
      {key: 'memory', label: 'Memory GB', numeric: true, throughput: false},
      {key: 'memoryType', label: 'Memory type', numeric: false, throughput: false},
      {key: 'bandwidth', label: 'GB/s', numeric: true, throughput: false},
      ...this.modelClasses.map(modelClass => ({
        key: `class:${modelClass.key}`,
        label: `${modelClass.name} ${modelClass.sizeLabel}`,
        numeric: true,
        throughput: true,
      })),
    ];

    const query = this.explorerSearch.trim().toLowerCase();

    this.explorerRows = this.dataset.devices
      .filter(device => !query || this.explorerHaystack(device).includes(query))
      .sort((left, right) => this.compareDevices(left, right))
      .map(device => ({
        deviceName: device.name,
        cells: this.explorerColumns.map(column => this.buildExplorerCell(device, column)),
      }));
  }

  private explorerHaystack(device: HardwareDeviceInterface): string {
    return `${device.name} ${device.manufacturer} ${device.memoryType} `
      + `${CONSUMER_TYPE_LABELS[device.consumerType]} ${HARDWARE_SEGMENT_LABELS[device.segment]}`.toLowerCase();
  }

  private compareDevices(left: HardwareDeviceInterface, right: HardwareDeviceInterface): number {
    const column = this.explorerColumns.find(candidate => candidate.key === this.sortColumn);
    if (!column) {
      return 0;
    }
    if (!column.numeric) {
      return this.sortDirection * this.explorerText(left, column.key).localeCompare(this.explorerText(right, column.key));
    }
    return this.sortDirection * (this.explorerRank(left, column.key) - this.explorerRank(right, column.key));
  }

  private explorerText(device: HardwareDeviceInterface, key: string): string {
    switch (key) {
      case 'manufacturer':
        return device.manufacturer;
      case 'name':
        return device.name;
      case 'type':
        return CONSUMER_TYPE_LABELS[device.consumerType];
      case 'memoryType':
        return device.memoryType;
      default:
        return '';
    }
  }

  private explorerRank(device: HardwareDeviceInterface, key: string): number {
    if (key === 'year') {
      return device.year ?? -1;
    }
    if (key === 'memory') {
      return device.maxMemoryGb ?? -1;
    }
    if (key === 'bandwidth') {
      return device.bandwidthGbps ?? -1;
    }
    const modelClass = MODEL_CLASS_BY_KEY[key.replace('class:', '') as ModelClassEnum];
    const value = this.throughputFor(device, modelClass);
    if (typeof value === 'number') {
      return value;
    }
    return value === 'wont-fit' ? -0.5 : -1;
  }

  private buildExplorerCell(device: HardwareDeviceInterface, column: ExplorerColumnViewModel): ExplorerCellViewModel {
    if (!column.throughput) {
      let display: string;
      let muted = false;

      switch (column.key) {
        case 'year':
          display = device.year !== null ? device.year.toString() : 'n/a';
          muted = device.year === null;
          break;
        case 'memory':
          display = device.maxMemoryGb === null ? 'system' : this.memoryLabelFor(device).replace(' GB', '');
          muted = device.maxMemoryGb === null;
          break;
        case 'bandwidth':
          display = device.bandwidthGbps !== null ? this.formatNumber(device.bandwidthGbps) : 'n/a';
          muted = device.bandwidthGbps === null;
          break;
        case 'memoryType':
          display = device.memoryType || 'n/a';
          muted = !device.memoryType;
          break;
        default:
          display = this.explorerText(device, column.key);
      }

      return {columnKey: column.key, display, numeric: column.numeric, rampStep: null, muted, title: display};
    }

    const modelClass = MODEL_CLASS_BY_KEY[column.key.replace('class:', '') as ModelClassEnum];
    const value = this.throughputFor(device, modelClass);

    if (typeof value === 'number') {
      const band = this.scale.bandFor(value);
      const measured = this.isMeasured(device, modelClass);
      const scaled = this.isScaledFromBucket(device, modelClass);
      return {
        columnKey: column.key,
        display: `${this.isAudio ? this.formatValue(value) : this.formatRate(value)} · ${this.shortBandLabel(band.name)}`,
        numeric: true,
        rampStep: band.index,
        muted: false,
        modelled: !measured,
        title: `${this.formatValue(value)} — ${band.name}`
          + (measured
            ? ''
            : scaled
              ? `, scaled ×${modelClass.multiplier} from the 1–4B figure`
              : this.isAudio
                ? ', modelled from bandwidth & estimated compute'
                : ', modelled from bandwidth'),
      };
    }

    return {
      columnKey: column.key,
      display: value === 'wont-fit' ? 'won’t fit' : 'n/a',
      numeric: true,
      rampStep: null,
      muted: true,
      modelled: false,
      title: value === 'wont-fit'
        ? `${modelClass.name} is too large for this machine`
        : `the source publishes no ${modelClass.name} figure for this machine`,
    };
  }

  // ── 5. horizon: where each kind of hardware is heading ──────────────────────

  get horizonEndYear(): number {
    return this.lastMeasuredYear + this.horizonYears;
  }

  get lastMeasuredYear(): number {
    return this.dataset?.years[this.dataset.years.length - 1] ?? this.currentYear;
  }

  private get firstMeasuredYear(): number {
    return this.dataset?.years[0] ?? this.currentYear - 10;
  }

  private horizonX(year: number): number {
    const span = this.horizonEndYear - this.firstMeasuredYear;
    return HORIZON.labelWidth
      + (year - this.firstMeasuredYear) / span * (HORIZON.width - HORIZON.labelWidth - HORIZON.rightMargin);
  }

  private horizonY(value: number, low: number, high: number): number {
    const span = Math.log(high) - Math.log(low);
    return HORIZON.height - HORIZON.bottomMargin
      - (Math.log(Math.max(value, low)) - Math.log(low)) / span
      * (HORIZON.height - HORIZON.topMargin - HORIZON.bottomMargin);
  }

  private horizonSeries(): {
    type: ConsumerTypeEnum,
    label: string,
    colorSlot: number,
    years: {
      year: number,
      value: number,
      bandwidthMean: number | null,
      fixedMsMean: number,
      machineCount: number,
      spread: string,
      modelled: number,
    }[],
    trend: LogTrendInterface | null,
    wontFit: boolean,
  }[] {
    const modelClass = MODEL_CLASS_BY_KEY[this.horizonClass];
    const buckets = this.annualBuckets();

    return HORIZON_CATEGORY_ORDER.map((type, colorSlot) => {
      const years: {
        year: number,
        value: number,
        bandwidthMean: number | null,
        fixedMsMean: number,
        machineCount: number,
        spread: string,
        modelled: number,
      }[] = [];
      let sawWontFit = false;

      for (const bucket of buckets.filter(candidate => candidate.type === type).sort((left, right) => left.year - right.year)) {
        const summary = this.summariseBucket(bucket.devices, modelClass);
        if (summary.mean === null) {
          sawWontFit = sawWontFit || summary.wontFitCount > 0;
          continue;
        }
        const contributing = bucket.devices.filter(device => typeof this.throughputFor(device, modelClass) === 'number');
        const bandwidths = contributing
          .map(device => device.bandwidthGbps)
          .filter((bw): bw is number => bw !== null && bw > 0);
        const overheadMean = contributing.length
          ? contributing.reduce((total, device) => total + this.model.overheadMsPerToken[device.segment], 0) / contributing.length
          : 0;
        const fixedMsMean = this.isAudio ? this.model.tokensPerSecondOfAudio * overheadMean : overheadMean;

        years.push({
          year: bucket.year,
          value: summary.mean,
          bandwidthMean: bandwidths.length
            ? bandwidths.reduce((total, bw) => total + bw, 0) / bandwidths.length
            : null,
          fixedMsMean,
          machineCount: summary.values.length,
          spread: summary.values.length > 1
            ? `${this.formatRate(Math.min(...summary.values))}–${this.formatRate(Math.max(...summary.values))}`
            : '',
          modelled: summary.modelledCount,
        });
      }

      let trend: LogTrendInterface | null = null;
      if (years.length >= 2) {
        if (modelClass.followsBandwidthLaw) {
          const bwPoints = years
            .filter((entry): entry is typeof entry & {bandwidthMean: number} => entry.bandwidthMean !== null)
            .map(entry => ({year: entry.year, value: entry.bandwidthMean}));
          const last = years[years.length - 1];
          trend = LogTrendCalculator.fitThroughOverhead(
            bwPoints, last.value, last.fixedMsMean, Math.max(this.horizonEndYear - last.year, 1));
        } else {
          trend = LogTrendCalculator.fit(years.map(entry => ({year: entry.year, value: entry.value})));
        }
      }

      return {
        type,
        label: CONSUMER_TYPE_LABELS[type],
        colorSlot,
        years,
        trend,
        wontFit: !years.length && sawWontFit,
      };
    });
  }

  private buildHorizonChart() {
    if (!this.dataset) {
      return;
    }

    const series = this.horizonSeries();
    const endYear = this.horizonEndYear;
    const lastYear = this.lastMeasuredYear;
    const goalBand = this.referenceBand;
    const goalThreshold = goalBand.low;

    this.categoryChips = series.map(entry => ({
      type: entry.type,
      label: entry.label,
      colorSlot: entry.colorSlot,
      active: this.horizonCategories.has(entry.type),
      note: entry.wontFit ? 'won’t fit' : !entry.years.length ? 'no data' : '',
    }));

    const shown = series.filter(entry => this.horizonCategories.has(entry.type) && entry.years.length);

    const values: number[] = [];
    for (const entry of shown) {
      entry.years.forEach(year => values.push(year.value));
      if (entry.trend) {
        values.push(entry.trend.valueAt(endYear));
      }
    }
    const low = values.length
      ? Math.max(0.3, Math.min(Math.min(...values) * 0.55, goalThreshold > 0 ? goalThreshold * 0.45 : Number.POSITIVE_INFINITY))
      : 0.4;
    const high = values.length
      ? Math.min(3000, Math.max(Math.max(...values) * 1.65, goalThreshold * 1.35))
      : 1000;
    const y = (value: number) => this.horizonY(value, low, high);

    // Keep band view models populated for reference, while the SVG renders the calmer single goal zone.
    const bands: HorizonBandViewModel[] = [];
    for (const band of this.scale.bands) {
      const top = band.index === this.scale.topIndex ? high : band.high;
      const bottom = band.low || low;
      if (bottom >= high) {
        continue;
      }
      const yTop = y(Math.min(top, high));
      const yBottom = y(Math.max(bottom, low));
      if (yBottom - yTop < 1) {
        continue;
      }
      bands.push({
        y: yTop,
        height: yBottom - yTop,
        rampStep: band.index,
        name: band.name,
        showLabel: yBottom - yTop > 15,
      });
    }

    const yTicks: AxisTickViewModel[] = [0.3, 1, 3, 10, 30, 100, 300, 1000, 3000]
      .filter(value => value >= low && value <= high)
      .map(value => ({position: y(value), label: SpeedBandScale.format(value)}));

    const xTicks: (AxisTickViewModel & {year: number, emphasis: boolean, projected: boolean})[] = [];
    for (let year = this.firstMeasuredYear; year <= endYear; year++) {
      xTicks.push({
        year,
        position: this.horizonX(year),
        label: year.toString(),
        emphasis: year % 5 === 0 || year === lastYear,
        projected: year > lastYear,
      });
    }

    const modelClass = MODEL_CLASS_BY_KEY[this.horizonClass];
    const plotTop = HORIZON.topMargin;
    const plotBottom = HORIZON.height - HORIZON.bottomMargin;
    const modelledSourceText = this.isAudio
      ? 'modelled from bandwidth & estimated compute'
      : 'modelled from bandwidth';

    const drawn: HorizonSeriesViewModel[] = shown.map(entry => {
      const points: HorizonPointViewModel[] = entry.years.map(measured => ({
        year: measured.year,
        cx: this.horizonX(measured.year),
        cy: y(measured.value),
        tooltipTitle: `${measured.year} · ${entry.label}`,
        tooltipLines: [
          `${this.formatValue(measured.value)} — ${this.scale.bandFor(measured.value).name}`,
          `mean of ${measured.machineCount} machine${measured.machineCount > 1 ? 's' : ''}`
            + (measured.spread ? ` (${measured.spread})` : ''),
          ...(measured.modelled
            ? [`${measured.modelled} of ${measured.machineCount} ${modelledSourceText}`]
            : []),
          'Click dot to jump Hero grid to this year',
        ],
      }));

      const projected: string[] = [];
      let goalCrossing: {x: number, y: number, year: number} | null = null;
      const latestMeasuredValue = entry.years[entry.years.length - 1].value;

      if (entry.trend) {
        for (let year = entry.trend.lastYear; year <= endYear; year += 0.5) {
          const val = entry.trend.valueAt(year);
          projected.push(`${this.horizonX(year)},${y(Math.min(val, high * 10))}`);
        }
        if (latestMeasuredValue < goalThreshold && entry.trend.valueAt(endYear) >= goalThreshold) {
          for (let t = entry.trend.lastYear + 0.1; t <= endYear + 0.001; t += 0.1) {
            if (entry.trend.valueAt(t) >= goalThreshold) {
              goalCrossing = {
                x: this.horizonX(Math.min(t, endYear)),
                y: y(goalThreshold),
                year: Math.round(t),
              };
              break;
            }
          }
        }
      }

      const endValue = entry.trend ? entry.trend.valueAt(endYear) : latestMeasuredValue;
      const rate = entry.trend
        ? `${entry.trend.ratePerYear >= 0 ? '+' : '−'}${Math.abs(Math.round(entry.trend.ratePerYear * 100))}%/yr`
        : '';
      const anchorY = Math.max(plotTop + 4, Math.min(plotBottom - 4, y(endValue)));

      return {
        type: entry.type,
        label: entry.label,
        colorSlot: entry.colorSlot,
        measuredPoints: points.map(point => `${point.cx},${point.cy}`).join(' '),
        projectedPoints: projected.join(' '),
        points,
        labelX: HORIZON.width - HORIZON.rightMargin + 9,
        labelY: anchorY,
        anchorY,
        labelDetail: `${this.formatValue(endValue)}${rate ? ' · ' + rate : ''}`,
        goalCrossing,
      };
    });

    const minY = plotTop + 10;
    const maxY = plotBottom - 14;
    const minGap = 28;
    const ordered = [...drawn].sort((left, right) => left.labelY - right.labelY);
    if (ordered.length) {
      ordered[0].labelY = Math.max(minY, ordered[0].labelY);
      for (let index = 1; index < ordered.length; index++) {
        if (ordered[index].labelY - ordered[index - 1].labelY < minGap) {
          ordered[index].labelY = ordered[index - 1].labelY + minGap;
        }
      }
      const lastIndex = ordered.length - 1;
      if (ordered[lastIndex].labelY > maxY) {
        ordered[lastIndex].labelY = maxY;
        for (let index = lastIndex - 1; index >= 0; index--) {
          if (ordered[index + 1].labelY - ordered[index].labelY < minGap) {
            ordered[index].labelY = ordered[index + 1].labelY - minGap;
          }
        }
      }
    }

    const goalName = goalBand.name === 'readable'
      ? 'Reading pace'
      : goalBand.name.charAt(0).toUpperCase() + goalBand.name.slice(1);

    this.horizonChart = {
      width: HORIZON.width,
      height: HORIZON.height,
      plotLeft: HORIZON.labelWidth,
      plotRight: HORIZON.width - HORIZON.rightMargin,
      plotTop,
      plotBottom,
      xTicks,
      yTicks,
      bands,
      series: drawn,
      projectedX: this.horizonX(lastYear),
      projectedWidth: HORIZON.width - HORIZON.rightMargin - this.horizonX(lastYear),
      realtimeThresholdY: this.isAudio && low <= 1 && high >= 1 && goalThreshold !== 1 ? y(1) : null,
      goalThresholdY: goalThreshold >= low && goalThreshold <= high ? y(goalThreshold) : null,
      goalLabel: `${goalName} goal · ${this.withUnit(`${SpeedBandScale.format(goalThreshold)}+`)}`,
      heroYearX: this.year >= this.firstMeasuredYear && this.year <= lastYear ? this.horizonX(this.year) : null,
      heroYear: this.year,
    };

    this.buildHorizonNote(series, modelClass);
  }

  private buildHorizonNote(series: ReturnType<ConsumerHardwareAnalysisPage['horizonSeries']>,
                           modelClass: ModelClassInterface) {
    const target = this.referenceBand.low;
    const endYear = this.horizonEndYear;
    const lastYear = this.lastMeasuredYear;
    const there: string[] = [];
    const coming: string[] = [];
    const notYet: string[] = [];

    for (const entry of series.filter(candidate => this.horizonCategories.has(candidate.type))) {
      if (!entry.years.length) {
        notYet.push(entry.label);
        continue;
      }
      if (entry.years[entry.years.length - 1].value >= target) {
        there.push(entry.label);
        continue;
      }
      if (!entry.trend) {
        notYet.push(entry.label);
        continue;
      }
      let arrival: number | null = null;
      for (let year = entry.trend.lastYear + 1; year <= endYear; year++) {
        if (entry.trend.valueAt(year) >= target) {
          arrival = year;
          break;
        }
      }
      if (arrival) {
        coming.push(`${entry.label} (~${arrival})`);
      } else {
        notYet.push(entry.label);
      }
    }

    const goalPhrase = `${this.referenceBand.name} speed (${this.withUnit(`${SpeedBandScale.format(target)}+`)})`;

    if (there.length) {
      const list = there.length === 1
        ? there[0]
        : `${there.slice(0, -1).join(', ')} and ${there[there.length - 1]}`;
      this.horizonHeadline = `In ${lastYear}, ${list} already run ${modelClass.name} ${modelClass.sizeLabel} at ${goalPhrase}.`;
    } else if (coming.length) {
      this.horizonHeadline = `In ${lastYear}, no selected category reaches ${goalPhrase} on ${modelClass.name} ${modelClass.sizeLabel} yet.`;
    } else {
      this.horizonHeadline = `None of the selected categories are projected to hit ${goalPhrase} on ${modelClass.name} ${modelClass.sizeLabel} by ${endYear}.`;
    }

    this.horizonNote = [
      coming.length ? `Projected to cross by ${endYear}: ${coming.join(', ')}.` : '',
      notYet.length ? `Not by ${endYear}: ${notYet.join(', ')}.` : '',
    ].filter(Boolean).join(' ');

    this.horizonCaveat = this.isAudio
      ? 'Modelled throughout — no machine in this dataset was benchmarked on transcription, and the '
        + 'encoder half rests on a compute estimate rather than a measurement.'
      : modelClass.key === ModelClassEnum.Moe30B
        ? `Sparse MoE preset (${MOE_MODEL_CLASS.exampleName}): requires ${this.model.totalWeightsGb(MOE_MODEL_CLASS).toFixed(0)} GB RAM to load all experts, but streams ${this.model.activeWeightsGb(MOE_MODEL_CLASS).toFixed(1)} GB per token.`
        : !modelClass.followsBandwidthLaw
          ? 'Measured figures only — models this small do not follow the bandwidth law, so nothing here is modelled and the lines are sparser.'
          : isDerivedModelClass(modelClass)
            ? `Derived: the source measures the 1–4B bucket as a whole, and this size is scaled from it by weight (×${modelClass.multiplier}).`
            : '';
  }
}

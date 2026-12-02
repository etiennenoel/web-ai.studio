import {
  DEFAULT_AUDIO_BAND_EDGES,
  DEFAULT_BAND_EDGES,
  DEFAULT_REFERENCE_BAND_INDEX,
} from '../constants/speed-bands.constant';
import {DEFAULT_FLOP_PER_BYTE, DEFAULT_TOKENS_PER_SECOND_OF_AUDIO} from '../constants/speech-model.constant';
import {
  DEFAULT_CONTEXT_TOKENS,
  DEFAULT_KV_CACHE_QUANT,
  DEFAULT_REALISED_BANDWIDTH,
  DEFAULT_TOKEN_OVERHEAD_MS,
  DEFAULT_WEIGHT_QUANT,
} from '../constants/throughput-model.constant';
import {ConsumerHardwareTabEnum} from '../enums/consumer-hardware-tab.enum';
import {ConsumerTypeEnum} from '../enums/consumer-type.enum';
import {HardwareSegmentEnum} from '../enums/hardware-segment.enum';
import {KvCacheQuantEnum} from '../enums/kv-cache-quant.enum';
import {MatrixGroupingEnum} from '../enums/matrix-grouping.enum';
import {ModelClassEnum} from '../enums/model-class.enum';
import {TaskModeEnum} from '../enums/task-mode.enum';
import {WeightQuantEnum} from '../enums/weight-quant.enum';
import {DashboardViewStateInterface} from '../interfaces/dashboard-view-state.interface';
import {DashboardUrlSerialiser} from './dashboard-url.serialiser';

describe('DashboardUrlSerialiser', () => {

  const defaults: DashboardViewStateInterface = {
    mode: TaskModeEnum.Text,
    tab: ConsumerHardwareTabEnum.Horizon,
    year: 2026,
    showModelledValues: true,
    advancedOpen: false,
    bandLows: [...DEFAULT_BAND_EDGES],
    bandHighs: [...DEFAULT_BAND_EDGES],
    contextTokens: DEFAULT_CONTEXT_TOKENS,
    weightQuant: DEFAULT_WEIGHT_QUANT,
    kvCacheQuant: DEFAULT_KV_CACHE_QUANT,
    showMoe: false,
    realisedBandwidth: {
      [HardwareSegmentEnum.DiscreteGpu]: DEFAULT_REALISED_BANDWIDTH[HardwareSegmentEnum.DiscreteGpu] * 100,
      [HardwareSegmentEnum.AppleSoc]: DEFAULT_REALISED_BANDWIDTH[HardwareSegmentEnum.AppleSoc] * 100,
      [HardwareSegmentEnum.CpuIntegrated]: DEFAULT_REALISED_BANDWIDTH[HardwareSegmentEnum.CpuIntegrated] * 100,
      [HardwareSegmentEnum.Edge]: DEFAULT_REALISED_BANDWIDTH[HardwareSegmentEnum.Edge] * 100,
    },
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
    horizonClass: ModelClassEnum.Nano2B,
    goalBandIndex: DEFAULT_REFERENCE_BAND_INDEX,
    horizonYears: 5,
    horizonCategories: [
      ConsumerTypeEnum.MainstreamLaptop,
      ConsumerTypeEnum.ProLaptop,
      ConsumerTypeEnum.MidRangeGraphicsCard,
      ConsumerTypeEnum.FlagshipGraphicsCard,
    ],
  };

  /** Serialise a change, parse it back, and hand over what came out. */
  function roundTrip(change: Partial<DashboardViewStateInterface>): DashboardViewStateInterface {
    const state = {...defaults, ...change};
    return DashboardUrlSerialiser.fromParams(DashboardUrlSerialiser.toParams(state, defaults), defaults);
  }

  it('writes nothing at all for a default view', () => {
    expect(DashboardUrlSerialiser.toParams(defaults, defaults)).toEqual({});
  });

  it('reads a bare URL as the default view', () => {
    expect(DashboardUrlSerialiser.fromParams({}, defaults)).toEqual(defaults);
  });

  it('writes only what the reader changed', () => {
    const params = DashboardUrlSerialiser.toParams({...defaults, horizonClass: ModelClassEnum.Xl}, defaults);

    expect(params).toEqual({size: ModelClassEnum.Xl});
  });

  describe('round trips', () => {

    it('the tab, the year and the two toggles', () => {
      const back = roundTrip({
        tab: ConsumerHardwareTabEnum.Matrix,
        year: 2019,
        showModelledValues: false,
        advancedOpen: true,
      });

      expect(back.tab).toBe(ConsumerHardwareTabEnum.Matrix);
      expect(back.year).toBe(2019);
      expect(back.showModelledValues).toBeFalse();
      expect(back.advancedOpen).toBeTrue();
    });

    it('band edges, including half steps', () => {
      const back = roundTrip({bandLows: [8, 16.5, 30, 44], bandHighs: [8, 16.5, 30, 44]});

      expect(back.bandLows).toEqual([8, 16.5, 30, 44]);
      expect(back.bandHighs).toEqual([8, 16.5, 30, 44]);
    });

    it('a scale the reader deliberately left in conflict', () => {
      // conversational's ceiling dragged below its own floor: the shared view has to show
      // the same conflict, not a tidied-up version of it
      const back = roundTrip({bandLows: [10, 20, 35, 50], bandHighs: [10, 20, 35, 24.5]});

      expect(back.bandLows).toEqual([10, 20, 35, 50]);
      expect(back.bandHighs).toEqual([10, 20, 35, 24.5]);
    });

    it('the context window and both tunable losses', () => {
      const back = roundTrip({
        contextTokens: 16384,
        realisedBandwidth: {
          [HardwareSegmentEnum.DiscreteGpu]: 95,
          [HardwareSegmentEnum.AppleSoc]: 80,
          [HardwareSegmentEnum.CpuIntegrated]: 40,
          [HardwareSegmentEnum.Edge]: 30,
        },
        overheadMsPerToken: {
          [HardwareSegmentEnum.DiscreteGpu]: 1,
          [HardwareSegmentEnum.AppleSoc]: 12,
          [HardwareSegmentEnum.CpuIntegrated]: 60,
          [HardwareSegmentEnum.Edge]: 120,
        },
      });

      expect(back.contextTokens).toBe(16384);
      expect(back.realisedBandwidth[HardwareSegmentEnum.CpuIntegrated]).toBe(40);
      expect(back.overheadMsPerToken[HardwareSegmentEnum.Edge]).toBe(120);
    });

    it('the task, and the two figures only transcription uses', () => {
      const back = roundTrip({
        mode: TaskModeEnum.Audio,
        tokensPerSecondOfAudio: 2.5,
        flopPerByte: {
          [HardwareSegmentEnum.DiscreteGpu]: 40,
          [HardwareSegmentEnum.AppleSoc]: 12,
          [HardwareSegmentEnum.CpuIntegrated]: 3,
          [HardwareSegmentEnum.Edge]: 1.5,
        },
      });

      expect(back.mode).toBe(TaskModeEnum.Audio);
      expect(back.tokensPerSecondOfAudio).toBe(2.5);
      expect(back.flopPerByte[HardwareSegmentEnum.Edge]).toBe(1.5);
    });

    it('the matrix controls and the table sort', () => {
      const back = roundTrip({
        matrixGrouping: MatrixGroupingEnum.Family,
        matrixFilter: HardwareSegmentEnum.AppleSoc,
        matrixSearch: 'RTX',
        explorerSearch: 'LPDDR5',
        sortColumn: 'class:light',
        sortDirection: 1,
      });

      expect(back.matrixGrouping).toBe(MatrixGroupingEnum.Family);
      expect(back.matrixFilter).toBe(HardwareSegmentEnum.AppleSoc);
      expect(back.matrixSearch).toBe('RTX');
      expect(back.explorerSearch).toBe('LPDDR5');
      expect(back.sortColumn).toBe('class:light');
      expect(back.sortDirection).toBe(1);
    });

    it('the horizon selection, whatever order the categories were listed in', () => {
      const back = roundTrip({
        horizonClass: ModelClassEnum.Tiny,
        horizonYears: 3,
        horizonCategories: [
          ConsumerTypeEnum.BoardOrPhone,
          ConsumerTypeEnum.FlagshipGraphicsCard,
          ConsumerTypeEnum.AppleLaptop,
        ],
      });

      expect(back.horizonClass).toBe(ModelClassEnum.Tiny);
      expect(back.horizonYears).toBe(3);
      expect(back.horizonCategories).toEqual([
        ConsumerTypeEnum.AppleLaptop,
        ConsumerTypeEnum.FlagshipGraphicsCard,
        ConsumerTypeEnum.BoardOrPhone,
      ]);
    });

    it('an empty category selection, which is a choice and not an absence', () => {
      const params = DashboardUrlSerialiser.toParams({...defaults, horizonCategories: []}, defaults);
      expect(params['cats']).toBe('none');

      expect(DashboardUrlSerialiser.fromParams(params, defaults).horizonCategories).toEqual([]);
    });

    it('software levers, goal band, machine verdict and matrix filters/comparison', () => {
      const back = roundTrip({
        weightQuant: WeightQuantEnum.Q8,
        kvCacheQuant: KvCacheQuantEnum.Q8,
        showMoe: true,
        goalBandIndex: 4,
        selectedMachine: 'M5 Max',
        matrixMinMemoryGb: 32,
        matrixSortColumn: 'class:light',
        matrixSortDirection: 1,
        comparedMachines: ['RTX 5090', 'M5 Max', 'M5 Ultra'],
      });

      expect(back.weightQuant).toBe(WeightQuantEnum.Q8);
      expect(back.kvCacheQuant).toBe(KvCacheQuantEnum.Q8);
      expect(back.showMoe).toBeTrue();
      expect(back.goalBandIndex).toBe(4);
      expect(back.selectedMachine).toBe('M5 Max');
      expect(back.matrixMinMemoryGb).toBe(32);
      expect(back.matrixSortColumn).toBe('class:light');
      expect(back.matrixSortDirection).toBe(1);
      expect(back.comparedMachines).toEqual(['RTX 5090', 'M5 Max', 'M5 Ultra']);
    });
  });

  describe('when the task moves the baseline', () => {

    /** The defaults the page hands over once it has read the task out of the URL. */
    const audioDefaults: DashboardViewStateInterface = {
      ...defaults,
      bandLows: [...DEFAULT_AUDIO_BAND_EDGES],
      bandHighs: [...DEFAULT_AUDIO_BAND_EDGES],
      horizonClass: ModelClassEnum.WhisperSmall,
    };

    it('writes only the task when a speech view is otherwise untouched', () => {
      const params = DashboardUrlSerialiser.toParams(
        {...audioDefaults, mode: TaskModeEnum.Audio}, audioDefaults);

      expect(params).toEqual({task: TaskModeEnum.Audio});
    });

    it('reads speech band edges back against the speech defaults', () => {
      const params = DashboardUrlSerialiser.toParams(
        {...audioDefaults, mode: TaskModeEnum.Audio, bandLows: [0.5, 2, 8, 25], bandHighs: [0.5, 2, 8, 25]},
        audioDefaults);

      expect(params['bands']).toBe('0.5,2,8,25');
      expect(DashboardUrlSerialiser.fromParams(params, audioDefaults).bandLows).toEqual([0.5, 2, 8, 25]);
    });

    it('accepts a sort on a speech column', () => {
      const state = DashboardUrlSerialiser.fromParams({sort: '-class:whisper-large'}, audioDefaults);

      expect(state.sortColumn).toBe('class:whisper-large');
      expect(state.sortDirection).toBe(-1);
    });
  });

  describe('when the URL cannot be trusted', () => {

    it('falls back to the default for an unknown enum value', () => {
      const state = DashboardUrlSerialiser.fromParams(
        {view: 'wharever', size: 'gpt5', group: 'nonsense', only: 'evil'}, defaults);

      expect(state.tab).toBe(defaults.tab);
      expect(state.horizonClass).toBe(defaults.horizonClass);
      expect(state.matrixGrouping).toBe(defaults.matrixGrouping);
      expect(state.matrixFilter).toBe(defaults.matrixFilter);
    });

    it('rejects a number list of the wrong length or out of range', () => {
      expect(DashboardUrlSerialiser.fromParams({bands: '10,20'}, defaults).bandLows).toEqual(defaults.bandLows);
      expect(DashboardUrlSerialiser.fromParams({bands: '10,20,35,9999'}, defaults).bandLows).toEqual(defaults.bandLows);
      expect(DashboardUrlSerialiser.fromParams({realised: '95,80,40,5'}, defaults).realisedBandwidth)
        .toEqual(defaults.realisedBandwidth);
      expect(DashboardUrlSerialiser.fromParams({overhead: 'a,b,c,d'}, defaults).overheadMsPerToken)
        .toEqual(defaults.overheadMsPerToken);
    });

    it('rejects a context length that is not one of the steps', () => {
      expect(DashboardUrlSerialiser.fromParams({ctx: '3000'}, defaults).contextTokens).toBe(defaults.contextTokens);
      expect(DashboardUrlSerialiser.fromParams({ctx: '8192'}, defaults).contextTokens).toBe(8192);
    });

    it('rejects a task that is not one of the two', () => {
      expect(DashboardUrlSerialiser.fromParams({task: 'video'}, defaults).mode).toBe(defaults.mode);
    });

    it('rejects speech figures outside their range', () => {
      expect(DashboardUrlSerialiser.fromParams({asrTok: '400'}, defaults).tokensPerSecondOfAudio)
        .toBe(defaults.tokensPerSecondOfAudio);
      expect(DashboardUrlSerialiser.fromParams({flopByte: '30,10,4'}, defaults).flopPerByte)
        .toEqual(defaults.flopPerByte);
      expect(DashboardUrlSerialiser.fromParams({flopByte: '30,10,4,2.5'}, defaults)
        .flopPerByte[HardwareSegmentEnum.Edge]).toBe(2.5);
    });

    it('rejects a sort on a column that does not exist', () => {
      const state = DashboardUrlSerialiser.fromParams({sort: '-drop table'}, defaults);

      expect(state.sortColumn).toBe(defaults.sortColumn);
      expect(state.sortDirection).toBe(defaults.sortDirection);
    });

    it('caps a search string rather than carrying a payload', () => {
      const long = 'x'.repeat(500);
      expect(DashboardUrlSerialiser.fromParams({q: long}, defaults).matrixSearch.length).toBe(80);
    });

    it('ignores an implausible year', () => {
      expect(DashboardUrlSerialiser.fromParams({year: '1'}, defaults).year).toBe(defaults.year);
      expect(DashboardUrlSerialiser.fromParams({year: '2019'}, defaults).year).toBe(2019);
    });

    it('validates software levers, goal band, RAM filter, matrix sort and caps comparisons at 4', () => {
      const state = DashboardUrlSerialiser.fromParams({
        quant: 'int1',
        kv: 'int2',
        goal: '0',
        ram: '24',
        msort: '-class:bogus',
        cmp: 'A|B|C|D|E|F',
      }, defaults);

      expect(state.weightQuant).toBe(defaults.weightQuant);
      expect(state.kvCacheQuant).toBe(defaults.kvCacheQuant);
      expect(state.goalBandIndex).toBe(defaults.goalBandIndex);
      expect(state.matrixMinMemoryGb).toBe(defaults.matrixMinMemoryGb);
      expect(state.matrixSortColumn).toBe(defaults.matrixSortColumn);
      expect(state.comparedMachines).toEqual(['A', 'B', 'C', 'D']);
    });
  });
});

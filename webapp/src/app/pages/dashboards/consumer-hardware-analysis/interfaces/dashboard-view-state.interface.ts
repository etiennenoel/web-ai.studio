import {ConsumerHardwareTabEnum} from '../enums/consumer-hardware-tab.enum';
import {ConsumerTypeEnum} from '../enums/consumer-type.enum';
import {HardwareSegmentEnum} from '../enums/hardware-segment.enum';
import {KvCacheQuantEnum} from '../enums/kv-cache-quant.enum';
import {MatrixGroupingEnum} from '../enums/matrix-grouping.enum';
import {ModelClassEnum} from '../enums/model-class.enum';
import {TaskModeEnum} from '../enums/task-mode.enum';
import {WeightQuantEnum} from '../enums/weight-quant.enum';

/**
 * Everything a reader can change about the view. This is the whole contract for the
 * shareable URL: anything here that differs from the default appears as a query
 * parameter, and anything absent from the URL falls back to the default.
 */
export interface DashboardViewStateInterface {
  /** Which task the page is describing. It moves several other defaults with it, so it is
   *  read out of the URL before anything else. */
  mode: TaskModeEnum;

  tab: ConsumerHardwareTabEnum;

  /** The hero's "as of" year. Its default depends on the dataset, not on the page. */
  year: number;

  showModelledValues: boolean;

  advancedOpen: boolean;

  /** Lower edge of every band but the slowest, which is pinned to zero. */
  bandLows: number[];

  /** Upper edge of every band but the fastest, which has no ceiling. Kept separately
   *  because the reader is allowed to leave neighbours disagreeing. */
  bandHighs: number[];

  contextTokens: number;

  /** Weight precision preset for text models (FP16..Q2). */
  weightQuant: WeightQuantEnum;

  /** KV-cache precision preset (FP16 or Q8). */
  kvCacheQuant: KvCacheQuantEnum;

  /** Whether the optional MoE 30B / 3B active column is included in text mode. */
  showMoe: boolean;

  /** Percent of rated peak, per hardware family. */
  realisedBandwidth: Record<HardwareSegmentEnum, number>;

  /** Milliseconds per token, per hardware family. */
  overheadMsPerToken: Record<HardwareSegmentEnum, number>;

  /** Text tokens a second of speech is worth. Speech mode only. */
  tokensPerSecondOfAudio: number;

  /** Compute per byte of bandwidth, per hardware family. Speech mode only. */
  flopPerByte: Record<HardwareSegmentEnum, number>;

  matrixGrouping: MatrixGroupingEnum;

  /** A group key, or 'all'. */
  matrixFilter: string;

  /** Minimum memory capacity filter in GB (0 means any). */
  matrixMinMemoryGb: number;

  /** Matrix sort key: 'default' (newest first) or `class:<modelClass>`. */
  matrixSortColumn: string;

  matrixSortDirection: 1 | -1;

  matrixSearch: string;

  /** Machine names pinned for side-by-side comparison in the Matrix tab (max 4). */
  comparedMachines: string[];

  /** Machine selected in the "Check your machine" card, or empty when none is chosen. */
  selectedMachine: string;

  explorerSearch: string;

  sortColumn: string;

  sortDirection: 1 | -1;

  horizonClass: ModelClassEnum;

  /** Speed band index used as the Horizon goal threshold (default 3 = conversational). */
  goalBandIndex: number;

  /** How many years past the last measured one the projection runs. */
  horizonYears: number;

  horizonCategories: ConsumerTypeEnum[];
}

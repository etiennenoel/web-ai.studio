import {ModelClassEnum} from '../enums/model-class.enum';
import {TaskModeEnum} from '../enums/task-mode.enum';
import {SourceColumnEnum} from '../enums/source-column.enum';
import {AUDIO_MODEL_CLASSES} from './audio-model-classes.constant';
import {ModelClassInterface} from '../interfaces/model-class.interface';

/**
 * The model sizes, smallest first.
 *
 * The source measures 1–4B as one bucket. Fitting that column gives 4.17 GB moved per
 * token at R² 1.00 — i.e. it behaves like a ~4B model at Q4 — so the bucket *is* the 4B
 * case. 1B and 2B are then the same law with a quarter and half the weights: fewer bytes
 * per token, proportionally more tokens per second. They are marked derived everywhere
 * they appear, and never counted as measured.
 *
 * `quantisedWeightsGb` is the Q4 weight footprint, used to work out how much of the
 * memory bus a decode step converts into tokens; `memoryNeededGb` adds room for a
 * working context and decides whether a size fits on a machine at all.
 */
export const MODEL_CLASSES: ModelClassInterface[] = [
  {
    key: ModelClassEnum.Tiny, name: 'Tiny', sizeLabel: '200–600M', capabilityLabel: 'Classifier',
    sourceColumn: SourceColumnEnum.Tiny, multiplier: 1,
    quantisedWeightsGb: 0.35, memoryNeededGb: 0.6, followsBandwidthLaw: false,
    kvCacheKbPerToken: 16,
  },
  {
    key: ModelClassEnum.Nano1B, name: 'Nano 1B', sizeLabel: '~1B', capabilityLabel: 'Edge / draft',
    sourceColumn: SourceColumnEnum.Nano, multiplier: 4,
    quantisedWeightsGb: 0.625, memoryNeededGb: 1.2, followsBandwidthLaw: true,
    kvCacheKbPerToken: 32,
  },
  {
    key: ModelClassEnum.Nano2B, name: 'Nano 2B', sizeLabel: '~2B', capabilityLabel: 'On-device',
    sourceColumn: SourceColumnEnum.Nano, multiplier: 2,
    quantisedWeightsGb: 1.25, memoryNeededGb: 2, followsBandwidthLaw: true,
    kvCacheKbPerToken: 48,
  },
  {
    key: ModelClassEnum.Nano4B, name: 'Nano 4B', sizeLabel: '3–4B', capabilityLabel: 'Fast assist',
    sourceColumn: SourceColumnEnum.Nano, multiplier: 1,
    quantisedWeightsGb: 2.5, memoryNeededGb: 3.5, followsBandwidthLaw: true,
    kvCacheKbPerToken: 96,
  },
  {
    key: ModelClassEnum.Light, name: 'Light', sizeLabel: '7–9B', capabilityLabel: 'Daily chat',
    sourceColumn: SourceColumnEnum.Light, multiplier: 1,
    quantisedWeightsGb: 4.7, memoryNeededGb: 6, followsBandwidthLaw: true,
    kvCacheKbPerToken: 128,
  },
  {
    key: ModelClassEnum.Mid, name: 'Mid', sizeLabel: '12–14B', capabilityLabel: 'Reasoning',
    sourceColumn: SourceColumnEnum.Mid, multiplier: 1,
    quantisedWeightsGb: 8.5, memoryNeededGb: 10, followsBandwidthLaw: true,
    kvCacheKbPerToken: 192,
  },
  {
    key: ModelClassEnum.Large, name: 'Large', sizeLabel: '27–34B', capabilityLabel: 'Coding',
    sourceColumn: SourceColumnEnum.Large, multiplier: 1,
    quantisedWeightsGb: 18, memoryNeededGb: 20, followsBandwidthLaw: true,
    kvCacheKbPerToken: 256,
  },
  {
    key: ModelClassEnum.Xl, name: 'XL', sizeLabel: '70B+', capabilityLabel: 'Frontier',
    sourceColumn: SourceColumnEnum.Xl, multiplier: 1,
    quantisedWeightsGb: 40, memoryNeededGb: 42, followsBandwidthLaw: true,
    kvCacheKbPerToken: 320,
  },
];

/**
 * Optional sparse Mixture-of-Experts preset (e.g. Qwen3-30B-A3B): holds 30B total weights
 * in memory (18 GB at Q4), while streaming only ~3B active parameters (1.9 GB) per token.
 */
export const MOE_MODEL_CLASS: ModelClassInterface = {
  key: ModelClassEnum.Moe30B,
  name: 'MoE 30B',
  sizeLabel: '30B / 3B',
  capabilityLabel: 'Fast MoE',
  exampleName: 'Qwen3-30B-A3B',
  multiplier: 1,
  quantisedWeightsGb: 1.9,
  totalWeightsGb: 18,
  memoryNeededGb: 20,
  followsBandwidthLaw: true,
  kvCacheKbPerToken: 128,
};

/** Text classes with the optional MoE preset inserted between Mid 14B and Large 32B. */
export const TEXT_MODEL_CLASSES_WITH_MOE: ModelClassInterface[] = [
  ...MODEL_CLASSES.slice(0, 6),
  MOE_MODEL_CLASS,
  ...MODEL_CLASSES.slice(6),
];

/** The sizes a forecast can speak about: the ones the bandwidth law describes. */
export const PROJECTED_MODEL_CLASSES: ModelClassInterface[] =
  MODEL_CLASSES.filter(modelClass => modelClass.followsBandwidthLaw);

/** Every size the page can show, across both tasks (including the optional MoE column). */
export const ALL_MODEL_CLASSES: ModelClassInterface[] = [...MODEL_CLASSES, MOE_MODEL_CLASS, ...AUDIO_MODEL_CLASSES];

/** The sizes shown for each task, in the order their columns appear. */
export const MODEL_CLASSES_BY_MODE: Record<TaskModeEnum, ModelClassInterface[]> = {
  [TaskModeEnum.Text]: MODEL_CLASSES,
  [TaskModeEnum.Audio]: AUDIO_MODEL_CLASSES,
};

/** Where the Horizon chart starts in each task: the size most readers are choosing about. */
export const DEFAULT_HORIZON_CLASS_BY_MODE: Record<TaskModeEnum, ModelClassEnum> = {
  [TaskModeEnum.Text]: ModelClassEnum.Nano2B,
  [TaskModeEnum.Audio]: ModelClassEnum.WhisperSmall,
};

/** Model sizes indexed by key, for the many lookups the views do. */
export const MODEL_CLASS_BY_KEY: Record<ModelClassEnum, ModelClassInterface> = ALL_MODEL_CLASSES
  .reduce((map, modelClass) => {
    map[modelClass.key] = modelClass;
    return map;
  }, {} as Record<ModelClassEnum, ModelClassInterface>);

/** True when the size is read off another size's column rather than its own figure. */
export const isDerivedModelClass = (modelClass: ModelClassInterface) => modelClass.multiplier !== 1;

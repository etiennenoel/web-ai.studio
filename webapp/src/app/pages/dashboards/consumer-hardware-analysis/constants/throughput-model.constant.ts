import {HardwareSegmentEnum} from '../enums/hardware-segment.enum';
import {KvCacheQuantEnum} from '../enums/kv-cache-quant.enum';
import {WeightQuantEnum} from '../enums/weight-quant.enum';

/** Context lengths the reader can pick, in tokens. Zero charges no cache at all. */
export const CONTEXT_STEPS = [0, 1024, 2048, 4096, 8192, 16384, 32768];

/** A working context, rather than the source's implicit near-zero one. */
export const DEFAULT_CONTEXT_TOKENS = 4096;

export const DEFAULT_WEIGHT_QUANT = WeightQuantEnum.Q4;
export const DEFAULT_KV_CACHE_QUANT = KvCacheQuantEnum.Fp16;

/** Weight size multiplier relative to the dataset's Q4 baseline. */
export const WEIGHT_QUANT_OPTIONS: {key: WeightQuantEnum, label: string, scale: number}[] = [
  {key: WeightQuantEnum.Fp16, label: 'FP16', scale: 4},
  {key: WeightQuantEnum.Q8, label: 'Q8', scale: 2},
  {key: WeightQuantEnum.Q4, label: 'Q4', scale: 1},
  {key: WeightQuantEnum.Q3, label: 'Q3', scale: 0.75},
  {key: WeightQuantEnum.Q2, label: 'Q2', scale: 0.5},
];

export const WEIGHT_QUANT_BY_KEY: Record<WeightQuantEnum, {label: string, scale: number}> =
  WEIGHT_QUANT_OPTIONS.reduce((map, option) => {
    map[option.key] = {label: option.label, scale: option.scale};
    return map;
  }, {} as Record<WeightQuantEnum, {label: string, scale: number}>);

export const KV_CACHE_QUANT_OPTIONS: {key: KvCacheQuantEnum, label: string, scale: number}[] = [
  {key: KvCacheQuantEnum.Fp16, label: 'FP16', scale: 1},
  {key: KvCacheQuantEnum.Q8, label: 'Q8', scale: 0.5},
];

/** Quick minimum-RAM filter thresholds offered in the Matrix tab. */
export const MATRIX_MIN_MEMORY_OPTIONS = [0, 16, 32, 64, 128];

/**
 * How much of its rated peak a machine actually moves. Wide-parallel GPUs come close; a
 * laptop with two memory channels and a thermal budget does not, and CPU inference is
 * often dequantisation-bound rather than purely memory-bound.
 */
export const DEFAULT_REALISED_BANDWIDTH: Record<HardwareSegmentEnum, number> = {
  [HardwareSegmentEnum.DiscreteGpu]: 0.85,
  [HardwareSegmentEnum.AppleSoc]: 0.85,
  [HardwareSegmentEnum.CpuIntegrated]: 0.50,
  [HardwareSegmentEnum.Edge]: 0.45,
};

/**
 * Fixed cost per token, in milliseconds: everything that is not streaming weights —
 * dispatch, sampling, attention. It does not shrink when the model does, which is why a
 * 4B model runs at much the same speed on an 819 GB/s workstation as on a 120 GB/s
 * laptop chip: both spend most of the token elsewhere. A multiplicative efficiency
 * cannot reproduce that; a constant per-token cost can.
 */
export const DEFAULT_TOKEN_OVERHEAD_MS: Record<HardwareSegmentEnum, number> = {
  [HardwareSegmentEnum.DiscreteGpu]: 2,
  [HardwareSegmentEnum.AppleSoc]: 10,
  [HardwareSegmentEnum.CpuIntegrated]: 45,
  [HardwareSegmentEnum.Edge]: 80,
};

/** Bounds for the two tunable figures, as the inputs enforce them. */
export const REALISED_BANDWIDTH_RANGE = {min: 20, max: 100, step: 5};
export const TOKEN_OVERHEAD_RANGE = {min: 0, max: 300, step: 1};

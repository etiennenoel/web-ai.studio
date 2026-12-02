/**
 * Precision of the KV cache read on every decode step.
 * Halving from FP16 to Q8 cuts cache traffic in half, which matters most at 8K–32K context.
 */
export enum KvCacheQuantEnum {
  Fp16 = 'fp16',
  Q8 = 'q8',
}

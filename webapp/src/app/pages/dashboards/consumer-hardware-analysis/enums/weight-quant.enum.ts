/**
 * Weight quantisation presets relative to the dataset's 4-bit (Q4) baseline.
 * Lower bit-widths shrink both VRAM footprint and per-token streaming bytes proportionally.
 */
export enum WeightQuantEnum {
  Fp16 = 'fp16',
  Q8 = 'q8',
  Q4 = 'q4',
  Q3 = 'q3',
  Q2 = 'q2',
}

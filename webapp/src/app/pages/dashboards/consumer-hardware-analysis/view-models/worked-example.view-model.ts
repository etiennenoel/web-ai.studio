/** One live-computed row in the "How it works" text-generation worked-example table. */
export interface TextWorkedExampleViewModel {
  machine: string;
  modelLabel: string;
  bandwidthCalc: string;
  streamCalc: string;
  overheadLabel: string;
  resultLabel: string;
}

/** One live-computed row in the "How it works" transcription worked-example table. */
export interface AudioWorkedExampleViewModel {
  machine: string;
  modelLabel: string;
  computeLabel: string;
  encoderLabel: string;
  decoderLabel: string;
  resultLabel: string;
}

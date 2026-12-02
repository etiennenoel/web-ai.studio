import {ModelClassEnum} from '../enums/model-class.enum';

/** One model-size tile inside the "Check your machine" verdict strip. */
export interface MachineVerdictCellViewModel {
  key: ModelClassEnum;
  name: string;
  sizeLabel: string;
  capabilityLabel: string;
  valueLabel: string;
  shortDisplay: string;
  rampStep: number | null;
  modelled: boolean;
  wontFit: boolean;
  isMoe: boolean;
  tooltipTitle: string;
  tooltipLines: string[];
}

/** Verdict card for either a catalog machine or a custom user-entered spec. */
export interface MachineVerdictViewModel {
  machineLabel: string;
  specsSummary: string;
  autoDetected: boolean;
  isCustom: boolean;
  headlinePrefix: string;
  headlineHighlight: string;
  headlineSuffix: string;
  bottleneckNote: string;
  cells: MachineVerdictCellViewModel[];
}

/** One column in the Matrix side-by-side comparison table. */
export interface ComparisonColumnViewModel {
  deviceName: string;
  yearLabel: string;
  categoryLabel: string;
  memoryAndBus: string;
  fastestComfortableLabel: string;
  fastestComfortableStep: number | null;
  frontierLabel: string;
  frontierStep: number | null;
  frontierWontFit: boolean;
  tradeoffNote: string;
  sizeCells: {
    key: ModelClassEnum;
    name: string;
    sizeLabel: string;
    display: string;
    valueLabel: string;
    rampStep: number | null;
    wontFit: boolean;
    modelled: boolean;
  }[];
}

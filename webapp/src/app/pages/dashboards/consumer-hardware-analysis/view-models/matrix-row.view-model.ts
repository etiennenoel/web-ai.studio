import {MatrixCellViewModel} from './matrix-cell.view-model';

/** One machine's row of the matrix. */
export interface MatrixRowViewModel {
  deviceName: string;
  yearLabel: string;
  bandwidthLabel: string;
  memoryLabel: string;

  /** Width in percent of the widest bus in the dataset, for the inline bandwidth bar. */
  bandwidthBarPercent: number;

  /** True when the row is pinned into the side-by-side comparison tray. */
  selected: boolean;

  /** Hardware category label shown subtly when Matrix is ranked across categories. */
  categoryLabel: string;

  cells: MatrixCellViewModel[];

  tooltipTitle: string;
  tooltipLines: string[];
}

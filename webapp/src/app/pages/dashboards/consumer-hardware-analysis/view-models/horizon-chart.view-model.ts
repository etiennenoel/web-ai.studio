import {AxisTickViewModel} from './axis-tick.view-model';
import {HorizonBandViewModel} from './horizon-band.view-model';
import {HorizonSeriesViewModel} from './horizon-series.view-model';

/** Average throughput per hardware category, by year, with the speed bands behind it. */
export interface HorizonChartViewModel {
  width: number;
  height: number;

  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;

  /** Year ticks; `emphasis` marks every fifth year, `projected` the extrapolated ones. */
  xTicks: (AxisTickViewModel & {year: number, emphasis: boolean, projected: boolean})[];
  yTicks: AxisTickViewModel[];

  bands: HorizonBandViewModel[];
  series: HorizonSeriesViewModel[];

  /** Left edge of the shaded region that marks extrapolation. */
  projectedX: number;
  projectedWidth: number;

  /** Y-coordinate of the 1× realtime boundary in speech mode, when visible in range. */
  realtimeThresholdY: number | null;

  /** Y-coordinate of the user's chosen Goal speed band (for the single horizontal guide + above-goal wash). */
  goalThresholdY: number | null;
  goalLabel: string;

  /** X-coordinate of the Hero's currently selected "As of" year, for bidirectional linking. */
  heroYearX: number | null;
  heroYear: number;
}

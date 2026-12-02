import {LogTrendInterface} from '../interfaces/log-trend.interface';

/**
 * Fits compound growth through yearly values: least squares on the log of the value
 * against the year, which makes a steady percentage gain a straight line.
 *
 * The result is anchored to the newest measured point rather than to the fitted line, so
 * a dashed continuation starts exactly where the solid line ends instead of jumping to
 * meet the regression.
 */
export class LogTrendCalculator {

  static fit(points: {year: number, value: number}[]): LogTrendInterface | null {
    const usable = points.filter(point => point.value > 0);
    if (usable.length < 2) {
      return null;
    }

    const meanYear = usable.reduce((total, point) => total + point.year, 0) / usable.length;
    const meanLog = usable.reduce((total, point) => total + Math.log(point.value), 0) / usable.length;

    let covariance = 0;
    let variance = 0;
    for (const point of usable) {
      const offset = point.year - meanYear;
      covariance += offset * (Math.log(point.value) - meanLog);
      variance += offset * offset;
    }
    if (!variance) {
      return null;
    }

    const slope = covariance / variance;
    const last = usable[usable.length - 1];

    return {
      ratePerYear: Math.exp(slope) - 1,
      lastYear: last.year,
      lastValue: last.value,
      valueAt(year: number): number {
        const years = year - last.year;
        return years <= 0 ? last.value : Math.max(last.value * Math.exp(slope * years), 0.1);
      },
    };
  }

  /**
   * Projects bandwidth-governed throughput while honouring a fixed per-unit overhead.
   *
   * Memory bandwidth grows roughly exponentially over a decade, so fitting compound growth
   * on bandwidth rather than post-overhead throughput keeps projections physically honest:
   * the scalable streaming/compute share shrinks with `1 / bandwidthGrowth`, while the fixed
   * overhead stays put. Small models naturally bend toward their `1000 / fixedMs` ceiling
   * instead of extrapolating past it, and the curve stays seamlessly anchored at `lastValue`.
   */
  static fitThroughOverhead(bandwidthPoints: {year: number, value: number}[],
                            lastThroughput: number,
                            fixedMsPerUnit: number,
                            horizonYears = 5): LogTrendInterface | null {
    if (lastThroughput <= 0) {
      return null;
    }

    const bandwidthTrend = this.fit(bandwidthPoints);
    if (!bandwidthTrend) {
      return null;
    }

    const lastYear = bandwidthTrend.lastYear;
    const bwSlope = Math.log(1 + bandwidthTrend.ratePerYear);
    const totalMs = 1000 / lastThroughput;
    const boundedFixedMs = Math.max(0, Math.min(fixedMsPerUnit, totalMs - 0.01));
    const scalableMs = Math.max(0.01, totalMs - boundedFixedMs);

    const valueAt = (year: number): number => {
      const years = year - lastYear;
      if (years <= 0) {
        return lastThroughput;
      }
      const growth = Math.exp(bwSlope * years);
      return Math.max(1000 / (scalableMs / growth + boundedFixedMs), 0.1);
    };

    const span = Math.max(horizonYears, 1);
    const ratePerYear = Math.pow(valueAt(lastYear + span) / lastThroughput, 1 / span) - 1;

    return {
      ratePerYear,
      lastYear,
      lastValue: lastThroughput,
      valueAt,
    };
  }
}

import {LogTrendCalculator} from './log-trend.calculator';

describe('LogTrendCalculator', () => {

  describe('fit', () => {

    it('returns null when fewer than two positive points exist', () => {
      expect(LogTrendCalculator.fit([])).toBeNull();
      expect(LogTrendCalculator.fit([{year: 2024, value: 40}])).toBeNull();
      expect(LogTrendCalculator.fit([{year: 2023, value: 0}, {year: 2024, value: 40}])).toBeNull();
    });

    it('anchors at the newest measured value and compounds steadily from it', () => {
      const trend = LogTrendCalculator.fit([
        {year: 2020, value: 100},
        {year: 2022, value: 121},
        {year: 2024, value: 146.41},
      ])!;

      expect(trend).not.toBeNull();
      expect(trend.ratePerYear).toBeCloseTo(0.10, 4);
      expect(trend.valueAt(2024)).toBeCloseTo(146.41, 4);
      expect(trend.valueAt(2025)).toBeCloseTo(146.41 * 1.1, 3);
    });
  });

  describe('fitThroughOverhead', () => {

    it('anchors continuously at the last throughput value with zero discontinuity', () => {
      const trend = LogTrendCalculator.fitThroughOverhead(
        [{year: 2020, value: 68}, {year: 2024, value: 120}, {year: 2025, value: 153}],
        47.7,
        10,
        5,
      )!;

      expect(trend).not.toBeNull();
      expect(trend.lastYear).toBe(2025);
      expect(trend.valueAt(2025)).toBeCloseTo(47.7, 6);
      expect(trend.valueAt(2020)).toBeCloseTo(47.7, 6);
    });

    it('never breaches the physical 1000 / fixedMs ceiling, even far into the future', () => {
      // Apple Silicon with 10 ms fixed overhead has a hard 100 tok/s ceiling at infinite bandwidth.
      const trend = LogTrendCalculator.fitThroughOverhead(
        [{year: 2020, value: 68}, {year: 2025, value: 153}],
        47.7,
        10,
        5,
      )!;

      expect(trend.valueAt(2030)).toBeGreaterThan(47.7);
      expect(trend.valueAt(2030)).toBeLessThan(100);
      expect(trend.valueAt(2100)).toBeLessThanOrEqual(100);
      expect(trend.valueAt(2100)).toBeGreaterThan(99);
    });

    it('flattens faster on an overhead-heavy laptop than on a large bandwidth-bound model', () => {
      const bw = [{year: 2020, value: 50}, {year: 2025, value: 125}]; // ~20%/yr bandwidth growth

      // Overhead-dominated small model on x86 CPU: 15 tok/s with 45 ms overhead (ceiling 22.2)
      const small = LogTrendCalculator.fitThroughOverhead(bw, 15, 45, 5)!;
      // Streaming-dominated large model on GPU: 20 tok/s with 2 ms overhead (ceiling 500)
      const large = LogTrendCalculator.fitThroughOverhead(bw, 20, 2, 5)!;

      expect(small.ratePerYear).toBeLessThan(large.ratePerYear);
      expect(small.valueAt(2030)).toBeLessThan(1000 / 45);
    });

    it('reports the effective annualised growth rate over the requested horizon', () => {
      const trend = LogTrendCalculator.fitThroughOverhead(
        [{year: 2020, value: 100}, {year: 2025, value: 200}],
        50,
        10,
        5,
      )!;

      const expectedRate = Math.pow(trend.valueAt(2030) / 50, 1 / 5) - 1;
      expect(trend.ratePerYear).toBeCloseTo(expectedRate, 6);
    });
  });
});

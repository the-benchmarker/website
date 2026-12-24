import type { Benchmark, MetricTypes } from "../api";
import { CONCURRENCIES, isLatencyMetric } from "./data";

export interface Standing {
  rank: number;
  /** The value as a percentage of the best one. Only set for throughput. */
  share?: number;
}

type Level = (typeof CONCURRENCIES)[number];

// Where every framework stands on a metric at each concurrency level, by
// framework ID. Equal values share a rank.
export const rankFrameworks = (
  benchmarks: Benchmark[],
  metric: MetricTypes,
): Record<Level, Map<number, Standing>> => {
  const lowerIsBetter = isLatencyMetric(metric);

  const rankLevel = (concurrency: Level) => {
    const values = benchmarks
      .map((b) => ({ id: b.id, value: b[`level${concurrency}`][metric] }))
      .filter(({ value }) => Number.isFinite(value))
      .sort((a, b) => (lowerIsBetter ? a.value - b.value : b.value - a.value));

    const standings = new Map<number, Standing>();
    let rank = 0;
    values.forEach(({ id, value }, index) => {
      if (index === 0 || value !== values[index - 1].value) rank = index + 1;
      standings.set(id, {
        rank,
        share:
          lowerIsBetter || !values[0].value
            ? undefined
            : (value / values[0].value) * 100,
      });
    });
    return standings;
  };

  return { 64: rankLevel(64), 256: rankLevel(256), 512: rankLevel(512) };
};

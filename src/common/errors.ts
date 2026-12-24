import type { Benchmark, MetricTypes } from "../api";
import { CONCURRENCIES } from "./data";
import { formatThousandSeparated } from "./formatter";

const ERROR_METRICS: { key: MetricTypes; title: string }[] = [
  { key: "httpErrors", title: "HTTP errors" },
  { key: "socketConnectionErrors", title: "connection errors" },
  { key: "socketReadErrors", title: "read errors" },
  { key: "socketWriteErrors", title: "write errors" },
  { key: "requestTimeouts", title: "timeouts" },
];

// One line per concurrency level that recorded errors, such as
// "512 connections: 378 connection errors, 131 timeouts (1 701 295 requests)".
export const describeErrors = (benchmark: Benchmark): string[] =>
  CONCURRENCIES.flatMap((concurrency) => {
    const level = benchmark[`level${concurrency}`];
    // Counts are averaged over the measured routes, hence the fractions.
    const errors = ERROR_METRICS.filter(({ key }) => level[key] > 0).map(
      ({ key, title }) =>
        `${formatThousandSeparated(Math.ceil(level[key]))} ${title}`,
    );
    if (!errors.length) return [];

    const requests = Number.isFinite(level.totalRequests)
      ? ` (${formatThousandSeparated(Math.round(level.totalRequests))} requests)`
      : "";
    return [`${concurrency} connections: ${errors.join(", ")}${requests}`];
  });

import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import Select from "react-select";
import DataTable, { type TableColumn } from "react-data-table-component";
import { Tooltip } from "react-tooltip";
import FrameworkSelector, {
  type SelectOptionFramework,
} from "../components/FrameworkSelector";
import ErrorsTooltip from "../components/ErrorsTooltip";
import type { Benchmark } from "../api";
import {
  availableMetrics,
  COMPARED_METRICS,
  CONCURRENCIES,
  describeErrors,
  frameworkKey,
  isLatencyMetric,
  rankFrameworks,
  selectFrameworks,
  type SelectOption,
} from "../common";
import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
  useQueryStates,
} from "nuqs";
import "./benchmark.css";

const frameworkOption = (b: Benchmark): SelectOptionFramework => ({
  value: frameworkKey(b),
  label: `${b.language.label} - ${b.framework.label} (${b.framework.version})`,
});

const SCENARIOS = ["v1", "v2"] as const;

const scenarioOptions = [
  { value: "", label: "All scenarios" },
  ...SCENARIOS.map((value) => ({ value, label: `Scenario ${value}` })),
];

const MEASURED_ROUTES_URL =
  "https://github.com/the-benchmarker/web-frameworks#measured-routes";

const staticColumns: TableColumn<Benchmark>[] = [
  {
    id: "framework",
    name: "Framework",
    selector: ({ framework }) => framework.label,
    minWidth: "230px",
    grow: 1.5,
    cell: (b) => {
      const id = `tooltip-${b.id}`;
      const errors = describeErrors(b);

      return (
        <div className="result-framework">
          <div>
            <a href={b.framework.website} target="_blank" rel="noreferrer">
              {b.framework.label}
            </a>
            <span className="result-version">
              v{b.framework.version}
              {b.framework.specs && ` · scenario ${b.framework.specs}`}
            </span>
          </div>
          {errors.length > 0 && (
            <button
              type="button"
              className="error-indicator tooltip-trigger"
              id={id}
              aria-label={`Errors recorded for ${b.framework.label}: ${errors.join("; ")}`}
              data-tooltip-place="right"
              data-tooltip-content={JSON.stringify(errors)}
            >
              !
            </button>
          )}
        </div>
      );
    },
    sortable: true,
  },
  {
    id: "language",
    name: "Language",
    selector: ({ language }) => `${language.label} (${language.version})`,
    cell: ({ language }) => (
      <div>
        <span className="result-language">{language.label}</span>
        <span className="result-version">{language.version}</span>
      </div>
    ),
    sortable: true,
    minWidth: "140px",
  },
];

interface Props {
  benchmarks: Benchmark[];
}

function BenchmarkResult({ benchmarks }: Props) {
  const [searchParams] = useSearchParams();
  const sha = searchParams.get("sha");
  const runSearch = sha ? `?${new URLSearchParams({ sha }).toString()}` : "";
  const [frameworkParams, setFrameworkParams] = useQueryState(
    "f",
    parseAsArrayOf(parseAsString).withDefault([]),
  );
  const [languageParams, setLanguageParams] = useQueryState(
    "l",
    parseAsArrayOf(parseAsString).withDefault([]),
  );
  const [scenarioParam, setScenarioParam] = useQueryState(
    "scenario",
    parseAsStringLiteral(SCENARIOS),
  );
  const [metricParam, setMetricParam] = useQueryState("metric");
  const [sortParams, setSortParams] = useQueryStates({
    // Unset means best first, which depends on the metric.
    asc: parseAsBoolean,
    orderBy: parseAsString.withDefault("level64"),
  });

  const languageOptions = useMemo(
    () =>
      [
        ...new Map(
          benchmarks.map((b) => [b.language.label, b.language]),
        ).values(),
      ]
        .map(({ label, version }) => ({
          value: label,
          label: `${label} (${version})`,
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [benchmarks],
  );

  const languages = useMemo(
    () =>
      languageOptions.filter((language) =>
        languageParams.includes(language.value),
      ),
    [languageOptions, languageParams],
  );

  const frameworks = useMemo(
    () => selectFrameworks(benchmarks, frameworkParams).map(frameworkOption),
    [benchmarks, frameworkParams],
  );

  const metrics = useMemo(() => availableMetrics(benchmarks), [benchmarks]);
  const comparedMetric =
    metrics.find(({ key }) => key === metricParam) ?? COMPARED_METRICS[0];

  const hasScenarios = useMemo(
    () => benchmarks.some((b) => b.framework.specs),
    [benchmarks],
  );
  const scenario = hasScenarios ? scenarioParam : null;

  const columns = useMemo<TableColumn<Benchmark>[]>(() => {
    const { key, format, round } = comparedMetric;
    const standings = rankFrameworks(benchmarks, key);

    const dynamicColumns = CONCURRENCIES.map((c) => ({
      id: `level${c}`,
      name: `${c} connections`,
      selector: (b: Benchmark) => {
        const value = b[`level${c}` as const][key];
        return Number.isFinite(value) ? value : "";
      },
      sortable: true,
      cell: (b: Benchmark) => {
        let value: string | number = b[`level${c}` as const][key];

        if (!Number.isFinite(value)) return "n/a";

        if (round) value = Math.round(value);
        if (format) value = format(value);

        const { rank, share } = standings[c].get(b.id)!;
        return (
          <div className="result-value">
            {value}
            <span className="result-standing">
              #{rank}
              {share !== undefined && ` · ${share.toFixed(1)}%`}
            </span>
          </div>
        );
      },
      minWidth: "150px",
      right: true,
    }));

    return [...staticColumns, ...dynamicColumns];
  }, [benchmarks, comparedMetric]);

  const tableData = useMemo(() => {
    const inScenario = scenario
      ? benchmarks.filter((b) => b.framework.specs === scenario)
      : benchmarks;

    if (!frameworks.length && !languages.length) {
      return inScenario;
    }

    const languageValues = new Set(languages.map((l) => l.value));
    const frameworkValues = new Set(frameworks.map((f) => f.value));

    return inScenario.filter(
      (b) =>
        languageValues.has(b.language.label) ||
        frameworkValues.has(frameworkKey(b)),
    );
  }, [benchmarks, frameworks, languages, scenario]);

  const scrollToTitle = () => {
    document.getElementById("results-title")?.scrollIntoView();
  };

  const onLanguagesChange = (options: SelectOption[]) => {
    setLanguageParams(
      options.length ? options.map((l) => String(l.value)) : [],
    );
  };

  const onFrameworksChange = (options: SelectOptionFramework[]) => {
    setFrameworkParams(
      options.length ? options.map((f) => String(f.value)) : [],
    );
  };

  const onMetricChange = (option: SelectOption | null) => {
    setMetricParam(option?.value.toString() || "");
    // The other metrics may want the opposite direction.
    setSortParams({ asc: null });
  };

  const onTableSort = (
    column: TableColumn<Benchmark>,
    direction: "asc" | "desc",
  ) => {
    setSortParams({
      orderBy: column.id?.toString(),
      asc: direction === "asc",
    });
  };

  const clearFilters = () => {
    setFrameworkParams([]);
    setLanguageParams([]);
    setScenarioParam(null);
  };

  const isThroughput = !isLatencyMetric(comparedMetric.key);
  const metricOptions = metrics.map((m) => ({ label: m.title, value: m.key }));
  const hasFilters =
    frameworkParams.length > 0 || languageParams.length > 0 || !!scenario;

  return (
    <div className="benchmark-view">
      <header className="page-heading benchmark-page-heading">
        <div>
          <p className="eyebrow">Explore the data</p>
          <h1 id="results-title">HTTP server benchmark results</h1>
          <p>
            Compare throughput and latency across web frameworks, languages, and
            three levels of concurrency.
          </p>
        </div>
        <Link className="button button-secondary" to={`/compare${runSearch}`}>
          Compare frameworks <span aria-hidden="true">↗</span>
        </Link>
      </header>

      <section
        className="panel benchmark-filters"
        aria-label="Filter benchmark results"
      >
        <div className="benchmark-filter-heading">
          <h2>Find your stack</h2>
          {hasFilters && (
            <button
              type="button"
              className="text-button"
              onClick={clearFilters}
            >
              Clear filters
            </button>
          )}
        </div>
        <div className="benchmark-filter-grid">
          <div className="benchmark-field">
            <label htmlFor="result-languages">Language</label>
            <Select
              inputId="result-languages"
              instanceId="result-languages"
              isMulti
              value={languages}
              onChange={(data) => onLanguagesChange([...data])}
              options={languageOptions}
              placeholder="All languages"
              classNamePrefix="select"
            />
          </div>
          <div className="benchmark-field">
            <label htmlFor="result-frameworks">Framework</label>
            <FrameworkSelector
              inputId="result-frameworks"
              value={frameworks}
              options={benchmarks.map(frameworkOption)}
              disableStyle
              onChange={onFrameworksChange}
            />
          </div>
          {hasScenarios && (
            <div className="benchmark-field">
              <label htmlFor="result-scenario">Scenario</label>
              <Select
                inputId="result-scenario"
                instanceId="result-scenario"
                onChange={(option) =>
                  setScenarioParam(
                    SCENARIOS.find((s) => s === option?.value) ?? null,
                  )
                }
                value={scenarioOptions.find(
                  ({ value }) => value === (scenario ?? ""),
                )}
                options={scenarioOptions}
                isSearchable={false}
                classNamePrefix="select"
              />
            </div>
          )}
          <div className="benchmark-field">
            <label htmlFor="result-metric">Metric</label>
            <Select
              inputId="result-metric"
              instanceId="result-metric"
              onChange={onMetricChange}
              value={metricOptions.find((m) => m.value === comparedMetric.key)}
              options={metricOptions}
              isSearchable={false}
              classNamePrefix="select"
            />
          </div>
        </div>
        <p className="benchmark-filter-help">
          Select a language or framework to narrow the results. Click a column
          heading to sort.
        </p>
      </section>

      <Tooltip
        anchorSelect=".tooltip-trigger"
        style={{ zIndex: 9999 }}
        render={({ content }) =>
          content ? <ErrorsTooltip errorsString={content} /> : null
        }
      />

      <section
        className="panel benchmark-results"
        aria-label="Benchmark results"
      >
        <div className="benchmark-table-heading">
          <div>
            <h2>{comparedMetric.title}</h2>
            <p aria-live="polite">
              {tableData.length} of {benchmarks.length} frameworks ·{" "}
              {isThroughput ? "requests per second" : "milliseconds (ms)"}
            </p>
          </div>
          <span className="metric-direction">
            <span aria-hidden="true">{isThroughput ? "↑" : "↓"}</span>{" "}
            {isThroughput ? "Higher" : "Lower"} is better
          </span>
        </div>
        <DataTable
          // The table reads its default sort only when it mounts.
          key={comparedMetric.key}
          columns={columns}
          pagination
          paginationPerPage={25}
          paginationRowsPerPageOptions={[25, 50, 100]}
          paginationComponentOptions={{ selectAllRowsItem: true }}
          onChangePage={scrollToTitle}
          onSort={onTableSort}
          data={tableData}
          defaultSortFieldId={sortParams.orderBy}
          defaultSortAsc={sortParams.asc ?? !isThroughput}
          noHeader
          highlightOnHover
          noDataComponent={
            <p className="benchmark-no-data">
              No results match these filters. Try another language or framework.
            </p>
          }
          customStyles={{
            table: { style: { color: "#152333", backgroundColor: "#fff" } },
            headRow: {
              style: {
                backgroundColor: "#f6f8fa",
                minHeight: "52px",
                borderBottomColor: "#e3e8ec",
              },
            },
            headCells: {
              style: {
                fontSize: "12px",
                fontWeight: 600,
                color: "#566675",
                paddingLeft: "24px",
                paddingRight: "24px",
              },
            },
            rows: {
              style: {
                minHeight: "66px",
                fontSize: "14px",
                borderBottomColor: "#eef1f4",
              },
              highlightOnHoverStyle: { backgroundColor: "#f3faf8" },
            },
            cells: {
              style: {
                paddingLeft: "24px",
                paddingRight: "24px",
                fontVariantNumeric: "tabular-nums",
              },
            },
          }}
        />
      </section>
      <p className="benchmark-footnote">
        Each column is a concurrency level: 64, 256, or 512 simultaneous
        connections. Below each value is its rank among all {benchmarks.length}{" "}
        frameworks
        {isThroughput && " and its percentage of the highest rate"}, whatever
        the filters. “n/a” means the metric was not reported for this run.{" "}
        {hasScenarios && (
          <>
            The scenario is the set of routes a framework implements; see{" "}
            <a href={MEASURED_ROUTES_URL} target="_blank" rel="noreferrer">
              which of them are measured
            </a>
            .{" "}
          </>
        )}
        Results describe this benchmark workload; performance in your
        application may differ.
      </p>
    </div>
  );
}

export default BenchmarkResult;

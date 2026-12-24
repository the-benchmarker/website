import type { Benchmark } from "../api";

// Several languages have a framework of the same name (java/jooby and
// kotlin/jooby), so the name alone does not identify one.
export const frameworkKey = ({ language, framework }: Benchmark) =>
  `${language.label}/${framework.label}`;

// The frameworks named in the `f` query parameter, in its order. Links made
// before the language was part of the key hold only the name, and select every
// framework that has it.
export const selectFrameworks = <T extends Benchmark>(
  benchmarks: T[],
  params: string[],
): T[] => [
  ...new Set(
    params.flatMap((param) =>
      benchmarks.filter(
        (b) => frameworkKey(b) === param || b.framework.label === param,
      ),
    ),
  ),
];

/**
 * The locales store.sh made in full: those whose every test passed, by Playwright's JSON report (playwright.config.ts), where each test
 * is tagged with its locale (screens.ts, featureGraphic.ts). A test that failed, or never ran, leaves its locale unfinished.
 *
 *   node play/finished.ts <report.json>   prints the finished locales on one line and the others on the next, separated by spaces
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** What it reads of Playwright's JSON report (`JSONReport` in `@playwright/test/reporter`). */
interface Suite {
  readonly specs?: readonly { readonly tags: readonly string[]; readonly tests: readonly { readonly status: string }[] }[];
  readonly suites?: readonly Suite[];
}

/** The locales of a report, finished and not, each in the order its first test is listed. */
export function finishedIn(report: { readonly suites: readonly Suite[] }): { finished: string[]; unfinished: string[] } {
  const passed = new Map<string, boolean>();
  const visit = (suite: Suite): void => {
    for (const spec of suite.specs ?? []) {
      // Tags are listed without their `@`. Retries are off, so a test that passed is `expected`; `flaky` can't be.
      const ok = spec.tests.every((each) => each.status === 'expected');
      for (const locale of spec.tags) passed.set(locale, (passed.get(locale) ?? true) && ok);
    }
    for (const inner of suite.suites ?? []) visit(inner);
  };
  for (const suite of report.suites) visit(suite);
  const all = [...passed.keys()];
  return { finished: all.filter((locale) => passed.get(locale)), unfinished: all.filter((locale) => !passed.get(locale)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { finished, unfinished } = finishedIn(JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as { suites: Suite[] });
  console.log(finished.join(' '));
  console.log(unfinished.join(' '));
}

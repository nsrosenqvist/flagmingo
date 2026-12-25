// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { finishedIn } from '../brand/play/finished.ts';

/** A test of Playwright's JSON report: its locale's tag and its outcome. */
const spec = (locale: string, status: string) => ({ tags: [locale], tests: [{ status }] });

// Which locales store.sh keeps after a run (brand/README.md): those whose every test passed.
describe('the locales store.sh made in full', () => {
  it('are those whose every test passed, in any file or project', () => {
    const report = {
      suites: [
        { specs: [spec('en-US', 'expected'), spec('sv', 'expected')], suites: [{ specs: [spec('el', 'expected')] }] },
        { specs: [spec('sv', 'unexpected'), spec('en-US', 'expected')] },
        { specs: [spec('el', 'expected')] },
      ],
    };
    expect(finishedIn(report)).toEqual({ finished: ['en-US', 'el'], unfinished: ['sv'] });
  });

  it('leave out a locale with a test that never ran', () => {
    expect(finishedIn({ suites: [{ specs: [spec('fi', 'expected'), spec('fi', 'skipped'), spec('da', 'expected')] }] })).toEqual({
      finished: ['da'],
      unfinished: ['fi'],
    });
  });

  it('are none in a report with no tests', () => {
    expect(finishedIn({ suites: [] })).toEqual({ finished: [], unfinished: [] });
  });
});

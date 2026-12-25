/** What a release says on GitHub, for people who play the game and for their parents: its name, and what changed. */
import { APP_FILES, type LastApp } from './apk.ts';
import { ORIGIN } from './target.ts';

export interface Notes {
  /** The day it went live, `2026-12-25`. */
  readonly day: string;
  /** The app this release hands out. */
  readonly app: LastApp | undefined;
  /** Where the current app is, for a release without one. */
  readonly current: { readonly app: LastApp; readonly name: string; readonly url: string } | undefined;
  /** The subjects of the commits since the release before it, newest first; undefined: there is none before it. */
  readonly changes: readonly string[] | undefined;
}

/** How many changes are listed; the rest are counted. */
const LISTED = 50;

export const releaseName = ({ day, app }: Pick<Notes, 'day' | 'app'>): string =>
  `Flagmingo ${day}${app === undefined ? '' : `, app version ${app.versionCode}`}`;

/** A commit's subject as code, which Markdown shows as it was written: nothing in it is a list, a link, a mention or an issue's number. */
function asCode(subject: string): string {
  if (!subject.includes('`')) return `\`${subject}\``;
  const fence = '`'.repeat(1 + Math.max(...subject.match(/`+/g)!.map(({ length }) => length)));
  return `${fence} ${subject} ${fence}`;
}

function changesOf(changes: readonly string[]): string {
  if (changes.length === 0) return 'No changes since the release before it.';
  const more = changes.length - LISTED;
  return ['## What changed', '', ...changes.slice(0, LISTED).map((each) => `- ${asCode(each)}`), ...(more > 0 ? [`- … and ${more} more`] : [])].join('\n');
}

export function releaseText({ app, current, changes }: Notes): string {
  const parts: string[] = [];
  if (changes === undefined) parts.push(`The first release of Flagmingo, a map and flag quiz for kids. Play it at ${ORIGIN}.`);
  else parts.push(`Play it at ${ORIGIN}.`);
  if (app !== undefined) {
    parts.push(
      `**For Android:** open \`${APP_FILES.apk}\` below on the phone. Android asks you to allow installing from there. An update installs over the version you have.`,
    );
  } else if (current !== undefined) {
    parts.push(`The Android app is unchanged: the current one is version ${current.app.versionCode}, in [${current.name}](${current.url}).`);
  }
  if (changes !== undefined) parts.push(changesOf(changes));
  return `${parts.join('\n\n')}\n`;
}

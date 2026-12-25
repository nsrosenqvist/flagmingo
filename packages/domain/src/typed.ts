/** Written answers (ADR 0002: typing is forgiving, but another country's name is never right). */

/** What counts as a country's name when written, in the player's language. */
export interface AcceptedNames {
  /** Every name that counts for each country, by code. All countries, not only the ones asked about. */
  readonly countries: Readonly<Record<string, readonly string[]>>;
  /**
   * The language's articles, which a name may start with or leave out: "the" ("the Gambia"), "die" ("die Schweiz"), "l’" ("l’Italia"),
   * Maltese's "il-" ("il-Ġermanja"). One that ends in "-" or "’" may be written with a hyphen, an apostrophe or a space.
   */
  readonly articles: readonly string[];
}

/** Letters that don't come apart into a letter and an accent, and Greek's final sigma, which is the same letter as σ. */
const PLAIN_LETTERS: Readonly<Record<string, string>> = { ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i', ħ: 'h', ς: 'σ' };

/** Lowercase, without accents, the apostrophes alike: what an article and a name are compared as. */
const plain = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[øæœßłđðþıħς]/g, (letter) => PLAIN_LETTERS[letter]!)
    .replace(/[’‘`´]/g, "'")
    .trim();

const patterns = new WeakMap<readonly string[], RegExp | null>();

/** A pattern for a leading article of these: "the" before a space; "il-" or "l’" before a hyphen, an apostrophe or a space. */
function leadingArticle(articles: readonly string[]): RegExp | null {
  if (articles.length === 0) return null;
  const known = patterns.get(articles);
  if (known !== undefined) return known;
  const each = articles
    .map(plain)
    .sort((a, b) => b.length - a.length)
    .map((article) => {
      const bound = /[-']$/.test(article);
      const word = (bound ? article.slice(0, -1) : article).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return bound ? `${word}[-'\\s]+` : `${word}\\s+`;
    });
  const pattern = new RegExp(`^(?:${each.join('|')})`, 'u');
  patterns.set(articles, pattern);
  return pattern;
}

/**
 * What is left to compare: no case, accents, spaces, hyphens or apostrophes, and no leading article of the language. In every
 * script the game's languages use: Greek's tonos and final sigma, Cyrillic's breve, and Latin's marks (ő, ā, ș and ş, ț and ţ, ż, ħ…).
 */
export function foldName(text: string, articles: readonly string[]): string {
  const article = leadingArticle(articles);
  const folded = plain(text);
  return (article ? folded.replace(article, '') : folded).replace(/[^\p{L}\p{N}]/gu, '');
}

/** How many slips a name of that length forgives. */
function slipsAllowed(length: number): number {
  return length >= 9 ? 2 : length >= 5 ? 1 : 0;
}

/** Letters missing, added, changed, or swapped with the next one: each is one slip. */
function slips(a: string, b: string): number {
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, column) => column);
  for (let row = 1; row <= a.length; row++) {
    const current = [row];
    for (let column = 1; column <= b.length; column++) {
      const same = a[row - 1] === b[column - 1];
      let best = Math.min(last[column]! + 1, current[column - 1]! + 1, last[column - 1]! + (same ? 0 : 1));
      const swapped = row > 1 && column > 1 && a[row - 1] === b[column - 2] && a[row - 2] === b[column - 1];
      if (swapped) best = Math.min(best, beforeLast[column - 2]! + 1);
      current.push(best);
    }
    beforeLast = last;
    last = current;
  }
  return last[b.length]!;
}

/** The countries with each name, by the name as it is compared: several only where they share it. */
type FoldedNames = ReadonlyMap<string, readonly string[]>;

const folded = new WeakMap<AcceptedNames, FoldedNames>();

/** Folded once, not at every answer: a language's names are all the world's, and stay as they are. */
function foldedNamesOf(names: AcceptedNames): FoldedNames {
  const known = folded.get(names);
  if (known) return known;
  const byName = new Map<string, string[]>();
  for (const [code, accepted] of Object.entries(names.countries)) {
    for (const name of new Set(accepted.map((each) => foldName(each, names.articles)))) byName.set(name, [...(byName.get(name) ?? []), code]);
  }
  folded.set(names, byName);
  return byName;
}

/**
 * The countries a text can stand for: those it names exactly, else the one it is nearest to, if near enough. Empty for a text as near to two
 * countries ("Nigera" for Niger and Nigeria), or near none. Several only where they share a name ("Congo").
 */
export function countriesNamed(text: string, names: AcceptedNames): readonly string[] {
  const written = foldName(text, names.articles);
  if (!written) return [];
  const byName = foldedNamesOf(names);
  const exact = byName.get(written);
  if (exact) return exact;
  const nearest = new Set<string>();
  let fewest = Infinity;
  let allowed = false;
  for (const [name, codes] of byName) {
    const count = slips(written, name);
    if (count > fewest) continue;
    if (count < fewest) {
      nearest.clear();
      fewest = count;
      allowed = false;
    }
    for (const code of codes) nearest.add(code);
    allowed ||= count <= slipsAllowed(name.length);
  }
  return allowed && nearest.size === 1 ? [...nearest] : [];
}

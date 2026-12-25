import { drawn, piecesOf } from '../../src/presentation/components/game/nameFit';
import questionType from './questionType.json';
import { widthIn } from './typeWidth';

/** A text's width in the question's type, as its characters' sum (scripts/measureType.ts measured them in Chromium). */
export const questionWidth = widthIn(questionType);

/** How many lines a word wider than the line takes where the bar breaks it anywhere (`wrap-anywhere`), and how wide its last is. */
function brokenAnywhere(word: string, width: number): { lines: number; last: string } {
  let lines = 1;
  let last = '';
  for (const character of drawn(word)) {
    if (last !== '' && questionWidth(last + character) > width) [lines, last] = [lines + 1, character];
    else last += character;
  }
  return { lines, last };
}

/**
 * The lines a question takes in a bar `width` wide, broken as the browser breaks it: between words, after a hyphen and at a soft hyphen,
 * a line as full as it goes before the next (`text-wrap: balance` evens the lines out, but never makes more of them), and a word wider
 * than the line anywhere. A no-break space holds its words together.
 */
export function questionLines(text: string, width: number): number {
  let lines = 1;
  let line = '';
  for (const piece of piecesOf(text)) {
    if (questionWidth(drawn(line + piece)) <= width) {
      line += piece;
      continue;
    }
    if (line !== '') lines += 1;
    line = piece;
    if (questionWidth(drawn(piece)) > width) {
      const broken = brokenAnywhere(piece, width);
      lines += broken.lines - 1;
      line = broken.last;
    }
  }
  return lines;
}

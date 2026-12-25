/** Widths of characters in one type, as scripts/measureType.ts measured them in Chromium. */
export interface MeasuredType {
  readonly font: string;
  readonly characters: Readonly<Record<string, number>>;
}

/** A text's width in a measured type, as its characters' sum: Inter's kerning moves a line by little (the tests check by how much). */
export function widthIn({ font, characters }: MeasuredType): (text: string) => number {
  return (text) => {
    let width = 0;
    for (const character of text) {
      const measured = characters[character];
      if (measured === undefined)
        throw new Error(`No width for "${character}" (U+${character.codePointAt(0)!.toString(16)}) in ${font}: run scripts/measureType.ts`);
      width += measured;
    }
    return width;
  };
}

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FINGER_TARGET_PX } from '@flags/domain';
import { describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import capacitor from '../capacitor.config.ts';
import { packagedCatalog } from '../src/infrastructure/countries/packagedCatalog';
import { ROOMY, useMedia } from '../src/presentation/desk';

const root = join(import.meta.dirname, '../src');
const styles = readFileSync(join(root, 'styles.css'), 'utf8');
const components = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.vue'));

/** `--name: #hex;` in a block of styles.css. */
const colorsOf = (block: string) => new Map([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, hex]) => [name!, hex!]));
const [light, dark] = [styles.slice(styles.indexOf(':root')), styles.slice(styles.indexOf('prefers-color-scheme: dark'))].map((from) =>
  colorsOf(from.slice(0, from.indexOf('\n}'))),
);

/** WCAG's contrast between two colors. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [red, green, blue] = [1, 3, 5]
      .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
  };
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter! + 0.05) / (darker! + 0.05);
}

// A color class makes nothing without its `--color-*` in `@theme inline`: Tailwind generates no rule, and the line or fill is silently missing.
it('has a theme color for every color class the app uses', () => {
  const theme = styles.slice(styles.indexOf('@theme inline'));
  const themed = new Set([...theme.slice(0, theme.indexOf('\n}')).matchAll(/--color-([\w-]+):/g)].map(([, name]) => name!));
  const roles = [...light!.keys()].sort((a, b) => b.length - a.length);
  const utility = new RegExp(
    `(?<![\\w-])(?:[\\w-]+:)*(?:bg|text|stroke|fill|border(?:-[trblxy])?|outline|ring|divide|decoration|accent|caret|from|via|to|shadow)-(${roles.join('|')})(?![\\w-])`,
    'g',
  );
  const sources = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((file) => /\.(vue|ts)$/.test(file));
  const used = new Set(sources.flatMap((file) => [...readFileSync(join(root, file), 'utf8').matchAll(utility)].map(([, role]) => role!)));
  expect(used.size).toBeGreaterThan(10);
  expect([...used].filter((role) => !themed.has(role))).toEqual([]);
});

it('draws the speaker of what is read aloud in the color of what lies on yellow, in both themes', () => {
  const drawn = /--speaker: url\("[^"]*stroke='%23([0-9a-f]{6})'/.exec(styles)?.[1];
  expect([light!.get('on-select'), dark!.get('on-select')]).toEqual([`#${drawn}`, `#${drawn}`]);
});

describe.each([
  ['light', light!],
  ['dark', dark!],
])('the %s colors', (_scheme, colors) => {
  it('are the same roles in both', () => expect([...colors.keys()]).toEqual([...light!.keys()]));

  it.each([
    ['ink', 'page'],
    ['ink', 'surface'],
    ['ink', 'done'],
    ['muted', 'page'],
    ['muted', 'surface'],
    ['on-select', 'select'],
    ['on-action', 'action'],
    ['on-right', 'right'],
    ['on-wrong', 'wrong'],
    ['on-hint', 'hint'],
  ])('%s can be read on %s', (text, background) => expect(contrast(colors.get(text)!, colors.get(background)!)).toBeGreaterThanOrEqual(4.5));

  it.each([
    ['action', 'page'],
    ['select-ledge', 'surface'],
    ['line-strong', 'surface'],
    ['line-strong', 'page'],
    ['card-back', 'page'],
    // A ticket's numbers: large and bold.
    ['on-card-back', 'card-back'],
    ['right', 'surface'],
    ['right', 'page'],
    ['hint', 'surface'],
    ['hint', 'page'],
    ['wrong', 'surface'],
    ['wrong', 'page'],
    // A flag lies on a piece (white, or the tray's fill), on the pale blue when it was a wrong answer, never on the page; a flag shown
    // alone is a piece itself (`.flag-piece`) with its edge round it on the sky, and the flag being painted is flat paper with that edge.
    ['flag-line', 'surface'],
    ['flag-line', 'fill'],
    ['flag-line', 'done'],
    ['flag-edge', 'page'],
    ['map-lit-line', 'map-lit'],
    ['map-strong', 'map-open'],
    // The dot shows on any land, sea or flag by its white edge, and that by the border's line round it.
    ['map-traveler-edge', 'map-traveler'],
    ['map-border', 'map-traveler-edge'],
    ...[...colors.keys()].filter((role) => role.startsWith('tint-')).map((tint) => ['on-tint', tint]),
  ])('%s shows against %s', (mark, background) => expect(contrast(colors.get(mark)!, colors.get(background)!)).toBeGreaterThanOrEqual(3));
});

// On the light map land and sea differ in hue and a border marks every coast; on the dark one, in lightness, no less than they did before
// the night sky (1.26 and 1.23), with the borders dark between the lands.
it.each([
  ['light', 'map-border', 'map-sea', 3],
  ['light', 'map-border', 'map-scenery', 3],
  ['light', 'map-border', 'map-open', 3],
  ['dark', 'map-scenery', 'map-sea', 1.26],
  ['dark', 'map-border', 'map-sea', 1.23],
  ['dark', 'map-border', 'map-open', 3],
] as const)('the %s map draws %s against %s at %s:1 or more', (scheme, mark, background, least) => {
  const colors = scheme === 'light' ? light! : dark!;
  expect(contrast(colors.get(mark)!, colors.get(background)!)).toBeGreaterThanOrEqual(least);
});

// A part painted navy is as dark as a blank part's paper on the night sky: the lines on the blank one tell the two apart.
it('hatches a blank part in dark mode so that it shows on its paper and beside every flag’s shade near it', () => {
  const [paper, hatch] = [dark!.get('surface')!, dark!.get('hatch')!];
  const near = packagedCatalog.paintable.flatMap(({ shades }) => Object.values(shades)).filter((shade) => contrast(shade, paper) < 1.5);
  // France's, Romania's, Thailand's and Finland's blues among them.
  expect(near).toEqual(expect.arrayContaining(['#002395', '#002b7f', '#2d2a4a', '#003580']));
  for (const color of [paper, '#000000', ...near]) expect(contrast(hatch, color), color).toBeGreaterThanOrEqual(3);
  expect(readFileSync(join(root, 'presentation/components/game/BlankPattern.vue'), 'utf8')).toMatch(/class="fill-surface"[^]*class="stroke-hatch"/);
});

it.each([
  ['light', light!],
  ['dark', dark!],
])('outlines the shapes to choose from well clear of their hatch in %s', (_scheme, colors) => {
  expect(contrast(colors.get('hatch-edge')!, colors.get('hatch')!)).toBeGreaterThanOrEqual(2.5);
  expect(readFileSync(join(root, 'presentation/components/game/PaintLayouts.vue'), 'utf8')).toContain('class="stroke-hatch-edge"');
});

it.each(components)('%s takes its colors from the roles', (file) => {
  expect(readFileSync(join(root, file), 'utf8')).not.toMatch(/#[0-9a-f]{3,8}\b(?=['";)\s])|(?:text|bg|rounded)-\[/i);
});

it('draws a finger’s target as large as the boards and the map take it to be', () => {
  expect(/--spacing-target: (\d+)px;/.exec(styles)?.[1]).toBe(String(FINGER_TARGET_PX));
});

describe('the brand’s colors, each kept in one place', () => {
  const res = join(root, '../android/app/src/main/res');
  const sky = /name="icon">(#[0-9a-f]{6})</.exec(readFileSync(join(res, 'values/colors.xml'), 'utf8'))?.[1];
  const manifest = JSON.parse(readFileSync(join(root, '../public/manifest.webmanifest'), 'utf8')) as Record<string, string>;
  const html = readFileSync(join(root, '../index.html'), 'utf8');

  it('opens an installed web app on the sky of the launcher icon and the splash (@color/icon, which brand/build.sh reads)', () => {
    expect(sky).toMatch(/^#[0-9a-f]{6}$/);
    expect(manifest.background_color).toBe(sky);
  });

  it('colors the browser’s bar in the page’s color, light and dark', () => {
    expect(manifest.theme_color).toBe(light!.get('page'));
    const themeColor = (scheme: string) =>
      new RegExp(`name="theme-color" content="(#[0-9a-f]{6})" media="\\(prefers-color-scheme: ${scheme}\\)"`).exec(html)?.[1];
    expect([themeColor('light'), themeColor('dark')]).toEqual([light!.get('page'), dark!.get('page')]);
  });

  // A first visit on a slow line draws before the style sheet has come: in the device's scheme, so a dark device shows no white first.
  it('draws the page in the device’s scheme before its style sheet has come', () => {
    expect(html).toMatch(/<head>[\s\S]*<meta name="color-scheme" content="light dark" \/>[\s\S]*<link rel="preload"[\s\S]*<\/head>/);
    expect(styles).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*:root \{\s*color-scheme: dark;/);
  });

  // Android's splash goes at the WebView's first frame, before the page has drawn: that frame is the page's own color, light or dark.
  it('opens the Android app’s WebView on the page’s color, light and dark, and no other', () => {
    const activity = readFileSync(join(root, '../android/app/src/main/kotlin/flags/app/MainActivity.kt'), 'utf8');
    expect(activity).toMatch(/webView\?\.setBackgroundColor\(getColor\(R\.color\.page\)\)/);
    expect(capacitor.backgroundColor).toBeUndefined();
  });

  it('shows the page’s color behind the Android system bars, the light page being that sky and the dark one the night’s', () => {
    const theme = readFileSync(join(res, 'values/styles.xml'), 'utf8');
    expect(/name="android:windowBackground">([^<]+)</.exec(theme)?.[1]).toBe('@color/page');
    const page = (folder: string) => /name="page">([^<]+)</.exec(readFileSync(join(res, folder, 'colors.xml'), 'utf8'))?.[1];
    expect(page('values')).toBe('@color/icon');
    expect(light!.get('page')).toBe(sky);
    expect(page('values-night')).toBe(dark!.get('page'));
  });
});

// The mascot's files are drawn at twice the largest size shown, and Mascot.vue's `width` and `height` give the box before they load
// (brand/build.sh writes the files).
it.each([
  ['standing', 'mascot'],
  ['happy', 'mascot-happy-roomy'],
] as const)('draws the %s mascot at twice its largest size, and gives its box its file’s', (pose, token) => {
  const file = readFileSync(join(root, `presentation/assets/mascot-${pose}.webp`));
  // A WebP with alpha is VP8X: its canvas's width and height, less one, are 24-bit at bytes 24 and 27.
  expect(file.toString('latin1', 12, 16)).toBe('VP8X');
  const [width, height] = [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1];
  const mascot = readFileSync(join(root, 'presentation/components/ui/Mascot.vue'), 'utf8');
  const box = new RegExp(`${pose}: \\{\\s*src: ${pose},\\s*width: (\\d+),\\s*height: (\\d+),`).exec(mascot);
  expect([Number(box?.[1]), Number(box?.[2])]).toEqual([width, height]);
  expect(Number(new RegExp(`--spacing-${token}: (\\d+)px;`).exec(styles)?.[1]) * 2).toBe(height);
});

it('keeps room above the jumping mascot for the top of its hop', () => {
  const px = (name: string) => Number(new RegExp(`--spacing-${name}: (\\d+)px;`).exec(styles)?.[1]);
  const rise = Number(/@keyframes hop \{[^@]*?translateY\(-(\d+)%\)/.exec(styles)?.[1]) / 100;
  // The tilt at the peak lifts the picture's top corner by about 2.5 % of its height more.
  for (const [room, height] of [
    ['hop', 'mascot-happy'],
    ['hop-short', 'mascot-happy-short'],
    ['hop-roomy', 'mascot-happy-roomy'],
  ] as const)
    expect(px(room)).toBeGreaterThanOrEqual(px(height) * (rise + 0.025));
});

// A bar is cramped by its own font: a 320 px phone's bar holds 16.5rem at the normal font, so no phone upright is cramped there; the
// same bar at 200 % holds 8.25rem.
it('cramps a bar at a large font, never at the normal one', () => {
  const [, size, unit] = /--container-cramped: ([\d.]+)(\w+);/.exec(styles) ?? [];
  expect(unit).toBe('rem');
  expect(Number(size)).toBeLessThan(16.5);
});

it.each(['name', 'option'])('never draws the words of a narrow card or track under 16 px (%s)', (role) => {
  expect(styles).toMatch(new RegExp(`--text-cramped-${role}: max\\(16px, `));
});

it('keeps a scrollbar’s room on a screen of cards, over them as beside them, so that its bar doesn’t move as they change', () => {
  const screen = styles.slice(styles.indexOf('  .screen-cards {'), styles.indexOf('@variant roomy', styles.indexOf('  .screen-cards {')));
  expect(screen.match(/scrollbar-gutter: stable;/g)).toHaveLength(2);
});

/** A variant's own rules, in styles.css. */
const variantOf = (name: string) => {
  const from = styles.indexOf(`@custom-variant ${name} {`);
  return styles.slice(from, styles.indexOf('\n}', from));
};

// Little height is the font's measure; which way a phone is held is the screen's, in px: at any font. What a keyboard leaves is in px too.
it('takes a phone for held sideways by its width in px, and for one with its keyboard open by the height left and a field with the focus', () => {
  const queries = (name: string) => [...variantOf(name).matchAll(/@media (.+) \{/g)].map(([, query]) => query);
  expect(queries('short')).toEqual([
    '(max-height: 30rem) and (min-width: 576px) and (orientation: landscape)',
    '(max-height: 30rem) and (min-height: 240.02px) and (min-width: 480px) and (max-width: 575.98px) and (orientation: landscape)',
  ]);
  // A tap on the field alone changes nothing: a phone 480 to 575 px wide is sideways with the focus too, until the keyboard is there.
  expect(variantOf('short')).not.toContain(':focus');
  expect(queries('typing')).toEqual(['(max-height: 480px) and (max-width: 479.98px)', '(max-height: 240px) and (min-width: 480px) and (max-width: 575.98px)']);
  expect(variantOf('typing').match(/\.screen:has\(input:focus\) & \{/g)).toHaveLength(2);
});

it('grows the bars over a board with the font, never under the normal one’s size, and as far as the screen is high', () => {
  expect(styles).toContain('--bar-rem: min(1rem, max(16px, 2.5vh));');
  // The question's every size is in that rem: no larger font draws it smaller. 22 px at least.
  const sizes = [...styles.matchAll(/--question: (.+);/g)].map(([, size]) => size!);
  expect(sizes).toHaveLength(2);
  for (const size of sizes) {
    expect(size).not.toMatch(/\d(rem|px)/);
    expect(Number(/[\d.]+/.exec(size)![0]) * 16).toBe(22);
  }
  expect(styles).toMatch(/\.play-bars \{\s*--spacing: calc\(var\(--bar-rem\) \/ 4\);/);
  // Over a list the progress leaves the question the width under which its speaker stands over it.
  const cramped = /--container-cramped-question: ([\d.]+)em;/.exec(styles)![1];
  expect(styles).toMatch(new RegExp(`--list-progress: min\\(.+ - ${cramped} \\* var\\(--question\\)`));
});

it.each(['late', 'dim'])('waits as long with less motion as without it (animate-%s)', (name) => {
  const delay = new RegExp(`--animate-${name}: ${name} \\S+ (?:\\S+ )?(\\d+ms) backwards;`).exec(styles)?.[1];
  const reduced = styles.slice(styles.indexOf('prefers-reduced-motion: reduce'));
  expect(delay).toBeDefined();
  expect(reduced).toContain(`.animate-${name} {\n    animation: ${name} 1ms ${delay} backwards !important;`);
});

it('lays a roomy screen out by one query, in styles and in script alike', () => {
  expect(styles).toContain(`@custom-variant roomy (@media ${ROOMY});`);
});

it('follows the window in and out of a query', () => {
  const listeners: ((event: MediaQueryListEvent) => void)[] = [];
  const query = {
    matches: false,
    addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => listeners.push(listener),
    removeEventListener: vi.fn(),
  };
  const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue(query as unknown as MediaQueryList);
  const scope = effectScope();
  const roomy = scope.run(() => useMedia(ROOMY))!;
  expect(matchMedia).toHaveBeenCalledWith(ROOMY);
  expect(roomy.value).toBe(false);
  listeners[0]!({ matches: true } as MediaQueryListEvent);
  expect(roomy.value).toBe(true);
  scope.stop();
  expect(query.removeEventListener).toHaveBeenCalledWith('change', listeners[0]);
  matchMedia.mockRestore();
});

it('lines a narrow screen’s bar up with the tray its body is on a desk, and keeps other bars as far in as their bodies', () => {
  const bar = readFileSync(join(root, 'presentation/components/ui/TopBar.vue'), 'utf8');
  expect(bar).toContain('px-[var(--bar-inset,1rem)]');
  expect(styles).toContain('.screen-body {\n    @apply mx-auto min-h-0 w-full max-w-(--screen-width) flex-1 overflow-y-auto px-4');
  expect(/\.screen-narrow \{[^}]*@variant desk \{\s*--bar-inset: 0px;/.exec(styles)).not.toBeNull();
  expect(/\.screen-narrow > \.screen-body \{\s*@variant desk \{\s*@apply [^;]*\bp-8\b/.exec(styles)).not.toBeNull();
});

// The edge of a piece is drawn outside it, and a scrolling box as wide as the piece cuts it off at the sides.
it('leaves room round the pieces in the part of a game’s screen that scrolls', () => {
  expect(styles).toContain('.scroll-part {\n    @apply -mx-2 -mt-1 overflow-y-auto px-2 pt-1 pb-2;');
  const screens = components.filter((file) => /components\/game\/|screens\/play\//.test(file));
  expect(screens.length).toBeGreaterThan(10);
  for (const file of screens) expect(readFileSync(join(root, file), 'utf8'), file).not.toMatch(/\boverflow-(y-)?(auto|scroll)\b/);
});

// Drawn any other way, it looks taller or shorter than the answers beside it, or parts them unevenly.
it('changes only the color of a piece that is done with, so it lines up with the pieces beside it', () => {
  const done = /\n  \.done,\n  \.playing-card\[data-state='matched'\] \{([^}]*)\}/.exec(styles)?.[1];
  expect(done?.trim()).toBe('@apply bg-done;');
});

// SegmentedChoice.vue's track: its room round the chosen option is even (test/components/ui.test.ts), and a mouse's rise would take 3 px
// of it from over the option and give them to under it.
it('raises no option of a segmented choice under a mouse, so the room round the chosen one stays even', () => {
  expect(styles).toMatch(/\n  \.segments > \.piece \{\n    --rise: 0px;\n  \}/);
  // After the piece's own rise, which it overrides, and in a length a calc() can add to the ledge's.
  expect(styles.indexOf('.segments > .piece {')).toBeGreaterThan(styles.indexOf('--rise: 3px;'));
  expect(styles).toContain('--tw-shadow: 0 calc(var(--depth) + var(--rise)) 0 var(--piece-ledge);');
});

// A round's end's confetti (Confetti.vue): once, and by what a browser moves without laying the page out again.
// The burst, started at most 240 ms late (Confetti.vue), is over before the applause that goes with it (3.3 s).
it('moves the confetti once, by transform and opacity alone', () => {
  const animation = /--animate-confetti-burst: confetti-burst (\d+)ms both;/.exec(styles);
  expect(Number(animation?.[1])).toBeLessThanOrEqual(2500);
  const frames = /@keyframes confetti-burst \{([\s\S]*?)\n  \}/.exec(styles)?.[1];
  const properties = new Set([...frames!.matchAll(/([\w-]+):/g)].map(([, property]) => property));
  expect([...properties].sort()).toEqual(['animation-timing-function', 'opacity', 'transform']);
  // It fades out completely: nothing is left where it fell.
  expect(/@keyframes confetti-burst \{[\s\S]*?100% \{\s*opacity: 0;/.exec(styles)).not.toBeNull();
});

describe('a piece of a color of its own', () => {
  const own = /\n  :is\(([^{]*)\) \{\n    --piece-edge: transparent;\n  \}/.exec(styles)?.[1]?.split(', ');

  it('is drawn with no edge, by one rule', () => {
    expect(own).toEqual(expect.arrayContaining(['.press-action-primary', '.piece-select', ".playing-card[data-state='down']", '.piece-own']));
    expect(styles.match(/--piece-edge: transparent;/g)).toHaveLength(2);
  });

  // A fill that isn't the white piece's (or the tray's shade of it) or the pale blue is a color of the piece's own.
  it('is every piece that styles.css fills with a color of its own', () => {
    const rules = [...styles.matchAll(/\n {2}([^\s@/*&}][^{}]*?) \{([^{}]*)\}/g)];
    const filled = rules
      .filter(
        ([, selector, body]) =>
          /\.(piece|press-|playing-card)/.test(selector!) && /@apply[^;]*\bbg-(?!surface\b|done\b)[\w-]+|background(-color)?: (?!var\(--tray-fill)/.test(body!),
      )
      .flatMap(([, selector]) => selector!.split(/,\s*/));
    expect(filled).toEqual(expect.arrayContaining(['.press-action-primary', '.piece-select', ".playing-card[data-state='down']"]));
    expect(own).toEqual(expect.arrayContaining(filled));
  });

  // A component that fills a piece itself (a paint) marks it: one with a white rim (the map's) shows the white piece's edge.
  it('is marked so where a component fills a piece itself', () => {
    const tags = components.flatMap((file) =>
      [...readFileSync(join(root, file), 'utf8').matchAll(/<[\w-]+(?:\s+[^\s=>]+(?:="[^"]*")?)*\s*\/?>/g)].map(([tag]) => [file, tag] as const),
    );
    const pieces = tags.filter(([, tag]) => /(?<![:\w-])class="[^"]*\b(piece|press-card|playing-card|press-action)\b/.test(tag));
    expect(pieces.length).toBeGreaterThan(5);
    const filled = pieces.filter(
      ([, tag]) => /backgroundColor/.test(tag) || (/(?<![:\w-])class="[^"]*\bbg-(?!surface\b|done\b)[\w-]+/.test(tag) && !/\bborder-surface\b/.test(tag)),
    );
    expect(filled.map(([file]) => file)).toContain(join('presentation/components/game/PaintPalette.vue'));
    for (const [file, tag] of filled) expect(tag, file).toMatch(/\bpiece-own\b/);
  });
});

it('keeps where a piece was pressed its own while it sinks, so a press near its top edge counts (e2e/presses.spec.ts in a browser)', () => {
  const pressable = ':is(.piece, .press-card, .playing-card, .press-action):is(button, a, label) {\n    position: relative;\n';
  const pressed = "&:active:not(:disabled, [aria-disabled='true']) {\n      translate: 0 var(--depth);";
  expect(styles).toContain(`${pressable}    ${pressed}`);
  // It reaches over the piece's border and over what a hover raised it by, as far as the piece moves.
  const reach = /&:active:not\([^)]*\]\) \{[^}]*?&::before \{\s*content: '';\s*position: absolute;\s*inset: ([^;]*);/.exec(styles)?.[1];
  expect(reach).toBe('calc(-1 * var(--depth) - var(--rise) - 4px) 0 0');
  expect(styles).toMatch(/&:hover:not\([^{]*\) \{\s*translate: 0 calc\(-1 \* var\(--rise\)\);/);
  // Nothing on a piece that is pressed clips what reaches over its edge.
  const pieces = components
    .map((file) => readFileSync(join(root, file), 'utf8'))
    .flatMap((source) => [...source.matchAll(/<(?:button|a|label)\b[^>]*class="([^"]*)"/g)]);
  for (const [, classes] of pieces)
    if (/\b(piece|press-card|playing-card|press-action)\b/.test(classes!)) expect(classes).not.toMatch(/\boverflow-(hidden|clip)\b/);
});

// A filter is drawn again on every frame of a scroll: a flag shown alone that is a rectangle draws its edge and ledge as box shadows,
// and only one of another shape (Nepal) follows its outline with a filter.
it('keeps a filter off a flag shown alone that is a rectangle', () => {
  const piece = /\n {2}\.flag-piece \{\n([\s\S]*?)\n {2}\}\n/.exec(styles)?.[1] ?? '';
  expect(piece).toMatch(/&::before \{[^}]*box-shadow:/);
  expect(piece.replace(/&\[data-shaped\] \{[\s\S]*$/, '')).not.toMatch(/filter:/);
  expect(piece).toMatch(/&\[data-shaped\] \{\s*&::before \{\s*content: none;\s*\}\s*& > img \{[^}]*filter:/);
});

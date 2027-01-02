import { describe, expect, it } from 'vitest';
import {
  answer,
  answerTyped,
  atHome,
  definitionOf,
  LEVELS,
  next,
  NO_GAMES_YET,
  startRound,
  viewOf,
  type CountryFacts,
  type EarlierGames,
  type Level,
  type ModeId,
  type Round,
} from '../src/index';
import { modesFor } from './modesFor';
import { codesOf, countries, seeded } from './fixtures';

const start = (mode: ModeId, level: Level, count = 60, seed = 1, more: { options?: number; earlier?: EarlierGames } = {}) =>
  startRound({ mode, level, countries: countries(count), region: 'world', random: seeded(seed), ...more });

const asked = (round: Round) => viewOf(round).question!;
const right = (round: Round) => answer(round, asked(round).code).round;
const aWrongOption = (round: Round) => asked(round).options.find((option) => option.state === 'open' && option.code !== asked(round).code)!.code;
const wrong = (round: Round) => answer(round, aWrongOption(round)).round;

/** Every mode that asks questions, at each level it exists. */
const QUESTION_MODES = LEVELS.flatMap((level) =>
  modesFor(level)
    .filter((mode) => definitionOf(mode, level)!.play === 'questions')
    .map((mode) => ({ mode, level })),
);

describe('a round, whatever the mode, the pool and the player', () => {
  const names = { articles: [], countries: Object.fromEntries(countries(60).map(({ code }) => [code, [`Land ${code}`]])) };
  /** What each kind of player taps or writes next; undefined: the right answer. */
  const PLAYERS = {
    right: () => undefined,
    wrong: (round: Round) => {
      const { options, code, hint } = asked(round);
      return hint ? undefined : (options.find((option) => option.state === 'open' && option.code !== code)?.code ?? (options.length ? undefined : '?'));
    },
    anything: (round: Round, random: () => number) => {
      const { options } = asked(round);
      return options.length ? options[Math.floor(random() * options.length)]!.code : random() < 0.5 ? '?' : undefined;
    },
  };

  it.each(QUESTION_MODES)('$mode, $level, is played to its end', ({ mode, level }) => {
    const definition = definitionOf(mode, level)!;
    if (definition.play !== 'questions') throw new Error('not a round');
    for (const count of [1, 2, 3, 5, 12, 60]) {
      for (const [seed, play] of Object.values(PLAYERS).entries()) {
        const random = seeded(seed * 100 + count);
        let round = start(mode, level, count, seed * 100 + count);
        const total = definition.questions === 'all' ? count : Math.min(count, definition.questions);
        for (let taps = 0; !viewOf(round).over; taps++) {
          expect(taps).toBeLessThan(5000);
          const view = viewOf(round);
          const { code, options, answer: kind, hint } = view.question!;
          if (view.answered) {
            round = next(round);
            continue;
          }
          expect(view.total).toBe(total);
          expect(view.done).toBe(view.found.length);
          expect(new Set(codesOf(options)).size).toBe(options.length);
          const pickable = options.filter((option) => option.state === 'open');
          if (kind !== 'typed' || hint) expect(codesOf(pickable)).toContain(code);
          if (kind === 'typed' && !hint) expect(options).toEqual([]);
          if (kind === 'map') expect(options).toHaveLength(count);
          if (definition.options) expect(options.length).toBeLessThanOrEqual(definition.options.max);
          const tried = play(round, random) ?? code;
          const step = kind === 'typed' ? answerTyped(round, names.countries[tried]?.[0] ?? `${tried}${taps}x`, names) : answer(round, tried);
          const option = options.find((each) => each.code === tried);
          expect(step.outcome.kind).toBe(tried === code ? 'right' : kind === 'typed' || option?.state === 'open' ? 'wrong' : 'ignored');
          round = step.round;
        }
        const end = viewOf(round);
        expect([end.done, end.question, end.answered]).toEqual([total, null, null]);
      }
    }
  });

  it('ends at once without countries', () => {
    expect(viewOf(start('find-flag', 'easy', 0))).toMatchObject({ over: true, total: 0, question: null });
  });

  it('refuses a mode that is not a round of questions there', () => {
    expect(() => start('which-flag', 'hard')).toThrow(RangeError);
    expect(() => start('pairs', 'easy')).toThrow(RangeError);
  });
});

describe('an answer', () => {
  it('keeps the answered question until next, with the answer marked', () => {
    const round = start('find-flag', 'medium');
    const { code } = asked(round);
    expect(viewOf(round).answered).toBeNull();
    const { round: after, outcome } = answer(round, code);
    expect(outcome).toEqual({ kind: 'right', code, firstTry: true });
    const view = viewOf(after);
    expect(view).toMatchObject({ answered: { code, firstTry: true }, done: 1, over: false });
    expect(view.question!.options.find((option) => option.code === code)!.state).toBe('right');
    expect(viewOf(next(after)).question!.code).not.toBe(code);
  });

  it('ignores a second tap, whether right or wrong', () => {
    const round = start('find-flag', 'medium');
    const done = right(round);
    expect(answer(done, asked(done).code)).toEqual({ round: done, outcome: { kind: 'ignored' } });
    expect(answer(done, aWrongOption(done)).outcome.kind).toBe('ignored');
    const tapped = aWrongOption(round);
    const missed = answer(round, tapped).round;
    expect(asked(missed).options.find((option) => option.code === tapped)!.state).toBe('wrong');
    expect(answer(missed, tapped)).toEqual({ round: missed, outcome: { kind: 'ignored' } });
  });

  it('ignores a country that is no option, and any tap after the end', () => {
    const round = start('find-flag', 'easy', 1);
    expect(answer(round, 'ZZ').outcome.kind).toBe('ignored');
    const over = next(right(round));
    expect(viewOf(over).over).toBe(true);
    expect(answer(over, 'AA')).toEqual({ round: over, outcome: { kind: 'ignored' } });
    expect(next(over)).toEqual(over);
  });

  it('leaves an open question open at next', () => {
    const round = start('find-flag', 'easy');
    expect(next(round)).toBe(round);
  });

  it('points the right one out after two wrong tries, not before', () => {
    const once = wrong(start('find-flag', 'medium'));
    expect(asked(once).hint).toBe(false);
    const twice = wrong(once);
    expect(asked(twice).hint).toBe(true);
    const answered = answer(twice, asked(twice).code);
    expect(answered.outcome).toMatchObject({ kind: 'right', firstTry: false });
    // Answered, it is found, no longer pointed out.
    expect(asked(answered.round).hint).toBe(false);
    expect(asked(next(right(twice))).hint).toBe(false);
  });

  /** Whether the question's name may be said while it is open, by mode: no, where the name is the answer. */
  const NAMED_WHILE_OPEN: Readonly<Record<string, boolean>> = {
    'find-flag easy': true,
    'find-flag medium': true,
    'find-flag hard': true,
    'which-flag easy': true,
    'map-find easy': true,
    'map-find medium': true,
    'map-find hard': false,
    'name-flag medium': false,
    'name-flag hard': false,
    'name-country medium': false,
    'name-country hard': false,
  };

  it('names every mode’s country, or keeps it a secret, as the table says', () => {
    expect(QUESTION_MODES.map(({ mode, level }) => `${mode} ${level}`).sort()).toEqual(Object.keys(NAMED_WHILE_OPEN).sort());
  });

  it.each(QUESTION_MODES)('$mode, $level, names the country while it is open only where its name is no answer, and once answered', ({ mode, level }) => {
    const missTwice = (round: Round) =>
      [1, 2].reduce(
        (each, n) => (asked(each).answer === 'typed' ? answerTyped(each, `nowhere ${n}`, { articles: [], countries: {} }).round : wrong(each)),
        round,
      );
    // Room for two wrong tries, where easy starts with two options.
    const round = start(mode, level, 60, 1, { options: 4 });
    const named = NAMED_WHILE_OPEN[`${mode} ${level}`];
    // How it is asked stays as it was: whether a right answer's sound needs the name after it.
    expect(asked(round)).toMatchObject({ named, asksByName: named });
    const pointedOut = missTwice(round);
    expect(asked(pointedOut)).toMatchObject({ hint: true, named, asksByName: named });
    expect(asked(answer(pointedOut, asked(pointedOut).code).round)).toMatchObject({ hint: false, named: true, asksByName: named });
  });

  it('changes nothing in the round it was given', () => {
    const round = start('map-find', 'medium', 5);
    const before = JSON.parse(JSON.stringify(round)) as Round;
    next(right(wrong(round)));
    expect(round).toEqual(before);
  });
});

describe('a miss', () => {
  it('fills its segment as any answer does, and doesn’t come back', () => {
    let round = wrong(start('find-flag', 'medium', 4));
    const missed = asked(round).code;
    expect(viewOf(round).done).toBe(0);
    round = right(round);
    expect(viewOf(round)).toMatchObject({ done: 1, total: 4, answered: { code: missed, firstTry: false } });
    for (let other = 2; other <= 4; other++) {
      round = next(round);
      expect(asked(round).code).not.toBe(missed);
      expect(viewOf(round).done).toBe(other - 1);
      round = right(round);
      expect(viewOf(round)).toMatchObject({ done: other, over: false });
    }
    expect(viewOf(next(round))).toMatchObject({ over: true, done: 4, firstTry: 3 });
    expect(viewOf(next(round)).found[0]).toEqual({ code: missed, firstTry: false });
  });

  it('is not right at the first try, which a scored round counts and an easy one does not', () => {
    let round = start('find-flag', 'medium', 3);
    expect(viewOf(round)).toMatchObject({ scored: true, firstTry: 0 });
    round = next(right(round));
    round = next(right(wrong(wrong(round))));
    round = next(right(round));
    expect(viewOf(round)).toMatchObject({ over: true, done: 3, firstTry: 2 });
    let easy = start('find-flag', 'easy', 2);
    while (!viewOf(easy).over) easy = next(right(easy));
    expect(viewOf(easy)).toMatchObject({ scored: false, firstTry: null });
  });
});

describe('the map', () => {
  it.each(QUESTION_MODES)('moves in $mode, $level, as the mode says', ({ mode, level }) => {
    const definition = definitionOf(mode, level)!;
    expect(asked(start(mode, level)).map).toBe(definition.play === 'questions' && definition.map);
  });

  it('keeps found countries, inactive, one missed first too', () => {
    let round = start('map-find', 'medium', 3);
    const first = asked(round).code;
    round = next(right(round));
    const stateOf = (code: string) => asked(round).options.find((option) => option.code === code)!.state;
    expect(stateOf(first)).toBe('found');
    expect(answer(round, first).outcome.kind).toBe('ignored');
    const second = asked(round).code;
    const third = asked(round).options.find((option) => option.state === 'open' && option.code !== second)!.code;
    round = next(right(answer(round, third).round));
    expect(asked(round).code).toBe(third);
    expect(stateOf(second)).toBe('found');
  });

  it('forgets a wrong tap at the next question', () => {
    let round = start('map-find', 'easy', 5);
    const tapped = aWrongOption(round);
    round = next(right(answer(round, tapped).round));
    expect(asked(round).options.find((option) => option.code === tapped)!.state).toBe('open');
  });
});

describe('which countries', () => {
  const tierOf = new Map(countries(60).map(({ code, tier }) => [code, tier]));

  it('asks about well-known ones on easy, and any on hard', () => {
    const tiers = (level: Level) => {
      const seen = new Set<number>();
      for (let seed = 0; seed < 30; seed++) {
        for (let round = start('find-flag', level, 60, seed); !viewOf(round).over; round = next(right(round))) {
          for (const { code } of asked(round).options) seen.add(tierOf.get(code)!);
        }
      }
      return [...seen].sort();
    };
    expect(tiers('easy')).toEqual([1]);
    expect(tiers('medium')).toEqual([1, 2]);
    expect(tiers('hard')).toEqual([1, 2, 3]);
  });

  it('fills a round with the next best known where the region has too few', () => {
    const few = countries(60).filter(({ code, tier }) => tier !== 1 || code === 'AA');
    let round = startRound({ mode: 'find-flag', level: 'easy', countries: few, region: 'world', random: seeded(1) });
    const tiers: number[] = [];
    for (; !viewOf(round).over; round = next(right(round))) tiers.push(tierOf.get(asked(round).code)!);
    expect(tiers.sort()).toEqual([1, 2, 2, 2, 2]);
  });

  it('asks about the home region’s countries on easy as about the world’s best known', () => {
    const home = ['AB', 'AC', 'AE'];
    const facts = atHome(countries(9), home);
    expect(facts.map(({ code, tier }) => `${code}${tier}`)).toEqual(['AA1', 'AB1', 'AC1', 'AD1', 'AE1', 'AF3', 'AG1', 'AH2', 'AI3']);
    expect(atHome(countries(9), [])).toEqual(countries(9));
    const seen = new Set<string>();
    for (let seed = 0; seed < 30; seed++) {
      for (
        let round = startRound({ mode: 'find-flag', level: 'easy', countries: facts, region: 'world', random: seeded(seed) });
        !viewOf(round).over;
        round = next(right(round))
      ) {
        seen.add(asked(round).code);
      }
    }
    expect([...seen].sort()).toEqual(['AA', 'AB', 'AC', 'AD', 'AE', 'AG']);
  });

  it('never offers a lookalike on easy or medium, though it leaves fewer options, and offers them on hard', () => {
    const facts = new Map(countries(60).map((country) => [country.code, country]));
    const alike = (a: string, b: string) => facts.get(a)!.lookalikes.includes(b) || facts.get(b)!.lookalikes.includes(a);
    for (let seed = 0; seed < 30; seed++) {
      for (const level of LEVELS) {
        for (const count of [9, 60]) {
          for (let round = start('find-flag', level, count, seed); !viewOf(round).over; round = next(right(round))) {
            const { code, options } = asked(round);
            const likeIt = options.filter((option) => option.code !== code && alike(option.code, code)).length;
            if (level !== 'hard') expect(likeIt).toBe(0);
            else expect(likeIt).toBeGreaterThanOrEqual(facts.get(code)!.lookalikes.length);
          }
        }
      }
    }
    const three = [
      { code: 'RO', tier: 1, lookalikes: ['TD'] },
      { code: 'TD', tier: 1, lookalikes: [] },
    ] as const;
    expect(asked(startRound({ mode: 'find-flag', level: 'easy', countries: three, region: 'world', random: seeded(1) })).options).toHaveLength(1);
  });

  it('offers the flags least like the answer’s where a small region’s all look alike, and never its twin', () => {
    // The Nordics: every cross is like every other.
    const crosses = [
      { code: 'SE', tier: 1, lookalikes: ['FI', 'NO', 'DK', 'IS'] },
      { code: 'NO', tier: 1, lookalikes: ['IS', 'DK', 'FI', 'SE'] },
      { code: 'DK', tier: 1, lookalikes: ['NO', 'SE', 'FI', 'IS'] },
      { code: 'FI', tier: 1, lookalikes: ['SE', 'NO', 'IS', 'DK'] },
      { code: 'IS', tier: 1, lookalikes: ['NO', 'FI', 'DK', 'SE'] },
    ] as const;
    for (let seed = 0; seed < 20; seed++) {
      let round = startRound({ mode: 'which-flag', level: 'easy', countries: crosses, region: 'nordics', random: seeded(seed), options: 4 });
      for (; !viewOf(round).over; round = next(right(round))) {
        const { code, options } = asked(round);
        const likest = crosses.find((country) => country.code === code)!.lookalikes[0];
        expect(options).toHaveLength(4);
        expect(codesOf(options)).not.toContain(likest);
      }
    }
    // Where there are flags apart from the answer's, only they.
    const mixed: readonly CountryFacts[] = [
      ...crosses,
      { code: 'JP', tier: 1, lookalikes: [] },
      { code: 'BR', tier: 1, lookalikes: [] },
      { code: 'CA', tier: 1, lookalikes: [] },
    ];
    for (let seed = 0; seed < 20; seed++) {
      const round = startRound({ mode: 'which-flag', level: 'easy', countries: mixed, region: 'some', random: seeded(seed), options: 4 });
      const { code, options } = asked(round);
      if (crosses.some((country) => country.code === code)) expect(codesOf(options).toSorted()).toEqual(['BR', 'CA', 'JP', code].toSorted());
    }
    const twins = [
      { code: 'RO', tier: 1, lookalikes: ['TD'], twin: 'TD' },
      { code: 'TD', tier: 1, lookalikes: ['RO'], twin: 'RO' },
    ] as const;
    // A twin is never set against the answer, by any rule: not as a flag, nor as a name.
    for (const [mode, level] of [
      ['which-flag', 'easy'],
      ['find-flag', 'hard'],
      ['name-country', 'medium'],
    ] as const) {
      expect(asked(startRound({ mode, level, countries: twins, region: 'some', random: seeded(1) })).options).toHaveLength(1);
    }
  });

  it('asks again about some that were missed before, up to a third of the round', () => {
    const missed = ['AA', 'AD', 'AG', 'AJ', 'AM', 'AP'];
    let round = start('find-flag', 'medium', 60, 3, { earlier: { ...NO_GAMES_YET, missed: ['ZZ', ...missed] } });
    const codes: string[] = [];
    for (; !viewOf(round).over; round = next(right(round))) codes.push(asked(round).code);
    expect(codes).toEqual(expect.arrayContaining(['AA', 'AD', 'AG']));
    expect(codes).toHaveLength(10);
    // A country only hard asks about isn't asked on easy for having been missed there.
    round = start('find-flag', 'easy', 60, 3, { earlier: { ...NO_GAMES_YET, missed: ['AC'] } });
    for (; !viewOf(round).over; round = next(right(round))) expect(asked(round).code).not.toBe('AC');
  });

  it('puts the right answer anywhere among the options', () => {
    const places = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      const { code, options } = asked(start('find-flag', 'medium', 60, seed));
      places.add(codesOf(options).indexOf(code));
    }
    expect([...places].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('easy grows with the child', () => {
  const options = (round: Round) => asked(round).options.length;

  it('starts with two, and has one more after three right at the first try', () => {
    let round = start('find-flag', 'easy');
    const counts = [options(round)];
    for (let question = 0; question < 4; question++) counts.push(options((round = next(right(round)))));
    expect(counts).toEqual([2, 2, 2, 3, 3]);
    expect(round.optionCount).toBe(3);
  });

  it('starts where an earlier round came to, within two and four', () => {
    expect(options(start('find-flag', 'easy', 60, 1, { options: 3 }))).toBe(3);
    expect(options(start('find-flag', 'easy', 60, 1, { options: 40 }))).toBe(4);
    expect(options(start('find-flag', 'easy', 60, 1, { options: 0 }))).toBe(2);
    expect(options(start('find-flag', 'medium', 60, 1, { options: 2 }))).toBe(6);
    let round = start('find-flag', 'easy', 60, 1, { options: 4 });
    for (let question = 0; question < 3; question++) round = next(right(round));
    expect(options(round)).toBe(4);
  });

  it('has one fewer after two in a row that were missed, never fewer than two', () => {
    let round = start('find-flag', 'easy', 60, 1, { options: 3 });
    const counts = [options(round)];
    for (let question = 0; question < 4; question++) counts.push(options((round = next(right(wrong(round))))));
    expect(counts).toEqual([3, 3, 2, 2, 2]);
    round = next(right(wrong(start('find-flag', 'easy', 60, 1, { options: 3 }))));
    round = next(right(round));
    expect(options(next(right(wrong(round))))).toBe(3);
  });
});

describe('a written answer', () => {
  const list = [{ code: 'SE', tier: 1, lookalikes: [] }] as const;
  const names = { articles: ['the'], countries: { SE: ['Sweden'], NO: ['Norway'] } };
  const round = startRound({ mode: 'name-flag', level: 'hard', countries: list, region: 'nordics', random: seeded(1) });

  it('is right for the name, and names the other country when it is one', () => {
    expect(answerTyped(round, 'sweeden', names).outcome).toEqual({ kind: 'right', code: 'SE', firstTry: true });
    expect(answerTyped(round, 'Norway', names).outcome).toEqual({ kind: 'wrong', code: 'NO' });
    expect(answerTyped(round, 'Atlantis', names).outcome).toEqual({ kind: 'wrong', code: null });
  });

  it('ignores an empty one, the same one again, and one when the question is answered or is not written', () => {
    expect(answerTyped(round, ' - ', names).outcome.kind).toBe('ignored');
    const once = answerTyped(round, 'Norway', names).round;
    expect(answerTyped(once, 'norway ', names)).toEqual({ round: once, outcome: { kind: 'ignored' } });
    expect(answerTyped(answerTyped(round, 'Sweden', names).round, 'Norway', names).outcome.kind).toBe('ignored');
    expect(answerTyped(start('find-flag', 'hard'), 'Norway', names).outcome.kind).toBe('ignored');
  });

  it('shows back a name that is no country’s until another answer is judged: what is ignored leaves it', () => {
    const missedText = (each: typeof round) => asked(each).missedText;
    expect(missedText(round)).toBeNull();
    const slip = answerTyped(round, 'Atlantis', names).round;
    expect(missedText(slip)).toBe('Atlantis');
    expect(missedText(answerTyped(slip, '?!', names).round)).toBe('Atlantis');
    expect(missedText(answerTyped(slip, 'atlantis!', names).round)).toBe('Atlantis');
    expect(missedText(answerTyped(slip, 'Norway', names).round)).toBeNull();
    expect(missedText(answerTyped(slip, 'Sweden', names).round)).toBeNull();
  });

  it('gives the name after two wrong tries, to write or to tap', () => {
    expect(answer(round, 'SE').outcome.kind).toBe('ignored');
    const twice = answerTyped(answerTyped(round, 'Norway', names).round, 'Atlantis', names).round;
    expect(asked(twice)).toMatchObject({ hint: true, options: [{ code: 'SE', state: 'open' }] });
    expect(answer(twice, 'SE').outcome).toEqual({ kind: 'right', code: 'SE', firstTry: false });
    expect(answerTyped(twice, 'Sweden', names).outcome).toEqual({ kind: 'right', code: 'SE', firstTry: false });
  });
});

describe('flags that look the same', () => {
  const list = [
    { code: 'RO', tier: 1, lookalikes: ['TD', 'MD'], twin: 'TD' },
    { code: 'TD', tier: 1, lookalikes: ['RO', 'MD'], twin: 'RO' },
    { code: 'MD', tier: 1, lookalikes: ['RO', 'TD'] },
  ] as const;
  const twinOf: Readonly<Record<string, string>> = { RO: 'TD', TD: 'RO' };

  it('are never offered together, not even on hard', () => {
    for (let seed = 0; seed < 20; seed++) {
      let round = startRound({ mode: 'find-flag', level: 'hard', countries: list, region: 'some', random: seeded(seed) });
      while (round.question) {
        const { code, options } = viewOf(round).question!;
        expect(options.map((option) => option.code)).not.toContain(twinOf[code] ?? 'none');
        round = next(answer(round, code).round);
      }
    }
  });

  it('spend no try where the flag is all there is to go by, tapped or written', () => {
    const start = (mode: 'map-find' | 'name-flag') => startRound({ mode, level: 'hard', countries: list, region: 'some', random: seeded(1) });
    const names = { articles: [], countries: { RO: ['Romania'], TD: ['Chad'], MD: ['Moldova'] } };
    let map = start('map-find');
    while (map.question!.code === 'MD') map = next(answer(map, 'MD').round);
    const twin = twinOf[map.question!.code]!;
    expect(answer(map, twin)).toEqual({ round: map, outcome: { kind: 'twin', code: twin } });
    let typed = start('name-flag');
    while (typed.question!.code === 'MD') typed = next(answerTyped(typed, 'Moldova', names).round);
    const other = twinOf[typed.question!.code]!;
    expect(answerTyped(typed, names.countries[other as 'RO' | 'TD'][0]!, names)).toEqual({ round: typed, outcome: { kind: 'twin', code: other } });
    const slip = answerTyped(typed, 'Atlantis', names).round;
    expect(asked(answerTyped(slip, names.countries[other as 'RO' | 'TD'][0]!, names).round).missedText).toBeNull();
  });

  it('are wrong where the name is asked for too', () => {
    const round = startRound({ mode: 'map-find', level: 'medium', countries: list.slice(0, 2), region: 'some', random: seeded(1) });
    const twin = twinOf[round.question!.code]!;
    expect(answer(round, twin).outcome).toEqual({ kind: 'wrong', code: twin });
  });
});

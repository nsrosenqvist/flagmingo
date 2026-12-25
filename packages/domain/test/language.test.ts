import { expect, it } from 'vitest';
import { languageSubtag, localeFor } from '../src/index';

it('reads a tag’s language without its region, however it is written', () => {
  expect(['pt-PT', 'pt_BR', 'EL-gr', 'sv', 'zh-Hans-CN'].map(languageSubtag)).toEqual(['pt', 'pt', 'el', 'sv', 'zh']);
});

it('matches a device’s tag to the game’s languages by its language alone', () => {
  const locales = ['en-US', 'pt-PT', 'sv', 'de', 'el', 'ga'] as const;
  const matched = (tags: string[]) => tags.map((tag) => localeFor(tag, locales));
  expect(matched(['en-GB', 'en', 'pt-BR', 'pt', 'sv-FI', 'de_AT', 'EL-gr', 'ga-IE'])).toEqual(['en-US', 'en-US', 'pt-PT', 'pt-PT', 'sv', 'de', 'el', 'ga']);
  expect(matched(['nb', 'no', 'ru', 'zh-Hans', 'svc', ''])).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
});

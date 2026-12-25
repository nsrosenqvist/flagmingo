/** CLDR's plural categories in the order a message lists its forms. */
const CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'] as const;

/** The plural forms `locale` has, in the order its messages list them: `one | other` in English, `one | few | many | other` in Polish. */
export function pluralFormsOf(locale: string): readonly Intl.LDMLPluralRule[] {
  const own = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
  return CATEGORIES.filter((category) => own.includes(category));
}

/**
 * vue-i18n's choice of form for `locale`, as Intl's plural rules say: a message's forms are joined by " | " in CLDR's order, each
 * language listing only its own. A message with fewer forms than that gets its last.
 */
export function pluralRuleOf(locale: string): (choice: number, forms: number) => number {
  const rules = new Intl.PluralRules(locale);
  const forms = pluralFormsOf(locale);
  return (choice, count) => Math.min(forms.indexOf(rules.select(choice)), count - 1);
}

<script setup lang="ts">
import TopBar from '../components/ui/TopBar.vue';
import { useI18n } from '../i18n';

const { t } = useI18n();
/**
 * The public names of what the game is made with, and their licenses (docs/data-sources.md). Null is the public domain; `own` adds
 * that some authors give their work under terms of their own. No links: they lead out of the app.
 */
const SOURCES = [
  { what: 'flags', name: 'svg-country-flags', license: null },
  { what: 'names', name: 'i18n-iso-countries', license: 'MIT' },
  // Each language's patterns under their own license; the shipped names hold only the breaks they find.
  { what: 'breaks', name: 'TeX hyph-utf8, hyphen', license: 'MIT, BSD 3-Clause, MPL 1.1, LGPL 2.1, ISC', own: true },
  { what: 'shapes', name: 'Natural Earth, world-atlas', license: null },
  { what: 'map', name: 'MapLibre GL JS', license: 'BSD 3-Clause' },
  { what: 'font', name: 'Inter', license: 'SIL Open Font License 1.1' },
  { what: 'icons', name: 'Lucide', license: 'ISC' },
  { what: 'sounds', name: 'Kenney: Music Jingles, Interface Sounds, Casino Audio; Joseph Sardin: Applause (150 People)', license: 'CC0 1.0' },
] as const;
type Source = (typeof SOURCES)[number];

const licenseOf = (source: Source): string => {
  const licenses = source.license ?? t('settings.sources.publicDomain');
  return 'own' in source ? t('settings.sources.withOwnTerms', { licenses }) : licenses;
};
</script>

<template>
  <div class="screen screen-narrow">
    <TopBar :title="t('settings.sources.title')" />
    <main class="screen-body">
      <div class="flex flex-col gap-6">
        <p class="text-body">{{ t('settings.sources.intro') }}</p>
        <dl class="flex flex-col gap-4">
          <div v-for="source in SOURCES" :key="source.what" class="border-t border-line pt-4">
            <dt class="text-label font-bold">{{ t(`settings.sources.${source.what}`) }}</dt>
            <dd class="text-body text-muted">{{ source.name }} · {{ licenseOf(source) }}</dd>
          </div>
        </dl>
      </div>
    </main>
  </div>
</template>

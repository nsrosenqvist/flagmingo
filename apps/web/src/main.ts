import { Aloud, localeOf, readSettings } from '@flags/app';
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from './App.vue';
import { answerAndroidBack } from './infrastructure/androidBack';
import { BrowserPage } from './infrastructure/browserPage';
import { browserTimer } from './infrastructure/browserTimer';
import { packagedCatalog as catalog } from './infrastructure/countries/packagedCatalog';
import { createRandom } from './infrastructure/createRandom';
import { deviceRegion } from './infrastructure/deviceRegion';
import { reloadOnceForMissingChunks } from './infrastructure/missingChunks';
import { createAppUpdates } from './infrastructure/offline/ServiceWorkerUpdates';
import { createSpeaker } from './infrastructure/speech/createSpeaker';
import { WebAudioSounds } from './infrastructure/sound/WebAudioSounds';
import { LocalStore } from './infrastructure/storage/LocalStore';
import { loadFirstLanguage } from './presentation/firstLanguage';
import { GAME_DATA } from './presentation/gameData';
import { i18n } from './presentation/i18n';
import { createNavigation, NAVIGATION } from './presentation/navigation';
import NotStarted from './presentation/screens/NotStarted.vue';
import { SERVICES } from './presentation/services';
import { startApp } from './presentation/start';
import './styles.css';

// What the screen of a failed start needs, so it is made before anything that can fail.
const page = new BrowserPage(window, browserTimer);

// The whole start is `startApp`'s to end. The player's language is fetched before the first screen, so that it never shows in another;
// where it can't be, the game starts in English, and where English's names can't be either, it doesn't start: `NotStarted` says so, as
// it does for any other start that fails with nothing drawn.
void startApp(
  async () => {
    const navigation = createNavigation();
    const speaker = createSpeaker(catalog);
    const aloud = new Aloud({ speaker, sounds: new WebAudioSounds(), timer: browserTimer });
    const storage = new LocalStore();
    const deviceLanguages = navigator.languages;
    answerAndroidBack(navigation.backUnlessHome);
    reloadOnceForMissingChunks(window, page, () => window.sessionStorage, import.meta.url);
    await loadFirstLanguage(localeOf(readSettings(storage, catalog), deviceLanguages, catalog), catalog.sourceLocale, catalog);
    return createApp(App)
      .use(createPinia())
      .use(i18n)
      .provide(SERVICES, {
        catalog,
        voices: speaker,
        aloud,
        storage,
        timer: browserTimer,
        random: createRandom(),
        deviceLanguages,
        deviceRegion: deviceRegion(deviceLanguages),
        updates: createAppUpdates(),
        page,
      })
      .provide(GAME_DATA, { games: catalog, settings: catalog, names: catalog })
      .provide(NAVIGATION, navigation);
  },
  () => createApp(NotStarted, { page }),
  document,
);

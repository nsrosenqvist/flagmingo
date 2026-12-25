import common from './common.json';
import home from './home.json';
import modes from './modes.json';
import play from './play.json';
import regions from './regions.json';
import settings from './settings.json';
import spoken from './spoken.json';

/** The source: its keys are the type every other locale has to match. */
const messages = { common, home, modes, play, regions, settings, spoken };
export type Messages = typeof messages;
export default messages;

import type { GamePorts, GameSession } from '@flags/app';
import { onBeforeUnmount, onScopeDispose, shallowRef, type ShallowRef } from 'vue';
import { useGameData } from './gameData';
import { useServices } from './services';
import { useVoice } from './voice';

/** Calls `away` when the app goes out of sight, and `back` when it is seen again, for as long as the screen is open. */
export function whenAway(away: () => void, back: () => void = () => undefined): void {
  const changed = (): void => (document.hidden ? away() : back());
  document.addEventListener('visibilitychange', changed);
  onScopeDispose(() => document.removeEventListener('visibilitychange', changed));
}

/** A game for a screen: what it shows, up to date. It rests while the app is out of sight, and is left with the screen. */
export function useSession<Session extends GameSession<unknown, never>>(
  start: (ports: GamePorts) => Session,
): {
  session: Session;
  view: Readonly<ShallowRef<Session['view']>>;
  said: Readonly<ShallowRef<Session['said']>>;
  /** What the question bar shows: the game decides it (`GameSession.asked`). */
  asked: Readonly<ShallowRef<Session['asked']>>;
} {
  const { games } = useGameData();
  const { random, timer, storage } = useServices();
  const voice = useVoice();
  const session = start({ catalog: games, random, timer, voice, store: storage });
  const view = shallowRef<Session['view']>(session.view);
  const said = shallowRef<Session['said']>(session.said);
  const asked = shallowRef<Session['asked']>(session.asked);
  session.subscribe(() => {
    view.value = session.view;
    said.value = session.said;
    asked.value = session.asked;
  });
  whenAway(
    () => session.pause(),
    () => session.resume(),
  );
  onBeforeUnmount(() => session.leave());
  return { session, view, said, asked };
}

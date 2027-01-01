import { onScopeDispose } from 'vue';
import { useServices } from '../services';
import { whenAway } from '../session';
import { useVoice } from '../voice';
import { useWording } from '../wording';
import { Holds } from './Holds';
import { readableAt, readingOf, whenGone } from './readable';

/** How long after a held finger comes up its click may follow, where the browser makes one. */
export const CLICK_MS = 400;

export interface ReadAloud {
  /** Reads the control at `place` aloud, or the one it is in, in place of what is being said. Nothing where it says nothing. */
  read(place: Element): void;
}

/**
 * Reading controls aloud, for a child who can't read them yet: the one owner for the whole app, made once by `App.vue`. A control says
 * what it has to say with `v-readable`, and holds no handler of its own.
 *
 * A finger held on one reads it, and so does a mouse's right click; `read` is for any other way to ask. A hold is never a press: the
 * click some browsers make of it is taken away, with the voice off too, before the control hears it. The one being read shows it
 * (`data-reading`, styles.css) until it is said, cut by anything else said, or stopped by a press. The voice has one line at a time
 * (`Aloud`), so a game's question and a reading take turns: the newest is heard.
 */
export function useReadAloud(page: Document = document): ReadAloud {
  const { timer, voices } = useServices();
  const voice = useVoice();
  const { heardLines } = useWording();

  let reading: HTMLElement | null = null;
  function read(place: Element): void {
    const control = readableAt(place);
    if (control === null) return;
    stop();
    const said = readingOf(control);
    reading = control;
    control.dataset.reading = '';
    voice.readText(typeof said === 'string' ? said : heardLines(said), () => {
      delete control.dataset.reading;
      reading = null;
    });
  }
  function stop(): void {
    if (reading !== null) voice.stop();
  }

  const holds = new Holds<HTMLElement>(timer, read);
  /** What the last press came from: a menu asked for by a key, with no press before it, is the browser's. */
  let pressedBy: 'finger' | 'mouse' | null = null;
  /** Ends the time in which a click is a hold's own; null outside it. */
  let endClick: (() => void) | null = null;
  function expectNoClick(): void {
    endClick?.();
    endClick = null;
  }

  function down(event: PointerEvent): void {
    expectNoClick();
    pressedBy = event.pointerType === 'mouse' ? 'mouse' : 'finger';
    const control = readableAt(event.target);
    if (pressedBy === 'finger' && event.isPrimary && control !== null) holds.press(event.pointerId, event.clientX, event.clientY, control);
    else holds.cancel();
  }

  function up(event: PointerEvent): void {
    if (!holds.release(event.pointerId)) return;
    voices.letSpeak();
    endClick = timer.after(CLICK_MS, () => (endClick = null));
  }

  /** A right click, or the phone's own long press. On a control that can be read the browser's menu never comes, on all else as ever. */
  function menu(event: Event): void {
    const control = readableAt(event.target);
    if (control === null || pressedBy === null) return;
    event.preventDefault();
    if (pressedBy === 'finger') return holds.hold();
    voices.letSpeak();
    read(control);
  }

  /** Before any control hears it. */
  function click(event: Event): void {
    if (endClick === null) return stop();
    expectNoClick();
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function key(): void {
    pressedBy = null;
    expectNoClick();
  }

  const listening = new AbortController();
  const { signal } = listening;
  page.addEventListener('pointerdown', down, { signal, capture: true });
  page.addEventListener('pointermove', (event) => holds.move(event.pointerId, event.clientX, event.clientY), { signal, capture: true, passive: true });
  page.addEventListener('pointerup', up, { signal, capture: true });
  page.addEventListener('pointercancel', () => holds.cancel(), { signal, capture: true });
  page.addEventListener('contextmenu', menu, { signal, capture: true });
  page.addEventListener('click', click, { signal, capture: true });
  page.addEventListener('keydown', key, { signal, capture: true });
  const endGone = whenGone((control) => {
    holds.forget(control);
    if (control === reading) stop();
  });
  whenAway(() => {
    holds.cancel();
    stop();
  });
  onScopeDispose(() => {
    listening.abort();
    endGone();
    holds.cancel();
    expectNoClick();
    stop();
  });
  return { read };
}

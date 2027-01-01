import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NoWebGL } from '../../src/presentation/map/board';
import { looksOf } from '../../src/presentation/map/looks';
import { readPalette } from '../../src/presentation/map/palette';
import QuizMap from '../../src/presentation/map/QuizMap.vue';
import { device, mountInApp } from '../support/app';
import { FakeBoard } from '../support/fakeBoard';

const loadShapes = vi.fn();
vi.mock('../../src/presentation/map/maplibre/MapLibreBoard', async () => ({ MapLibreBoard: (await import('../support/fakeBoard')).FakeBoard }));

const bounds = [-25, 54, 32, 71.5] as const;
const open = async (props: object = {}) => {
  const wrapper = mountInApp(QuizMap, { props: { bounds, motion: 'still', ...props }, on: device({ catalog: { loadShapes } }) });
  await vi.dynamicImportSettled();
  await flushPromises();
  return wrapper;
};

beforeEach(() => {
  FakeBoard.reset();
  loadShapes.mockReset().mockResolvedValue({ type: 'FeatureCollection', features: [] });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('draws the countries as the question has them, and follows it', async () => {
  const wrapper = await open({ states: { SE: 'open' }, lit: ['SE'] });
  expect(FakeBoard.last.options.motion).toBe('still');
  expect(FakeBoard.last.setLooks).toHaveBeenLastCalledWith(new Map([['SE', 'lit']]));
  await wrapper.setProps({ states: { SE: 'found' } });
  expect(FakeBoard.last.setLooks).toHaveBeenLastCalledWith(new Map([['SE', 'found']]));
});

it('tells the map of each new question before it shows where that one is', async () => {
  const wrapper = await open({ motion: 'returns', asked: 'SE', states: { SE: 'open' } });
  const board = FakeBoard.last;
  expect(board.options.motion).toBe('returns');
  expect(board.ask).not.toHaveBeenCalled();
  await wrapper.setProps({ states: { SE: 'found' } });
  expect(board.ask).not.toHaveBeenCalled();
  await wrapper.setProps({ asked: 'NO', states: { SE: 'found', NO: 'open' } });
  expect(board.ask).toHaveBeenCalledOnce();
  expect(board.ask.mock.invocationCallOrder[0]).toBeLessThan(board.setLooks.mock.invocationCallOrder.at(-1)!);
});

it('says how far it has come, and is named as the screen says', async () => {
  const wrapper = await open({ label: 'A map with Finland lit up' });
  expect(wrapper.emitted('state')).toEqual([['loading'], ['drawn']]);
  expect(FakeBoard.last.options.title).toBe('A map with Finland lit up');
  await wrapper.setProps({ label: 'A map with Norway lit up' });
  expect(FakeBoard.last.setTitle).toHaveBeenLastCalledWith('A map with Norway lit up');
  await wrapper.setProps({ label: undefined });
  expect(FakeBoard.last.setTitle).toHaveBeenLastCalledWith('Map');
});

it('passes a tap on', async () => {
  const wrapper = await open();
  FakeBoard.last.options.onTap('NO');
  FakeBoard.last.options.onTap(null);
  expect(wrapper.emitted('tap')).toEqual([['NO'], [null]]);
});

it('says so where the device can’t draw a map', async () => {
  FakeBoard.failing = new NoWebGL('No WebGL 2');
  const wrapper = await open();
  expect(wrapper.get('[role="alert"]').text()).toContain('can’t draw the map');
  expect(wrapper.find('button').exists()).toBe(false);
});

it('is drawn when the board says so', async () => {
  FakeBoard.waits = true;
  const wrapper = await open();
  expect(wrapper.emitted('state')).toEqual([['loading']]);
  expect(wrapper.get('[role="status"]').text()).toBe('The map is loading');
  FakeBoard.last.draw();
  await flushPromises();
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['drawn']);
  expect(wrapper.text()).toBe('');
  expect(wrapper.device.timer.isIdle).toBe(true);
});

it('offers another try when the board breaks as it is drawn, and puts the broken one away', async () => {
  FakeBoard.waits = true;
  const wrapper = await open({ states: { SE: 'open' } });
  const board = FakeBoard.last;
  board.fail();
  await flushPromises();
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['missing']);
  expect(wrapper.get('[role="alert"]').text()).toContain('Couldn’t show the map');
  expect(board.remove).toHaveBeenCalledOnce();
  // What the broken map still says is past.
  board.draw();
  await flushPromises();
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['missing']);

  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(FakeBoard.count).toBe(2);
  FakeBoard.last.draw();
  await flushPromises();
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['drawn']);
  expect(FakeBoard.last.setLooks).toHaveBeenLastCalledWith(new Map([['SE', 'open']]));
});

it('offers another try where the board couldn’t be built for any other reason', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  FakeBoard.failing = new Error('A bug');
  const wrapper = await open();
  expect(wrapper.get('[role="alert"]').text()).toContain('Couldn’t show the map');
  expect(console.error).toHaveBeenCalledWith(FakeBoard.failing);
  FakeBoard.failing = null;
  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['drawn']);
});

it('loads the page again at the second try, where the map couldn’t be downloaded twice', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  loadShapes.mockRejectedValue(new Error('offline'));
  const wrapper = await open();
  const { page } = wrapper.device;
  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(loadShapes).toHaveBeenCalledTimes(2);
  expect(page.reloads).toBe(0);
  expect(wrapper.get('[role="alert"]').text()).toContain('Couldn’t show the map');
  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(page.reloads).toBe(1);
  expect(loadShapes).toHaveBeenCalledTimes(2);
});

it('offers another try where the map hasn’t come in 20 seconds, and puts away what comes late', async () => {
  let arrive = (): void => {};
  loadShapes.mockReturnValueOnce(new Promise((resolve) => (arrive = () => resolve({ type: 'FeatureCollection', features: [] }))));
  const wrapper = await open();
  const { timer } = wrapper.device;
  await timer.pass(19_999);
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['loading']);
  await timer.pass(1);
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['missing']);
  expect(timer.isIdle).toBe(true);
  arrive();
  await flushPromises();
  expect(FakeBoard.count).toBe(0);
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['missing']);

  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['drawn']);
  expect(timer.isIdle).toBe(true);
});

it('offers another try where the map was downloaded but never drawn', async () => {
  FakeBoard.waits = true;
  const wrapper = await open();
  const board = FakeBoard.last;
  await wrapper.device.timer.pass(20_000);
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['missing']);
  expect(board.remove).toHaveBeenCalledOnce();
  board.draw();
  await flushPromises();
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['missing']);
});

it('offers another try when the map couldn’t be downloaded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  loadShapes.mockRejectedValueOnce(new Error('offline'));
  const wrapper = await open({ states: { SE: 'open' } });
  expect(wrapper.get('[role="alert"]').text()).toContain('Couldn’t show the map');
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['missing']);
  expect(FakeBoard.count).toBe(0);
  await wrapper.get('button').trigger('click');
  expect(wrapper.get('[role="status"]').text()).toBe('The map is loading');
  await flushPromises();
  expect(wrapper.text()).toBe('');
  expect(FakeBoard.last.setLooks).toHaveBeenLastCalledWith(new Map([['SE', 'open']]));
});

it('stops waiting for the map while the app is out of sight', async () => {
  FakeBoard.waits = true;
  const wrapper = await open();
  const { timer } = wrapper.device;
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(timer.isIdle).toBe(true);
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  await timer.pass(20_000);
  expect(wrapper.emitted('state')!.at(-1)).toEqual(['missing']);
});

it('takes the map away with the screen, also one that was still loading', async () => {
  const wrapper = await open();
  const board = FakeBoard.last;
  wrapper.unmount();
  expect(board.remove).toHaveBeenCalledOnce();
  expect(wrapper.device.timer.isIdle).toBe(true);

  FakeBoard.reset();
  const loading = mountInApp(QuizMap, { props: { bounds, motion: 'still' }, on: device({ catalog: { loadShapes } }) });
  loading.unmount();
  expect(loading.device.timer.isIdle).toBe(true);
  await vi.dynamicImportSettled();
  expect(FakeBoard.count).toBe(0);
});

it('tells the e2e suite where a country is, and nobody else', async () => {
  vi.stubEnv('VITE_TEST_HOOKS', 'false');
  delete window.flagsMap;
  await open();
  expect(window.flagsMap).toBeUndefined();
  vi.stubEnv('VITE_TEST_HOOKS', 'true');
  await open();
  expect(window.flagsMap!.positionOf('SE')).toEqual({ x: 1, y: 2 });
});

it('lights an option up until it has been answered or is pointed out; the right one gets its flag', () => {
  const looks = looksOf({ SE: 'open', NO: 'wrong', FI: 'hint', IS: 'right' }, ['SE', 'NO', 'FI', 'DK', 'IS']);
  expect(Object.fromEntries(looks)).toEqual({ SE: 'lit', NO: 'wrong', FI: 'hint', DK: 'lit', IS: 'found' });
});

it('reads the map’s colors from the page', () => {
  const element = document.createElement('div');
  element.style.setProperty('--map-sea', '#abcdef');
  document.body.append(element);
  expect(readPalette(element)).toMatchObject({ sea: '#abcdef' });
  element.remove();
});

it('follows a trip: its countries in view at each ask, the flags of those to press, and the traveler after them', async () => {
  const traveler = { at: 'SE', from: null, flightMs: null };
  const wrapper = await open({ motion: 'returns', asked: 'NO', frame: ['SE', 'NO'], flagged: ['NO'], traveler });
  const board = FakeBoard.last;
  expect(board.options.frame).toEqual(['SE', 'NO']);
  expect(board.setFlagged).toHaveBeenLastCalledWith(['NO']);
  expect(board.setTraveler).toHaveBeenLastCalledWith(traveler);
  const next = { at: 'NO', from: 'SE', flightMs: 1500 };
  await wrapper.setProps({ asked: 'DK', frame: ['NO', 'DK'], flagged: ['DK'], traveler: next });
  expect(board.ask).toHaveBeenLastCalledWith(['NO', 'DK']);
  expect(board.setFlagged).toHaveBeenLastCalledWith(['DK']);
  expect(board.setTraveler).toHaveBeenLastCalledWith(next);
  expect(board.ask.mock.invocationCallOrder[0]).toBeLessThan(board.setTraveler.mock.invocationCallOrder.at(-1)!);
  await wrapper.setProps({ traveler: null });
  expect(board.setTraveler).toHaveBeenCalledTimes(2);
});

it('shows the traveler with the map, not on an empty sea before it', async () => {
  FakeBoard.waits = true;
  await open({ traveler: { at: 'SE', from: null, flightMs: null } });
  expect(FakeBoard.last.setTraveler).not.toHaveBeenCalled();
  FakeBoard.last.draw();
  await flushPromises();
  expect(FakeBoard.last.setTraveler).toHaveBeenCalledOnce();
});

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';

import { FLIP_HINT_MS, useFlipHint } from './use-flip-hint';

const open = (ready = true, flipped = false) =>
  renderHook((p: { ready: boolean; flipped: boolean }) => useFlipHint(p.ready, p.flipped), { initialProps: { ready, flipped } });
const pass = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });

describe('useFlipHint', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  it('shows for a few seconds, on two visits and no more', async () => {
    for (const shows of [true, true, false]) {
      const { result, unmount } = open();
      await pass(100);
      expect(result.current.visible).toBe(false);
      await pass(1600);
      expect(result.current.visible).toBe(shows);
      await pass(FLIP_HINT_MS);
      expect(result.current.visible).toBe(false);
      await pass(10_000);
      expect(result.current.visible).toBe(false);
      unmount();
    }
  });

  it('goes away when touched', async () => {
    const { result } = open();
    await pass(100);
    await pass(1600);
    expect(result.current.visible).toBe(true);
    act(() => result.current.hide());
    expect(result.current.visible).toBe(false);
  });

  it('waits until the screen is ready', async () => {
    const { result, rerender } = open(false);
    await pass(5000);
    expect(result.current.visible).toBe(false);
    rerender({ ready: true, flipped: false });
    await pass(1600);
    expect(result.current.visible).toBe(true);
  });

  it('never shows to someone who has flipped', async () => {
    const first = open();
    await pass(100);
    first.rerender({ ready: true, flipped: true });
    await pass(5000);
    expect(first.result.current.visible).toBe(false);
    first.unmount();
    const second = open();
    await pass(5000);
    expect(second.result.current.visible).toBe(false);
  });
});

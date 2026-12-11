import { act, render } from '@testing-library/react-native';
import { makeMutable } from 'react-native-reanimated';

import { edgeAt, Hand, PageFlip, progressForEdge, sheetProgress, stripAngle } from './PageFlip';

it('starts flat, ends past the spine, and folds from the outer edge', () => {
  expect(stripAngle(0, 0)).toBe(0);
  expect(stripAngle(15, 0)).toBe(0);
  expect(stripAngle(0, 1)).toBeGreaterThan(95);
  expect(stripAngle(15, 0.5)).toBeGreaterThan(stripAngle(0, 0.5));
});

it('turns even if the picture never loads', () => {
  jest.useFakeTimers();
  const onStart = jest.fn();
  const onEnd = jest.fn();
  render(<PageFlip pictures={[{ uri: 'x' }, { uri: 'y' }]} direction="forward" width={390} height={800} paper="#fff" onStart={onStart} onEnd={onEnd} />);
  expect(onStart).not.toHaveBeenCalled();
  act(() => { jest.advanceTimersByTime(600); });
  expect(onStart).toHaveBeenCalled();
  act(() => { jest.advanceTimersByTime(3000); });
  expect(onEnd).toHaveBeenCalled();
  jest.useRealTimers();
});

it('turns a loaded page at once, without waiting for it', () => {
  jest.useFakeTimers();
  const onStart = jest.fn();
  const loaded = { width: 390, height: 800, release: jest.fn() } as never;
  render(<PageFlip pictures={[loaded]} direction="forward" width={390} height={800} paper="#fff" onStart={onStart} onEnd={jest.fn()} />);
  expect(onStart).toHaveBeenCalled();
  jest.useRealTimers();
});

it('turns the sheets one after another, all done by the end', () => {
  expect(sheetProgress(0, 3, 0.3)).toBeGreaterThan(sheetProgress(1, 3, 0.3));
  expect(sheetProgress(2, 3, 0.3)).toBe(0);
  expect(sheetProgress(2, 3, 1)).toBeCloseTo(1);
});

describe('turned by thumb', () => {
  it('puts the edge under the thumb', () => {
    expect(progressForEdge(1, 390)).toBe(0);
    for (const edge of [0.9, 0.6, 0.3, 0]) {
      expect(Math.abs(edgeAt(progressForEdge(edge, 390), 390) - edge)).toBeLessThan(0.04);
    }
  });

  it.each(['turned', 'dropped'] as const)('waits for the thumb, then says it was %s', outcome => {
    jest.useFakeTimers();
    const hand: Hand = { pulled: makeMutable(0.4), outcome: makeMutable<Hand['outcome']['value']>(null) };
    const onEnd = jest.fn();
    render(<PageFlip pictures={[{ uri: 'x' }]} direction="forward" hand={hand} width={390} height={800} paper="#fff" onStart={jest.fn()} onEnd={onEnd} />);
    act(() => { jest.advanceTimersByTime(5000); });
    expect(onEnd).not.toHaveBeenCalled();
    hand.outcome.value = outcome;
    act(() => { jest.advanceTimersByTime(2000); });
    expect(onEnd).toHaveBeenCalledWith(outcome === 'turned');
    jest.useRealTimers();
  });
});

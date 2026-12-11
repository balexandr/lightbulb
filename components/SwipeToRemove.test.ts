import { noteSwipe, tapped } from './SwipeToRemove';

it("doesn't open a story right after a finger slid over it", () => {
  jest.useFakeTimers();
  const open = jest.fn();
  noteSwipe();
  tapped(open)();
  expect(open).not.toHaveBeenCalled();
  jest.advanceTimersByTime(500);
  tapped(open)('story');
  expect(open).toHaveBeenCalledWith('story');
  jest.useRealTimers();
});

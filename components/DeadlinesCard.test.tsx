import { fireEvent, render, screen } from '@testing-library/react-native';

import { DeadlinesCard } from './DeadlinesCard';

const deadline = {
  id: 'd1',
  date: '2026-12-15',
  action: 'Enroll in a health plan',
  region: 'philadelphia',
  item: { id: 'a', title: 'Enroll by Tuesday', source: { name: 'Billy Penn' } },
} as never;

it('slides away to Remove, and only Remove removes it', () => {
  const onDismiss = jest.fn();
  const onOpen = jest.fn();
  render(<DeadlinesCard deadlines={[deadline]} canRemind={false} notice={null} onOpen={onOpen} onToggleReminder={jest.fn()} onDismiss={onDismiss} />);
  fireEvent.press(screen.getByText('Enroll in a health plan'));
  expect(onDismiss).not.toHaveBeenCalled();
  expect(onOpen).toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('Remove: Enroll in a health plan'));
  expect(onDismiss).toHaveBeenCalledWith(deadline);
});

it('offers Remove to VoiceOver, which cannot slide', () => {
  const onDismiss = jest.fn();
  render(<DeadlinesCard deadlines={[deadline]} canRemind={false} notice={null} onOpen={jest.fn()} onToggleReminder={jest.fn()} onDismiss={onDismiss} />);
  fireEvent(screen.getByHintText('Explains this story'), 'accessibilityAction', { nativeEvent: { actionName: 'remove' } });
  expect(onDismiss).toHaveBeenCalledWith(deadline);
});

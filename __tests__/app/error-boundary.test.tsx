import { fireEvent, render, screen } from '@testing-library/react-native';

import { ErrorBoundary } from '@/app/_layout';

it('shows Try again instead of a frozen app, and tries again', () => {
  const retry = jest.fn(async () => {});
  render(<ErrorBoundary error={new Error('boom')} retry={retry} />);
  expect(screen.getByText('Something went wrong')).toBeTruthy();
  fireEvent.press(screen.getByText('Try again'));
  expect(retry).toHaveBeenCalled();
});

import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { LiveScore } from './LiveScore';

const eagles = { team: 'Eagles', text: 'Eagles 24, Colts 17', when: '4th' };
const sixers = { team: 'Sixers', text: 'Sixers 88, Celtics 91', when: '' };

describe('LiveScore', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('takes turns between games, and a tap says which', () => {
    const onPress = jest.fn();
    render(<LiveScore games={[eagles, sixers]} onPress={onPress} />);
    fireEvent.press(screen.getByLabelText('Live score: Eagles 24, Colts 17, 4th'));
    act(() => { jest.advanceTimersByTime(5000); });
    fireEvent.press(screen.getByLabelText('Live score: Sixers 88, Celtics 91'));
    act(() => { jest.advanceTimersByTime(5000); });
    expect(screen.getByText('Eagles 24, Colts 17')).toBeTruthy();
    expect(onPress.mock.calls).toEqual([['Eagles'], ['Sixers']]);
  });

  it('shows nothing with no games', () => {
    render(<LiveScore games={[]} onPress={jest.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { StyleSheet } from 'react-native';

import { AccentColor } from '@/constants/theme';
import { IlluminateButton } from './IlluminateButton';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
}));

describe('IlluminateButton', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });


  it('renders a lightbulb icon and label, and calls onPress when pressed', () => {
    const onPress = jest.fn();
    render(<IlluminateButton onPress={onPress} />);

    expect(screen.getByText('Illuminate')).toBeTruthy();
    expect(screen.UNSAFE_getByProps({ name: 'lightbulb' })).toBeTruthy();
    fireEvent.press(screen.getByTestId('illuminate-button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('brightens the background on hover in, and reverts on hover out - without changing the icon', () => {
    render(<IlluminateButton onPress={jest.fn()} />);
    const button = screen.getByTestId('illuminate-button');
    const flatStyle = () => StyleSheet.flatten(button.props.style);

    expect(flatStyle().backgroundColor).toBe(`${AccentColor}26`);

    fireEvent(button, 'hoverIn');
    expect(flatStyle().backgroundColor).toBe(`${AccentColor}59`);
    expect(screen.UNSAFE_getByProps({ name: 'lightbulb' })).toBeTruthy();

    fireEvent(button, 'hoverOut');
    expect(flatStyle().backgroundColor).toBe(`${AccentColor}26`);
    expect(screen.UNSAFE_getByProps({ name: 'lightbulb' })).toBeTruthy();
  });

  it('triggers a light haptic on pressIn, so a real tap has tactile feedback on mobile', () => {
    render(<IlluminateButton onPress={jest.fn()} />);
    const button = screen.getByTestId('illuminate-button');

    fireEvent(button, 'pressIn');

    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
  });
});

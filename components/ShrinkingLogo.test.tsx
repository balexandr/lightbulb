import { fireEvent, render, screen } from '@testing-library/react-native';

import { ShrinkingLogo } from './ShrinkingLogo';

describe('ShrinkingLogo', () => {
  it('is just the name at the top of the page', () => {
    const onPressBulb = jest.fn();
    render(<ShrinkingLogo compact={false} onPressBulb={onPressBulb} />);
    fireEvent.press(screen.getByLabelText('Lightbulb'));
    expect(onPressBulb).not.toHaveBeenCalled();
  });

  it('goes back to the top once it is the bulb', () => {
    const onPressBulb = jest.fn();
    render(<ShrinkingLogo compact onPressBulb={onPressBulb} />);
    fireEvent.press(screen.getByLabelText('Back to top'));
    expect(onPressBulb).toHaveBeenCalled();
  });
});

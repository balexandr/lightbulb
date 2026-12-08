import { render, screen } from '@testing-library/react-native';

import { TitleDiffToken } from '@/utils/storyClustering';
import { WordDiff } from './WordDiff';

describe('WordDiff', () => {
  it('renders every token\'s text, reconstructing the original string', () => {
    const tokens: TitleDiffToken[] = [
      { text: 'Senate', shared: true },
      { text: ' ', shared: true },
      { text: 'passes', shared: true },
      { text: ' ', shared: true },
      { text: 'bill', shared: false },
    ];

    render(<WordDiff tokens={tokens} />);

    expect(screen.getByText('Senate')).toBeTruthy();
    expect(screen.getByText('passes')).toBeTruthy();
    expect(screen.getByText('bill')).toBeTruthy();
  });

  it('renders an empty token list without throwing', () => {
    render(<WordDiff tokens={[]} />);
    // Nothing to assert on beyond "didn't crash" - there's no text to find.
  });
});

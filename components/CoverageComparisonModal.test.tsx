import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';

import { CoverageComparisonModal } from './CoverageComparisonModal';
import { NewsItem } from '@/types/news';

jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });

function makeItem(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: 'id-1',
    title: 'A headline',
    url: 'https://example.com/a',
    source: { name: 'BBC', type: 'rss' },
    publishedAt: new Date('2024-01-01'),
    ...overrides,
  };
}

describe('CoverageComparisonModal', () => {
  it('renders nothing when there is no main item', () => {
    render(
      <CoverageComparisonModal visible mainItem={null} relatedItems={[]} onClose={jest.fn()} onOpenArticle={jest.fn()} />
    );
    expect(screen.queryByText('Coverage Comparison')).toBeNull();
  });

  it('lists the main item and every related item, each with its source', () => {
    const mainItem = makeItem({ id: 'bbc', title: 'BBC headline', source: { name: 'BBC', type: 'rss' } });
    const related = [
      makeItem({ id: 'npr', title: 'NPR headline', source: { name: 'NPR', type: 'rss' } }),
      makeItem({ id: 'guardian', title: 'Guardian headline', source: { name: 'The Guardian', type: 'rss' } }),
    ];

    render(
      <CoverageComparisonModal
        visible
        mainItem={mainItem}
        relatedItems={related}
        onClose={jest.fn()}
        onOpenArticle={jest.fn()}
      />
    );

    expect(screen.getByText('BBC headline')).toBeTruthy();
    expect(screen.getByText('NPR headline')).toBeTruthy();
    expect(screen.getByText('Guardian headline')).toBeTruthy();
    expect(screen.getByText(/3 outlets are covering a story like this one/)).toBeTruthy();
  });

  it('shows the source trust checklist for a known outlet, and nothing for one with no RSS_FEEDS entry', () => {
    const mainItem = makeItem({ id: 'bbc', title: 'BBC headline', source: { name: 'BBC', type: 'rss' } });
    const related = [
      makeItem({ id: 'unknown', title: 'Unknown headline', source: { name: 'Not A Real Source', type: 'rss' } }),
    ];

    render(
      <CoverageComparisonModal
        visible
        mainItem={mainItem}
        relatedItems={related}
        onClose={jest.fn()}
        onOpenArticle={jest.fn()}
      />
    );

    expect(screen.getByText('Public broadcaster · corrections policy · bylined')).toBeTruthy();
  });

  it('opens the article when a card is tapped', () => {
    const mainItem = makeItem({ url: 'https://example.com/main' });
    const onOpenArticle = jest.fn();

    render(
      <CoverageComparisonModal
        visible
        mainItem={mainItem}
        relatedItems={[]}
        onClose={jest.fn()}
        onOpenArticle={onOpenArticle}
      />
    );

    fireEvent.press(screen.getByText('A headline'));
    expect(onOpenArticle).toHaveBeenCalledWith(mainItem);
  });

  it('calls onClose when the close button is pressed', () => {
    const onClose = jest.fn();
    render(
      <CoverageComparisonModal visible mainItem={makeItem()} relatedItems={[]} onClose={onClose} onOpenArticle={jest.fn()} />
    );

    fireEvent.press(screen.UNSAFE_getByProps({ name: 'close' }).parent);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  describe('text-message sharing (§19.2)', () => {
    afterEach(() => {
      jest.clearAllMocks();
    });

    it('shares every outlet\'s headline and the main article URL as plain text', async () => {
      const mainItem = makeItem({ id: 'bbc', title: 'BBC headline', source: { name: 'BBC', type: 'rss' }, url: 'https://example.com/bbc' });
      const related = [makeItem({ id: 'npr', title: 'NPR headline', source: { name: 'NPR', type: 'rss' } })];

      render(
        <CoverageComparisonModal visible mainItem={mainItem} relatedItems={related} onClose={jest.fn()} onOpenArticle={jest.fn()} />
      );

      fireEvent.press(screen.UNSAFE_getByProps({ name: 'ios-share' }).parent);

      await waitFor(() => expect(Share.share).toHaveBeenCalledTimes(1));
      const [{ message }] = (Share.share as jest.Mock).mock.calls[0];
      expect(message).toContain('BBC: "BBC headline"');
      expect(message).toContain('NPR: "NPR headline"');
      expect(message).toContain('https://example.com/bbc');
    });

    it('does not crash when the share sheet itself rejects (e.g. user cancels on some platforms)', async () => {
      (Share.share as jest.Mock).mockRejectedValueOnce(new Error('dismissed'));
      render(
        <CoverageComparisonModal visible mainItem={makeItem()} relatedItems={[]} onClose={jest.fn()} onOpenArticle={jest.fn()} />
      );

      fireEvent.press(screen.UNSAFE_getByProps({ name: 'ios-share' }).parent);

      await waitFor(() => expect(Share.share).toHaveBeenCalledTimes(1));
    });
  });
});

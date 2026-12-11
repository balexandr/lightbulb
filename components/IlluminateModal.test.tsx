import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';

import { IlluminateModal } from './IlluminateModal';

const explanation = {
  summary: 'The summary.',
  impact: 'The impact.',
};

describe('IlluminateModal', () => {
  it('shows a loading indicator while loading', () => {
    render(<IlluminateModal visible title="A headline" loading onClose={jest.fn()} />);
    expect(screen.getByText('Illuminating this story...')).toBeTruthy();
    expect(screen.queryByText('The summary.')).toBeNull();
  });

  it('renders every section of the explanation once loaded', () => {
    render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} />);

    expect(screen.getByText('The summary.')).toBeTruthy();
    expect(screen.getByText('The impact.')).toBeTruthy();
  });

  it("shows the outlet's own line as just that", () => {
    const onOpenArticle = jest.fn();
    render(<IlluminateModal visible title="A headline" sourceName="The Sixer Sense" team="Sixers" explanation={{ summary: 'A dud.', impact: '', basis: 'blurb' }} onOpenArticle={onOpenArticle} onClose={jest.fn()} />);
    expect(screen.getByText('A dud.')).toBeTruthy();
    expect(screen.getByText("That's all The Sixer Sense shares with apps like this one.")).toBeTruthy();
    expect(screen.queryByText(/can be wrong/)).toBeNull();
    expect(screen.queryByText(/What It Means/)).toBeNull();
    fireEvent.press(screen.getByText('Read the full story at The Sixer Sense'));
    expect(onOpenArticle).toHaveBeenCalled();
  });

  it('warns that explanations can be wrong', () => {
    render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} />);
    expect(screen.getByText(/can be wrong and aren't financial, legal, or medical advice/)).toBeTruthy();
  });

  it('says what the explanation was built from', () => {
    const { rerender } = render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} />);
    expect(screen.getByText(/not the full article/)).toBeTruthy();

    rerender(<IlluminateModal visible title="A headline" explanation={{ ...explanation, basis: 'article' }} onClose={jest.fn()} />);
    expect(screen.getByText('Based on the full article.')).toBeTruthy();

    rerender(<IlluminateModal visible title="A headline" explanation={{ ...explanation, basis: 'headline' }} onClose={jest.fn()} />);
    expect(screen.getByText(/headline only/)).toBeTruthy();
 
    rerender(<IlluminateModal visible title="A headline" explanation={{ ...explanation, basis: 'summary', outlets: 3 }} onClose={jest.fn()} />);
    expect(screen.getByText('Based on headlines and short summaries from 3 outlets, not the full articles.')).toBeTruthy();
  });

  it('falls back to a neutral line when the relevance layer is blank', () => {
    render(
      <IlluminateModal
        visible
        title="A headline"
        explanation={{ summary: 'The summary.', impact: '   ' }}
        onClose={jest.fn()}
      />
    );

    expect(screen.getByText('No specific personal relevance identified for your stated preferences.')).toBeTruthy();
  });

  describe('"where the sides stand" (Pro)', () => {
    const sides = [
      { group: 'Supporters of the law', position: 'They argue it keeps voter rolls accurate.' },
      { group: 'Voting-rights groups', position: 'They argue it keeps eligible people from voting.' },
    ];

    it('lists each side with its argument and a no-side note', () => {
      render(<IlluminateModal visible title="A headline" explanation={{ ...explanation, sides }} onClose={jest.fn()} />);

      expect(screen.getByText('Where the Sides Stand')).toBeTruthy();
      expect(screen.getByText('Supporters of the law')).toBeTruthy();
      expect(screen.getByText('They argue it keeps eligible people from voting.')).toBeTruthy();
      expect(screen.getByText(/Lightbulb doesn.t take a side/)).toBeTruthy();
    });

    it('shows nothing for a story that is not a contested question', () => {
      render(<IlluminateModal visible title="A headline" explanation={{ ...explanation, sides: [] }} onClose={jest.fn()} />);
      expect(screen.queryByText(/Where the Sides Stand/)).toBeNull();
    });

    it('shows a locked row that opens the upgrade for non-Pro readers', () => {
      const onUpgrade = jest.fn();
      render(<IlluminateModal visible title="A headline" explanation={{ ...explanation, sidesLocked: true }} onUpgrade={onUpgrade} onClose={jest.fn()} />);

      fireEvent.press(screen.getByLabelText(/Where the sides stand, part of Lightbulb Pro/));
      expect(onUpgrade).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Supporters of the law')).toBeNull();
    });
  });

  describe('source trust (§17.2, replacing AI-generated credibility text)', () => {
    it('renders the static trust checklist for a known source', () => {
      render(
        <IlluminateModal visible title="A headline" sourceName="BBC" explanation={explanation} onClose={jest.fn()} />
      );

      expect(screen.getByText(/Public broadcaster/)).toBeTruthy();
      expect(screen.getByText('Self-assessed, not independently verified.')).toBeTruthy();
    });

    it('shows a Reddit-specific line for r/ sources, which have no RSS_FEEDS entry', () => {
      render(
        <IlluminateModal
          visible
          title="A headline"
          sourceName="r/worldnews"
          explanation={explanation}
          onClose={jest.fn()}
        />
      );

      expect(screen.getByText(/community discussions/i)).toBeTruthy();
    });

    it('falls back gracefully when no source name is given', () => {
      render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} />);

      expect(screen.getByText('No trust signals on file yet for this source.')).toBeTruthy();
    });
  });

  it('shows the cache badge only when fromCache is true and not loading', () => {
    render(<IlluminateModal visible title="A headline" explanation={explanation} fromCache onClose={jest.fn()} />);
    expect(screen.getByText('Cached explanation')).toBeTruthy();
  });

  it('hides the cache badge while still loading', () => {
    render(<IlluminateModal visible title="A headline" loading fromCache onClose={jest.fn()} />);
    expect(screen.queryByText('Cached explanation')).toBeNull();
  });

  it('shows an error state when there is no explanation and it is not loading', () => {
    const onRetry = jest.fn();
    render(<IlluminateModal visible title="A headline" onClose={jest.fn()} onRetry={onRetry} />);
    expect(screen.getByText(/Couldn't load the explanation/)).toBeTruthy();
    fireEvent.press(screen.getByText('Try again'));
    expect(onRetry).toHaveBeenCalled();
  });

  it('links to the original story, even when the explanation failed', () => {
    const onOpenArticle = jest.fn();
    const { rerender } = render(<IlluminateModal visible title="A headline" sourceName="BBC" explanation={explanation} onClose={jest.fn()} onOpenArticle={onOpenArticle} />);
    fireEvent.press(screen.getByText('Read the full story at BBC'));
    rerender(<IlluminateModal visible title="A headline" sourceName="BBC" onClose={jest.fn()} onOpenArticle={onOpenArticle} />);
    fireEvent.press(screen.getByText('Read the full story at BBC'));
    expect(onOpenArticle).toHaveBeenCalledTimes(2);
  });

  it('calls onClose when the close button is pressed', () => {
    const onClose = jest.fn();
    render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={onClose} />);

    fireEvent.press(screen.UNSAFE_getByProps({ name: 'close' }).parent);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  describe('"share this explanation"', () => {
    afterEach(() => {
      jest.clearAllMocks();
    });

    it('does not show the share affordance before an explanation exists', () => {
      render(<IlluminateModal visible title="A headline" loading onClose={jest.fn()} />);
      expect(screen.queryByLabelText('Share this explanation')).toBeNull();
    });

    it('shares the headline, summary, impact, and article URL as plain text', async () => {
      jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });

      render(
        <IlluminateModal
          visible
          title="A headline"
          url="https://example.com/a"
          explanation={explanation}
          onClose={jest.fn()}
        />
      );

      fireEvent.press(screen.getByLabelText('Share this explanation'));

      await waitFor(() => expect(Share.share).toHaveBeenCalledTimes(1));
      const [{ message }] = (Share.share as jest.Mock).mock.calls[0];
      expect(message).toContain('A headline');
      expect(message).toContain('The summary.');
      expect(message).toContain('The impact.');
      expect(message).toContain('https://example.com/a');
    });

    it('does not crash when the share sheet itself rejects (e.g. user cancels on some platforms)', async () => {
      jest.spyOn(Share, 'share').mockRejectedValueOnce(new Error('dismissed'));

      render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} />);

      fireEvent.press(screen.getByLabelText('Share this explanation'));

      await waitFor(() => expect(Share.share).toHaveBeenCalledTimes(1));
    });
  });

  describe('"flag this explanation" (§18.5)', () => {
    it('does not show the flag affordance when onFlag is not provided', () => {
      render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} />);
      expect(screen.queryByText('Flag this explanation')).toBeNull();
    });

    it('opens a reason picker when the flag affordance is tapped', () => {
      render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} onFlag={jest.fn()} />);

      fireEvent.press(screen.getByText('Flag this explanation'));

      expect(screen.getByText('Wrong')).toBeTruthy();
      expect(screen.getByText('Off')).toBeTruthy();
      expect(screen.getByText('Too persuasive')).toBeTruthy();
    });

    it('disables submit until a reason is selected', () => {
      render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} onFlag={jest.fn()} />);

      fireEvent.press(screen.getByText('Flag this explanation'));
      fireEvent.press(screen.getByText('Submit flag'));

      expect(screen.getByText('Submit flag')).toBeTruthy();
      expect(screen.queryByText('Thanks — this has been flagged.')).toBeNull();
    });

    it('submits the selected reason and optional free text, then shows a confirmation', async () => {
      const onFlag = jest.fn().mockResolvedValue(undefined);
      render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} onFlag={onFlag} />);

      fireEvent.press(screen.getByText('Flag this explanation'));
      fireEvent.press(screen.getByText('Too persuasive'));
      fireEvent.changeText(screen.getByPlaceholderText('Add details (optional)'), 'This nudged an opinion.');
      fireEvent.press(screen.getByText('Submit flag'));

      await waitFor(() => expect(screen.getByText('Thanks — this has been flagged.')).toBeTruthy());
      expect(onFlag).toHaveBeenCalledWith('too_persuasive', 'This nudged an opinion.');
    });

    it('submits without free text when none is entered', async () => {
      const onFlag = jest.fn().mockResolvedValue(undefined);
      render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} onFlag={onFlag} />);

      fireEvent.press(screen.getByText('Flag this explanation'));
      fireEvent.press(screen.getByText('Wrong'));
      fireEvent.press(screen.getByText('Submit flag'));

      await waitFor(() => expect(onFlag).toHaveBeenCalledWith('wrong', undefined));
    });
  });

  describe('"show your work" transparency section', () => {
    it('names the bucket values that shaped the relevance layer', () => {
      render(
        <IlluminateModal
          visible
          title="A headline"
          explanation={explanation}
          bucket={{ age: '25-34', stance: 'progressive', region: 'unspecified', gender: 'unspecified' }}
          onClose={jest.fn()}
        />
      );

      expect(screen.getByText('Shown because: age 25-34, progressive-leaning.')).toBeTruthy();
    });

    it('explains a fully unspecified bucket as a general explanation', () => {
      render(
        <IlluminateModal
          visible
          title="A headline"
          explanation={explanation}
          bucket={{ age: 'unspecified', stance: 'unspecified', region: 'unspecified', gender: 'unspecified' }}
          onClose={jest.fn()}
        />
      );

      expect(
        screen.getByText('Shown because: none of your preferences were used, so this is a general explanation.')
      ).toBeTruthy();
    });

    it('names gender alongside the other bucket values when set', () => {
      render(
        <IlluminateModal
          visible
          title="A headline"
          explanation={explanation}
          bucket={{ age: 'unspecified', stance: 'unspecified', region: 'unspecified', gender: 'woman' }}
          onClose={jest.fn()}
        />
      );

      expect(screen.getByText('Shown because: woman.')).toBeTruthy();
    });

    it('always shows the data-sent disclosure, regardless of bucket', () => {
      render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} />);

      expect(screen.getByText(/We send Claude this headline/)).toBeTruthy();
    });
  });

  describe('"compare how this reads" lens peeking (§19.1 - must never generate)', () => {
    it('does not render the section at all when onPeekLens is not provided', () => {
      render(<IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} />);
      expect(screen.queryByText('Compare How This Reads')).toBeNull();
    });

    it('shows a chip for every preset lens except the one matching the reader\'s own current bucket', () => {
      render(
        <IlluminateModal
          visible
          title="A headline"
          explanation={explanation}
          bucket={{ age: '25-34', stance: 'progressive', region: 'unspecified', gender: 'unspecified' }}
          onClose={jest.fn()}
          onPeekLens={jest.fn()}
        />
      );

      expect(screen.getByText('General (no preferences set)')).toBeTruthy();
      expect(screen.getByText('Conservative, 55-64')).toBeTruthy();
      expect(screen.queryByText('Progressive, 25-34')).toBeNull();
    });

    it('never calls onPeekLens until a chip is tapped', () => {
      const onPeekLens = jest.fn();
      render(
        <IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} onPeekLens={onPeekLens} />
      );
      expect(onPeekLens).not.toHaveBeenCalled();
    });

    it('shows a loading state, then the plain-text result, for a non-general lens', async () => {
      const onPeekLens = jest.fn().mockResolvedValue({ impact: 'Reads very differently to this group.' });
      render(
        <IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} onPeekLens={onPeekLens} />
      );

      fireEvent.press(screen.getByText('Conservative, 55-64'));

      await waitFor(() => expect(screen.getByText(/How this reads to a Conservative, 55-64 reader/)).toBeTruthy());
      expect(screen.getByText('Reads very differently to this group.')).toBeTruthy();
      expect(onPeekLens).toHaveBeenCalledWith({ age: '55-64', stance: 'conservative', region: 'unspecified', gender: 'unspecified' });
    });

    it('shows a word-diff against the current explanation for the general lens', async () => {
      const onPeekLens = jest.fn().mockResolvedValue({ impact: 'The impact differs here.' });
      render(
        <IlluminateModal
          visible
          title="A headline"
          explanation={{ summary: 'S.', impact: 'The impact.' }}
          onClose={jest.fn()}
          onPeekLens={onPeekLens}
        />
      );

      fireEvent.press(screen.getByText('General (no preferences set)'));

      await waitFor(() => expect(screen.getByText('Without your preferences:')).toBeTruthy());
      // The diffed render splits text into word spans - assert the shared
      // and the differing words are all present, rather than one merged string.
      expect(screen.getByText('The')).toBeTruthy();
      expect(screen.getByText('differs')).toBeTruthy();
      expect(screen.getByText('here.')).toBeTruthy();
    });

    it('shows a plain "nothing to compare" state when the peek comes back empty, without ever faking content', async () => {
      const onPeekLens = jest.fn().mockResolvedValue(null);
      render(
        <IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} onPeekLens={onPeekLens} />
      );

      fireEvent.press(screen.getByText('General (no preferences set)'));

      await waitFor(() => expect(screen.getByText('Not generated for this article yet - nothing to compare.')).toBeTruthy());
    });

    it('collapses an already-shown result when its chip is tapped again', async () => {
      const onPeekLens = jest.fn().mockResolvedValue({ impact: 'Some other view.' });
      render(
        <IlluminateModal visible title="A headline" explanation={explanation} onClose={jest.fn()} onPeekLens={onPeekLens} />
      );

      fireEvent.press(screen.getByText('Conservative, 55-64'));
      await waitFor(() => expect(screen.getByText('Some other view.')).toBeTruthy());

      fireEvent.press(screen.getByText('Conservative, 55-64'));
      expect(screen.queryByText('Some other view.')).toBeNull();
    });
  });
});

import AsyncStorage from '@react-native-async-storage/async-storage';

import { saved, savedStory, storyToSave } from './saved';
import { NewsItem } from '@/types/news';

const story = { id: '1', title: 'Council passes budget', url: 'https://whyy.org/a', source: { name: 'WHYY', icon: '', type: 'rss' }, publishedAt: new Date('2026-12-16T12:00:00Z'), domain: 'whyy.org' } as NewsItem;

describe('saved', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    saved.reset();
  });

  it('saves, un-saves, and tells listeners', async () => {
    const heard = jest.fn();
    const unsubscribe = saved.subscribe(heard);
    expect(await saved.toggle(storyToSave(story))).toBe(true);
    expect((await saved.all()).map(item => item.url)).toEqual(['https://whyy.org/a']);
    expect(await saved.toggle(storyToSave(story))).toBe(false);
    expect(await saved.all()).toEqual([]);
    expect(heard).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it('keeps them across launches, newest first', async () => {
    await saved.toggle(storyToSave(story));
    await saved.toggle({ url: 'https://guide.michelin.com/x', kind: 'place', title: 'Vetri' });
    saved.reset();
    expect((await saved.all()).map(item => item.title)).toEqual(['Vetri', 'Council passes budget']);
  });

  it('opens a saved story as it was', async () => {
    await saved.toggle(storyToSave(story));
    const [item] = await saved.all();
    expect(savedStory(item)).toMatchObject({ title: 'Council passes budget', url: 'https://whyy.org/a', source: { name: 'WHYY' }, domain: 'whyy.org', publishedAt: story.publishedAt });
  });
});

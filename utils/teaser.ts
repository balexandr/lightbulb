import { SectionId } from '@/constants/sections';
import { NewsItem } from '@/types/news';
import { awardLabel, FoodAndDrink, foodStoryItem } from '@/utils/food';
import { clockTime, GoingOut, quizzoOn, WEEKDAYS } from '@/utils/goingOut';

// When there's no "What affects you today", the front page offers a taste
// of the city's other pages instead: a row each, turning through a few of
// the page's top things. Tapping opens the thing shown: the story, or the
// show's or restaurant's page; quizzo, which is no one thing, opens the page.

export interface TeaserItem {
  label: string;
  text: string;
  article?: NewsItem;
  link?: string;
}

export interface Teaser {
  section: SectionId;
  items: TeaserItem[];
}

// The sports page's stories, by team, as the page arranges them.
export interface SportsGroup {
  label: string;
  items: NewsItem[];
}

const MAX = 4;
const ymd = (date: Date) => date.toLocaleDateString('en-CA');

function goingOutItems(listings: GoingOut, now: Date): TeaserItem[] {
  const today = ymd(now);
  const hour = `${String(now.getHours()).padStart(2, '0')}:00`;
  const events = listings.events.filter(event => event.name?.trim());
  const tonight = events
    .filter(event => event.date === today && (!event.time || event.time >= hour))
    .sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))
    .map(show => ({ label: 'Tonight', text: [show.name, show.venue, show.time && clockTime(show.time)].filter(Boolean).join(' · '), link: show.url }));
  const quizzo = quizzoOn(listings.quizzo ?? [], WEEKDAYS[now.getDay()]);
  const trivia = quizzo.length ? [{ label: 'Tonight', text: `Quizzo at ${quizzo.length} ${quizzo.length === 1 ? 'bar' : 'bars'}` }] : [];
  const later = events.filter(event => event.date > today).map(show => ({ label: 'Coming Up', text: [show.name, show.venue].filter(Boolean).join(' · '), link: show.url }));
  return [...tonight.slice(0, MAX - trivia.length), ...trivia, ...later].slice(0, MAX);
}

function foodItems(listings: FoodAndDrink): TeaserItem[] {
  const stories = (kind: string, label: string) => listings.stories.filter(story => story.kind === kind).map(story => ({ label, text: story.title, article: foodStoryItem(story) }));
  const picks = listings.picks.filter(pick => pick.name?.trim()).slice(0, 2).map(pick => ({ label: "Critics' Pick", text: `${pick.name} · ${awardLabel(pick.award)}`, link: pick.guide }));
  return [...stories('opened', 'Just Opened'), ...stories('opening', 'Coming Soon'), ...picks].slice(0, MAX);
}

// Each team's top story.
function sportsItems(groups: SportsGroup[]): TeaserItem[] {
  return groups.flatMap(group => (group.items[0]?.title?.trim() ? [{ label: group.label, text: group.items[0].title, article: group.items[0] }] : [])).slice(0, MAX);
}

export function teasers(goingOut: GoingOut | null, food: FoodAndDrink | null, now: Date, sports: SportsGroup[] = []): Teaser[] {
  const rows: Teaser[] = [
    { section: 'going-out', items: goingOut ? goingOutItems(goingOut, now) : [] },
    { section: 'food', items: food ? foodItems(food) : [] },
    { section: 'sports', items: sportsItems(sports) },
  ];
  // Nothing shown blank: an item needs words, a row needs an item.
  return rows.map(row => ({ ...row, items: row.items.filter(item => item.label.trim() && item.text.trim()) })).filter(row => row.items.length > 0);
}

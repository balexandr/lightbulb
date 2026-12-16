import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { FOOD_FEEDS } from '@/constants/foodSources';
import { MICHELIN_CITIES } from '@/constants/michelinCities';
import { teamsFor } from '@/constants/sports';

// The paper's sections, in page order. To add one: give it an entry here
// and a page in app/index.tsx.
export type SectionId = 'front' | 'neighborhood' | 'sports' | 'going-out' | 'food' | 'games';

export interface PaperSection {
  id: SectionId;
  label: string;
  // The name across the top of its first page.
  masthead: string;
}

const SECTIONS: PaperSection[] = [
  { id: 'front', label: 'Front Page', masthead: 'Lightbulb' },
  // Named for the reader's own: see sectionsFor.
  { id: 'neighborhood', label: 'Neighborhood', masthead: 'Neighborhood' },
  { id: 'sports', label: 'Sports', masthead: 'Sports' },
  { id: 'going-out', label: 'Going Out', masthead: 'Going Out' },
  { id: 'food', label: 'Food & Drink', masthead: 'Food & Drink' },
  // The puzzle page, in every city: last, as in the paper.
  { id: 'games', label: 'Games', masthead: 'Games' },
];

// The sections this reader gets: no sports without a team to follow, and
// no Going Out without a city to go out in, and no Food & Drink without
// food news or the Guide there. The reader's neighborhood gets a page,
// under its own name, once they've picked it.
export function sectionsFor(region: Region | 'unspecified', hiddenTeams?: string[], neighborhood?: string | null): PaperSection[] {
  return SECTIONS.filter(
    section =>
      (section.id !== 'neighborhood' || !!neighborhood) &&
      (section.id !== 'sports' || teamsFor(region, hiddenTeams).length > 0) &&
      (section.id !== 'going-out' || CITY_REGIONS.includes(region as Region)) &&
      (section.id !== 'food' || !!FOOD_FEEDS[region as Region] || MICHELIN_CITIES.includes(region as Region))
  ).map(section => (section.id === 'neighborhood' && neighborhood ? { ...section, label: neighborhood, masthead: neighborhood } : section));
}

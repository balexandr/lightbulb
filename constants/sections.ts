import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { FOOD_FEEDS } from '@/constants/foodSources';
import { MICHELIN_CITIES } from '@/constants/michelinCities';
import { teamsFor } from '@/constants/sports';

// The paper's sections, in page order. To add one: give it an entry here
// and a page in app/index.tsx.
export type SectionId = 'front' | 'sports' | 'going-out' | 'food';

export interface PaperSection {
  id: SectionId;
  label: string;
  // The name across the top of its first page.
  masthead: string;
}

const SECTIONS: PaperSection[] = [
  { id: 'front', label: 'Front Page', masthead: 'Lightbulb' },
  { id: 'sports', label: 'Sports', masthead: 'Sports' },
  { id: 'going-out', label: 'Going Out', masthead: 'Going Out' },
  { id: 'food', label: 'Food & Drink', masthead: 'Food & Drink' },
];

// The sections this reader gets: no sports without a team to follow, and
// no Going Out without a city to go out in, and no Food & Drink without
// food news or the Guide there.
export function sectionsFor(region: Region | 'unspecified', hiddenTeams?: string[]): PaperSection[] {
  return SECTIONS.filter(
    section =>
      (section.id !== 'sports' || teamsFor(region, hiddenTeams).length > 0) &&
      (section.id !== 'going-out' || CITY_REGIONS.includes(region as Region)) &&
      (section.id !== 'food' || !!FOOD_FEEDS[region as Region] || MICHELIN_CITIES.includes(region as Region))
  );
}

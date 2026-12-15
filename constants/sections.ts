import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { teamsFor } from '@/constants/sports';

// The paper's sections, in page order. To add one: give it an entry here
// and a page in app/index.tsx.
export type SectionId = 'front' | 'sports' | 'going-out';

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
];

// The sections this reader gets: no sports without a team to follow, and
// no Going Out without a city to go out in.
export function sectionsFor(region: Region | 'unspecified', hiddenTeams?: string[]): PaperSection[] {
  return SECTIONS.filter(
    section =>
      (section.id !== 'sports' || teamsFor(region, hiddenTeams).length > 0) &&
      (section.id !== 'going-out' || CITY_REGIONS.includes(region as Region))
  );
}

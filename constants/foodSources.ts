import { Region } from '@/constants/newsConfig';

// Local food news, as RSS: headlines and links only. Eater's city sites
// (each checked live 2026-12-15) and Philadelphia magazine's Foobooz.
export interface FoodFeed {
  outlet: string;
  url: string;
}

const eater = (site: string, name: string): FoodFeed => ({ outlet: `Eater ${name}`, url: `https://${site}.eater.com/rss/index.xml` });

export const FOOD_FEEDS: Partial<Record<Region, FoodFeed[]>> = {
  philadelphia: [eater('philly', 'Philly'), { outlet: 'Foobooz', url: 'https://www.phillymag.com/foobooz/feed/' }],
  'new-york': [eater('ny', 'NY')],
  chicago: [eater('chicago', 'Chicago')],
  'los-angeles': [eater('la', 'LA')],
  'bay-area': [eater('sf', 'SF')],
  'washington-dc': [eater('dc', 'DC')],
  boston: [eater('boston', 'Boston')],
  atlanta: [eater('atlanta', 'Atlanta')],
  austin: [eater('austin', 'Austin')],
  houston: [eater('houston', 'Houston')],
  dallas: [eater('dallas', 'Dallas')],
  denver: [eater('denver', 'Denver')],
  detroit: [eater('detroit', 'Detroit')],
  miami: [eater('miami', 'Miami')],
  nashville: [eater('nashville', 'Nashville')],
  'las-vegas': [eater('vegas', 'Vegas')],
  'new-orleans': [eater('nola', 'New Orleans')],
  portland: [eater('pdx', 'Portland')],
  seattle: [eater('seattle', 'Seattle')],
  minneapolis: [eater('twincities', 'Twin Cities')],
  charlotte: [eater('carolinas', 'Carolinas')],
  raleigh: [eater('carolinas', 'Carolinas')],
  'san-diego': [eater('sandiego', 'San Diego')],
};

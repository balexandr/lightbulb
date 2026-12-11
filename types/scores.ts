import { Sport } from '@/constants/sports';

export interface Game {
  sport: Sport;
  // As the score service names them: "Philadelphia Eagles".
  home: string;
  away: string;
  // Short: "Eagles".
  homeShort: string;
  awayShort: string;
  homeScore: number;
  awayScore: number;
  live: boolean;
  // "4th, 2:11", "Halftime", "Final".
  detail: string;
  // The only football on, so for everyone: "Thursday Night".
  national?: string;
}

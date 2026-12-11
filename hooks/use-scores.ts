import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { Region } from '@/constants/newsConfig';
import { teamsFor } from '@/constants/sports';
import { Game } from '@/types/scores';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';

const CHECK_MS = 60 * 1000;
// Better none than an old one that looks live.
const STALE_MS = 10 * 60 * 1000;

// Today's games in the city's sports, and football, kept up to date while the app's open.
export function useScores(wanted: boolean, region: Region | 'unspecified', hiddenTeams: string[]): Game[] {
  const [games, setGames] = useState<Game[]>([]);
  const loadedAt = useRef(0);
  const followed = teamsFor(region, hiddenTeams).map(team => team.sport);
  // The big football game is for every city, unless they turned theirs off.
  const football = followed.length > 0 && (followed.includes('football') || !teamsFor(region).some(team => team.sport === 'football'));
  const sports = [...new Set(football ? [...followed, 'football'] : followed)].sort().join();

  useEffect(() => {
    if (!wanted || !sports) return;
    let current = true;
    const load = async () => {
      try {
        const response = await fetch(`${getApiBaseUrl()}/api/scores?sports=${sports}`);
        if (!response.ok) throw new Error(`Scores request failed (${response.status})`);
        const body: { games: Game[] } = await response.json();
        if (!current) return;
        loadedAt.current = Date.now();
        const found = body.games ?? [];
        setGames(before => (JSON.stringify(before) === JSON.stringify(found) ? before : found));
      } catch (error: any) {
        logger.info('Could not load scores:', error?.message);
        if (current && Date.now() - loadedAt.current > STALE_MS) setGames([]);
      }
    };
    load();
    const timer = setInterval(() => AppState.currentState !== 'background' && load(), CHECK_MS);
    const subscription = AppState.addEventListener('change', state => state === 'active' && load());
    return () => {
      current = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, [wanted, sports]);

  return games;
}

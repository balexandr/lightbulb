import { useCallback, useEffect, useRef, useState } from 'react';

import { Region } from '@/constants/newsConfig';
import { sportsService } from '@/services/sportsService';
import { NewsItem } from '@/types/news';

// Loads the sports page once it's wanted, and again when the reader's city
// or teams change.
export function useSportsNews(wanted: boolean, region: Region | 'unspecified', hiddenTeams: string[]) {
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);
  const key = `${region}|${hiddenTeams.join()}`;

  // Not another city's, while this one's load.
  useEffect(() => {
    setItems([]);
  }, [region]);

  const load = useCallback(
    async (force = false) => {
      const run = ++latest.current;
      const found = await sportsService.getNews(region, hiddenTeams, { force });
      if (run !== latest.current) return;
      setItems(found);
      setLoading(false);
      setRefreshing(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  );

  useEffect(() => {
    if (!wanted) return;
    setLoading(true);
    load();
  }, [wanted, load]);

  const refresh = () => {
    setRefreshing(true);
    load(true);
  };

  return { items, loading, refreshing, refresh };
}

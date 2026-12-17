import { useEffect, useMemo, useState } from 'react';

import { saved, SavedItem } from '@/services/saved';

// What the reader has saved, kept current as they save and un-save.
export function useSaved() {
  const [items, setItems] = useState<SavedItem[]>([]);

  useEffect(() => {
    let current = true;
    saved.all().then(all => current && setItems(all));
    const unsubscribe = saved.subscribe(setItems);
    return () => {
      current = false;
      unsubscribe();
    };
  }, []);

  const urls = useMemo(() => new Set(items.map(item => item.url)), [items]);
  return { items, isSaved: (url: string) => urls.has(url) };
}

import { useEffect, useState } from 'react';

// True once `ready` has held for `delayMs`: so loads that can wait don't
// land all at once, just as the reader starts tapping around.
export function useSettled(ready: boolean, delayMs: number): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => setSettled(true), delayMs);
    return () => clearTimeout(timer);
  }, [ready, delayMs]);
  return settled;
}

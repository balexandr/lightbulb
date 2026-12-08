import { useCallback, useEffect, useState } from 'react';

import { featureFlagsService } from '@/services/featureFlagsService';
import { purchasesService } from '@/services/purchasesService';
import { DEFAULT_FEATURE_FLAGS } from '@/types/featureFlags';

export interface ProStatus {
  // Server says the free tier / Pro split is live.
  paywallEnabled: boolean;
  freeDailyLimit: number;
  isPro: boolean;
  // This build can sell Pro (native + RevenueCat key configured).
  storeAvailable: boolean;
  setIsPro: (isPro: boolean) => void;
}

// UI-only view of Pro status - the server enforces the real limits.
export function useProStatus(): ProStatus {
  const [paywallEnabled, setPaywallEnabled] = useState(DEFAULT_FEATURE_FLAGS.paywallEnabled);
  const [freeDailyLimit, setFreeDailyLimit] = useState(DEFAULT_FEATURE_FLAGS.freeDailyIlluminations);
  const [isPro, setIsProState] = useState(false);

  useEffect(() => {
    let active = true;
    featureFlagsService.getFlags().then(flags => {
      if (!active) return;
      setPaywallEnabled(flags.paywallEnabled);
      setFreeDailyLimit(flags.freeDailyIlluminations);
    });
    purchasesService.isPro().then(value => {
      if (active) setIsProState(value);
    });
    const unsubscribe = purchasesService.onProStatusChange(value => {
      if (active) setIsProState(value);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const setIsPro = useCallback((value: boolean) => setIsProState(value), []);

  return {
    paywallEnabled,
    freeDailyLimit,
    isPro,
    storeAvailable: purchasesService.isAvailable(),
    setIsPro,
  };
}

import { setUpTests } from 'react-native-reanimated';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default
);

// The real SDK pulls in native modules / an ESM web bundle - never load it
// in tests. Tests that care about purchase behavior override these fns.
jest.mock('react-native-purchases', () => {
  const Purchases = {
    configure: jest.fn(),
    getAppUserID: jest.fn().mockResolvedValue('$RCAnonymousID:test'),
    getCustomerInfo: jest.fn().mockResolvedValue({ entitlements: { active: {} } }),
    getOfferings: jest.fn().mockResolvedValue({ current: null }),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn().mockResolvedValue({ entitlements: { active: {} } }),
    addCustomerInfoUpdateListener: jest.fn(),
    removeCustomerInfoUpdateListener: jest.fn(),
  };
  return { __esModule: true, default: Purchases };
});

// Animations run on timers in tests, as they do where the screen is drawn.
setUpTests();

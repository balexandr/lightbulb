import AsyncStorage from '@react-native-async-storage/async-storage';
import Purchases from 'react-native-purchases';

// Platform is read at call time inside the service, so each test loads a
// fresh module with the OS and env it wants.
function loadService(os: 'ios' | 'web', iosKey?: string) {
  jest.resetModules();
  if (iosKey) process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY = iosKey;
  else delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
  jest.doMock('react-native', () => ({ Platform: { OS: os } }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('./purchasesService');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const sdk = require('react-native-purchases').default as jest.Mocked<typeof Purchases>;
  return { service: mod.purchasesService, sdk, hasProEntitlement: mod.hasProEntitlement };
}

const proInfo = { entitlements: { active: { pro: { identifier: 'pro' } } } };
const freeInfo = { entitlements: { active: {} } };

describe('purchasesService', () => {
  afterEach(async () => {
    jest.dontMock('react-native');
    delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
    await AsyncStorage.clear();
  });

  it('is unavailable on web and uses a stable local web: id', async () => {
    const { service, sdk } = loadService('web');

    expect(service.isAvailable()).toBe(false);
    const first = await service.getUserId();
    const second = await service.getUserId();

    expect(first).toMatch(/^web:/);
    expect(second).toBe(first);
    expect(sdk.configure).not.toHaveBeenCalled();
    expect(await service.isPro()).toBe(false);
    expect(await service.getPackages()).toEqual([]);
  });

  it('configures RevenueCat once on iOS and uses its app user id', async () => {
    const { service, sdk } = loadService('ios', 'appl_test');

    expect(service.isAvailable()).toBe(true);
    expect(await service.getUserId()).toBe('$RCAnonymousID:test');
    await service.getUserId();

    expect(sdk.configure).toHaveBeenCalledTimes(1);
    expect(sdk.configure).toHaveBeenCalledWith({ apiKey: 'appl_test' });
  });

  it('adds the Pro hint header only once the SDK reports Pro', async () => {
    const { service, sdk } = loadService('ios', 'appl_test');

    sdk.getCustomerInfo.mockResolvedValueOnce(freeInfo as any);
    await service.isPro();
    expect(await service.getRequestHeaders()).toEqual({ 'X-Lightbulb-User-Id': '$RCAnonymousID:test' });

    sdk.getCustomerInfo.mockResolvedValueOnce(proInfo as any);
    expect(await service.isPro()).toBe(true);
    expect(await service.getRequestHeaders()).toMatchObject({ 'X-Lightbulb-Pro-Hint': '1' });
  });

  it('reports a cancelled purchase without throwing', async () => {
    const { service, sdk } = loadService('ios', 'appl_test');
    sdk.purchasePackage.mockRejectedValueOnce({ userCancelled: true });

    expect(await service.purchase({} as any)).toBe('cancelled');
  });

  it('reports a successful purchase once the entitlement is active', async () => {
    const { service, sdk } = loadService('ios', 'appl_test');
    sdk.purchasePackage.mockResolvedValueOnce({ customerInfo: proInfo } as any);

    expect(await service.purchase({} as any)).toBe('purchased');
    expect(service.knownPro).toBe(true);
  });

  it('rethrows real purchase errors', async () => {
    const { service, sdk } = loadService('ios', 'appl_test');
    sdk.purchasePackage.mockRejectedValueOnce(new Error('store down'));

    await expect(service.purchase({} as any)).rejects.toThrow('store down');
  });

  it('restore returns whether Pro came back', async () => {
    const { service, sdk } = loadService('ios', 'appl_test');
    sdk.restorePurchases.mockResolvedValueOnce(proInfo as any);

    expect(await service.restore()).toBe(true);
  });

  it('hasProEntitlement checks the pro entitlement only', () => {
    const { hasProEntitlement } = loadService('web');

    expect(hasProEntitlement(proInfo)).toBe(true);
    expect(hasProEntitlement(freeInfo)).toBe(false);
    expect(hasProEntitlement(null)).toBe(false);
  });
});

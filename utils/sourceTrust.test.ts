import { SourceTrustInfo } from '@/constants/newsConfig';
import { describeSourceTrust } from './sourceTrust';

describe('describeSourceTrust', () => {
  it('describes a fully-trusted newsroom outlet', () => {
    const trust: SourceTrustInfo = { outletType: 'newspaper', hasCorrectionsPolicy: true, bylineTransparency: true };
    expect(describeSourceTrust(trust)).toBe('Newspaper · corrections policy · bylined');
  });

  it('calls out a missing corrections policy and inconsistent bylines', () => {
    const trust: SourceTrustInfo = { outletType: 'digital-native', hasCorrectionsPolicy: false, bylineTransparency: false };
    expect(describeSourceTrust(trust)).toBe('Digital-native outlet · no published corrections policy · not consistently bylined');
  });

  it('gives link aggregators their own description instead of the checklist', () => {
    // A link aggregator isn't a newsroom - "corrections policy"/"byline"
    // don't map the same way, so it gets a distinct, honest description
    // rather than being forced through the same three-item checklist.
    const trust: SourceTrustInfo = { outletType: 'link-aggregator', hasCorrectionsPolicy: false, bylineTransparency: false };
    expect(describeSourceTrust(trust)).toBe('Link aggregator · aggregates links, no editorial process of its own');
  });

  it('describes a public broadcaster the same way as any other newsroom outlet type', () => {
    const trust: SourceTrustInfo = { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true };
    expect(describeSourceTrust(trust)).toBe('Public broadcaster · corrections policy · bylined');
  });

  it('says a corrections policy was not verified rather than guessing', () => {
    const trust: SourceTrustInfo = { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true };
    expect(describeSourceTrust(trust)).toContain('corrections policy not verified');
  });
});

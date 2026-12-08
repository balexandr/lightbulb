import { render, screen } from '@testing-library/react-native';

import PrivacyPolicyScreen from '@/app/privacy';

describe('PrivacyPolicyScreen', () => {
  it('renders the policy title and key disclosures', () => {
    render(<PrivacyPolicyScreen />);

    expect(screen.getByText('Privacy Policy')).toBeTruthy();
    expect(screen.getAllByText(/Anthropic/).length).toBeGreaterThan(0);
    expect(screen.getByText(/RevenueCat/)).toBeTruthy();
    expect(screen.getByText(/Upstash/)).toBeTruthy();
  });
});

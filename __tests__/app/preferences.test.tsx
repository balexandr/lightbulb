import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { aiConsentService } from '@/services/aiConsentService';
import { crossLeanService } from '@/services/crossLeanService';
import { featureFlagsService } from '@/services/featureFlagsService';
import { notificationService } from '@/services/notificationService';
import { DEFAULT_FEATURE_FLAGS } from '@/types/featureFlags';
import { preferencesService } from '@/services/preferencesService';
import { homeSpot } from '@/services/homeSpot';

import PreferencesScreen from '@/app/preferences';

jest.mock('expo-router', () => ({
  Link: ({ children }: any) => children,
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));

jest.mock('@/services/preferencesService', () => ({
  preferencesService: {
    getPreferences: jest.fn(),
    savePreferences: jest.fn(),
  },
}));

jest.mock('@/services/crossLeanService', () => ({
  crossLeanService: { getMonthlyCount: jest.fn() },
}));

jest.mock('@/services/featureFlagsService', () => ({
  featureFlagsService: { getFlags: jest.fn() },
}));

jest.mock('@/services/notificationService', () => ({
  notificationService: {
    isSupported: jest.fn(),
    isDailyDigestEnabled: jest.fn(),
    setDailyDigestEnabled: jest.fn(),
  },
}));

const mockPreferencesService = preferencesService as jest.Mocked<typeof preferencesService>;
const mockCrossLeanService = crossLeanService as jest.Mocked<typeof crossLeanService>;
const mockNotificationService = notificationService as jest.Mocked<typeof notificationService>;

describe('PreferencesScreen', () => {
  beforeEach(() => {
    mockPreferencesService.getPreferences.mockResolvedValue({});
    mockPreferencesService.savePreferences.mockResolvedValue();
    mockCrossLeanService.getMonthlyCount.mockResolvedValue(0);
    mockNotificationService.isSupported.mockReturnValue(true);
    mockNotificationService.isDailyDigestEnabled.mockResolvedValue(false);
    mockNotificationService.setDailyDigestEnabled.mockResolvedValue('ok');
    (featureFlagsService.getFlags as jest.Mock).mockResolvedValue(DEFAULT_FEATURE_FLAGS);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('loads and reflects previously saved preferences', async () => {
    mockPreferencesService.getPreferences.mockResolvedValue({ politicalStandpoint: 'progressive', ageRange: '25-34' });

    render(<PreferencesScreen />);

    await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());
    expect(screen.getByText('Progressive')).toBeTruthy();
  });

  it('saves a political standpoint when an option is tapped', async () => {
    render(<PreferencesScreen />);
    await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());

    fireEvent.press(screen.getByText('Conservative'));

    await waitFor(() =>
      expect(mockPreferencesService.savePreferences).toHaveBeenCalledWith(
        expect.objectContaining({ politicalStandpoint: 'conservative' })
      )
    );
  });

  it('deselects a political standpoint when tapped again', async () => {
    mockPreferencesService.getPreferences.mockResolvedValue({ politicalStandpoint: 'liberal' });
    render(<PreferencesScreen />);
    await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());

    fireEvent.press(screen.getByText('Liberal'));

    await waitFor(() =>
      expect(mockPreferencesService.savePreferences).toHaveBeenCalledWith(
        expect.objectContaining({ politicalStandpoint: undefined })
      )
    );
  });

  it('saves an age range selection', async () => {
    render(<PreferencesScreen />);
    await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());

    fireEvent.press(screen.getByText('45-54'));

    await waitFor(() =>
      expect(mockPreferencesService.savePreferences).toHaveBeenCalledWith(
        expect.objectContaining({ ageRange: '45-54' })
      )
    );
  });

  it('saves a location selection', async () => {
    render(<PreferencesScreen />);
    await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());

    fireEvent.press(screen.getByLabelText('Choose your city'));
    fireEvent.press(screen.getByText('Philadelphia'));

    await waitFor(() =>
      expect(mockPreferencesService.savePreferences).toHaveBeenCalledWith(
        expect.objectContaining({ location: 'philadelphia' })
      )
    );
  });

  it('deselects a location when tapped again', async () => {
    mockPreferencesService.getPreferences.mockResolvedValue({ location: 'philadelphia' });
    render(<PreferencesScreen />);
    await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());

    fireEvent.press(await screen.findByLabelText('Your city: Philadelphia. Change city'));
    fireEvent.press(screen.getByRole('radio', { name: 'Philadelphia' }));

    await waitFor(() =>
      expect(mockPreferencesService.savePreferences).toHaveBeenCalledWith(
        expect.objectContaining({ location: undefined })
      )
    );
  });

  it('saves a neighborhood picked from the list as the reader types', async () => {
    mockPreferencesService.getPreferences.mockResolvedValue({ location: 'philadelphia' });
    const saved = jest.spyOn(homeSpot, 'set');
    const lookedUp = jest.spyOn(homeSpot, 'find');
    render(<PreferencesScreen />);

    fireEvent.changeText(await screen.findByLabelText('Your neighborhood'), 'fish');
    fireEvent.press(screen.getByLabelText('Choose Fishtown'));

    await waitFor(() => expect(saved).toHaveBeenCalledWith(expect.objectContaining({ name: 'Fishtown', region: 'philadelphia' })));
    expect(lookedUp).not.toHaveBeenCalled();
    expect(await screen.findByLabelText('Remove Fishtown')).toBeTruthy();
    await homeSpot.set(null);
  });

  it('saves a neighborhood typed in full with the Save button', async () => {
    await homeSpot.set(null);
    mockPreferencesService.getPreferences.mockResolvedValue({ location: 'philadelphia' });
    const saved = jest.spyOn(homeSpot, 'set');
    render(<PreferencesScreen />);

    fireEvent.changeText(await screen.findByLabelText('Your neighborhood'), 'northern liberties');
    fireEvent.press(screen.getByLabelText('Save northern liberties'));

    await waitFor(() => expect(saved).toHaveBeenCalledWith(expect.objectContaining({ name: 'Northern Liberties' })));
  });

  it('saves a gender selection', async () => {
    render(<PreferencesScreen />);
    await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());

    fireEvent.press(screen.getByText('Non-binary'));

    await waitFor(() =>
      expect(mockPreferencesService.savePreferences).toHaveBeenCalledWith(
        expect.objectContaining({ gender: 'non-binary' })
      )
    );
  });

  it('deselects a gender when tapped again', async () => {
    mockPreferencesService.getPreferences.mockResolvedValue({ gender: 'woman' });
    render(<PreferencesScreen />);
    await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());

    fireEvent.press(screen.getByText('Woman'));

    await waitFor(() =>
      expect(mockPreferencesService.savePreferences).toHaveBeenCalledWith(
        expect.objectContaining({ gender: undefined })
      )
    );
  });

  it('shows the data-use reassurance notice', async () => {
    render(<PreferencesScreen />);
    await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());

    expect(screen.getByText(/never sold or shared with advertisers/)).toBeTruthy();
  });

  describe('daily digest notification (§16.3 #2)', () => {
    beforeEach(() => {
      (featureFlagsService.getFlags as jest.Mock).mockResolvedValue({ ...DEFAULT_FEATURE_FLAGS, alertsEnabled: true });
    });

    it("isn't offered until the server can send alerts", async () => {
      (featureFlagsService.getFlags as jest.Mock).mockResolvedValue(DEFAULT_FEATURE_FLAGS);
      mockNotificationService.isDailyDigestEnabled.mockResolvedValue(false);
      render(<PreferencesScreen />);
      await waitFor(() => expect(featureFlagsService.getFlags).toHaveBeenCalled());
      expect(screen.queryByRole('switch', { name: 'Morning alert' })).toBeNull();
    });

    it('can still be turned off when the server stops offering it', async () => {
      (featureFlagsService.getFlags as jest.Mock).mockResolvedValue(DEFAULT_FEATURE_FLAGS);
      mockNotificationService.isDailyDigestEnabled.mockResolvedValue(true);
      render(<PreferencesScreen />);
      expect(await screen.findByRole('switch', { name: 'Morning alert' })).toBeTruthy();
    });

    it('reflects the currently saved enabled state on load', async () => {
      mockNotificationService.isDailyDigestEnabled.mockResolvedValue(true);
      render(<PreferencesScreen />);

      await waitFor(() => expect(mockNotificationService.isDailyDigestEnabled).toHaveBeenCalled());
      expect(screen.getByRole('switch', { name: 'Morning alert' }).props.value).toBe(true);
    });

    it('enables the digest when the toggle is switched on', async () => {
      render(<PreferencesScreen />);
      await waitFor(() => expect(mockNotificationService.isDailyDigestEnabled).toHaveBeenCalled());

      fireEvent(screen.getByRole('switch', { name: 'Morning alert' }), 'valueChange', true);

      await waitFor(() => expect(mockNotificationService.setDailyDigestEnabled).toHaveBeenCalledWith(true));
      expect(screen.getByRole('switch', { name: 'Morning alert' }).props.value).toBe(true);
    });

    it('shows a notice and reverts the toggle when permission is denied', async () => {
      mockNotificationService.setDailyDigestEnabled.mockResolvedValue('permission-denied');
      render(<PreferencesScreen />);
      await waitFor(() => expect(mockNotificationService.isDailyDigestEnabled).toHaveBeenCalled());

      fireEvent(screen.getByRole('switch', { name: 'Morning alert' }), 'valueChange', true);

      await waitFor(() => expect(screen.getByText(/turned off for Lightbulb in your device settings/)).toBeTruthy());
      expect(screen.getByRole('switch', { name: 'Morning alert' }).props.value).toBe(false);
    });

    it('leaves the morning alert out where alerts cannot be sent', async () => {
      mockNotificationService.isSupported.mockReturnValue(false);
      render(<PreferencesScreen />);

      await waitFor(() => expect(screen.getByText('Your city')).toBeTruthy());
      expect(screen.queryByText(/Morning alert/)).toBeNull();
      expect(screen.queryByRole('switch', { name: 'Morning alert' })).toBeNull();
    });
  });

  describe('"read across the aisle" count (§17.7)', () => {
    it('does not show the count when no political standpoint is set', async () => {
      render(<PreferencesScreen />);
      await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());

      expect(screen.queryByText(/differently-leaning/)).toBeNull();
    });

    it('shows a zero-state message when a standpoint is set but nothing has been read yet', async () => {
      mockPreferencesService.getPreferences.mockResolvedValue({ politicalStandpoint: 'progressive' });
      render(<PreferencesScreen />);

      await waitFor(() =>
        expect(screen.getByText("You haven't read from a differently-leaning source this month.")).toBeTruthy()
      );
    });

    it('shows the tracked count as a plain, non-scored sentence', async () => {
      mockPreferencesService.getPreferences.mockResolvedValue({ politicalStandpoint: 'conservative' });
      mockCrossLeanService.getMonthlyCount.mockResolvedValue(3);
      render(<PreferencesScreen />);

      await waitFor(() =>
        expect(screen.getByText("You've read from 3 differently-leaning sources this month.")).toBeTruthy()
      );
    });

    it('uses singular phrasing for a count of exactly one', async () => {
      mockPreferencesService.getPreferences.mockResolvedValue({ politicalStandpoint: 'moderate' });
      mockCrossLeanService.getMonthlyCount.mockResolvedValue(1);
      render(<PreferencesScreen />);

      await waitFor(() =>
        expect(screen.getByText("You've read from 1 differently-leaning source this month.")).toBeTruthy()
      );
    });
  });

  it('turns AI personalizing on and off, off until allowed', async () => {
    render(<PreferencesScreen />);
    const toggle = () => screen.getByRole('switch', { name: 'Personalize with AI' });
    await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());
    expect(toggle().props.value).toBe(false);

    fireEvent(toggle(), 'valueChange', true);
    await waitFor(() => expect(toggle().props.value).toBe(true));
    expect(await aiConsentService.get()).toBe('allowed');

    fireEvent(toggle(), 'valueChange', false);
    await waitFor(() => expect(toggle().props.value).toBe(false));
    expect(await aiConsentService.get()).toBe('denied');
  });

  it('links to the Privacy Policy and Terms of Service', async () => {
    render(<PreferencesScreen />);
    await waitFor(() => expect(mockPreferencesService.getPreferences).toHaveBeenCalled());

    expect(screen.getByText('Privacy Policy')).toBeTruthy();
    expect(screen.getByText('Terms of Service')).toBeTruthy();
  });
});

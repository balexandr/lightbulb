import { Alert, Platform, Share } from 'react-native';

import { shareText } from '@/utils/shareText';

describe('shareText', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
    jest.restoreAllMocks();
    delete (global as any).navigator.clipboard;
  });

  it('opens the share sheet, and says so if it fails', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValueOnce({ action: Share.sharedAction }).mockRejectedValueOnce(new Error('no'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await shareText('News');
    expect(share).toHaveBeenCalledWith({ message: 'News' });
    expect(alert).not.toHaveBeenCalled();
    await shareText('News');
    expect(alert).toHaveBeenCalled();
  });

  it('copies in a browser with no share sheet', async () => {
    Platform.OS = 'web';
    const writeText = jest.fn().mockResolvedValue(undefined);
    (global as any).navigator.clipboard = { writeText };
    (global as any).window.alert = jest.fn();
    await shareText('News');
    expect(writeText).toHaveBeenCalledWith('News');
    expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('Copied'));
  });
});

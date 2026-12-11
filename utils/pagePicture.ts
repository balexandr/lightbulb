import { RefObject } from 'react';
import { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

// A picture of what's on screen, for the page turn.
export function takePagePicture(page: RefObject<View | null>): Promise<string> {
  return captureRef(page, { format: 'jpg', quality: 0.9, result: 'tmpfile' });
}

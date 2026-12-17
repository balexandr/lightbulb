import * as WebBrowser from 'expo-web-browser';

import { parseQuillLink, quillResult } from '@/services/quillResult';
import { logger } from '@/utils/logger';

// Links into the app. Quill's "Back to Lightbulb" brings the reader's
// result: kept for the Games page, and the paper shows again.
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const result = parseQuillLink(path);
    if (result) {
      quillResult.set(result).catch(error => logger.error('Cannot save the Quill result:', error));
      WebBrowser.dismissBrowser().catch(() => {});
      return '/';
    }
  } catch (error) {
    logger.error('Cannot read link:', path, error);
  }
  return path;
}

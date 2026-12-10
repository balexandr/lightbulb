import Head from 'expo-router/head';
import { Platform } from 'react-native';

import { APP_SITE_URL } from '@/constants/links';

// The browser tab / search result title for the pages that are public on
// the web. Phones don't need it.
export function PageTitle({ title, path }: { title: string; path: string }) {
  if (Platform.OS !== 'web') return null;
  return (
    <Head>
      <title>{`${title} | Lightbulb`}</title>
      <link rel="canonical" href={`${APP_SITE_URL}${path}`} />
    </Head>
  );
}

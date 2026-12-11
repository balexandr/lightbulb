import { RefObject } from 'react';
import { ImageSourcePropType, View } from 'react-native';
import { Image, type ImageRef } from 'expo-image';
import { captureRef, releaseCapture } from 'react-native-view-shot';

// A page as it turns. Loaded once and shared by every strip of the turn:
// a full-screen picture is too big for the phone to keep, so each strip
// loading its own was 16 copies a turn, and quick turns ran it out of memory.
export type PageSource = ImageSourcePropType | ImageRef;

// A picture of what's on screen, for the page turn.
export async function takePagePicture(page: RefObject<View | null>): Promise<PageSource> {
  const uri = await captureRef(page, { format: 'jpg', quality: 0.9, result: 'tmpfile' });
  try {
    return await Image.loadAsync({ uri });
  } finally {
    releaseCapture(uri);
  }
}

const loaded = new Map<number, Promise<PageSource>>();

// A page that ships with the app, loaded once.
export function loadPage(asset: number): Promise<PageSource> {
  let page = loaded.get(asset);
  if (!page) {
    page = Image.loadAsync(asset).catch((): PageSource => {
      loaded.delete(asset);
      return asset;
    });
    loaded.set(asset, page);
  }
  return page;
}

// Loaded once and shared, rather than a file each strip loads.
export function isLoadedPage(page: PageSource | undefined): page is ImageRef {
  return typeof page === 'object' && page !== null && typeof (page as ImageRef).release === 'function';
}

// Lets go of a page no longer needed.
export function dropPage(page: PageSource | undefined): void {
  if (isLoadedPage(page)) page.release();
}

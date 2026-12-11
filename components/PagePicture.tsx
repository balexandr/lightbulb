import { useEffect } from 'react';
import { Image } from 'expo-image';

import { isLoadedPage, PageSource } from '@/utils/pagePicture';

export interface PagePictureProps {
  source: PageSource;
  width: number;
  height: number;
  // How much of its left side to push out of view.
  offset: number;
  onLoad?: () => void;
}

// A page of the paper, as it turns.
export function PagePicture({ source, width, height, offset, onLoad }: PagePictureProps) {
  // A loaded page shows at once, without saying so.
  const loaded = isLoadedPage(source);
  useEffect(() => {
    if (loaded) onLoad?.();
    // Once, when it's put up; onLoad changes every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  return (
    <Image
      source={source as never}
      style={{ width, height, marginLeft: -offset }}
      contentFit="fill"
      transition={0}
      cachePolicy="memory"
      onLoad={loaded ? undefined : onLoad}
    />
  );
}

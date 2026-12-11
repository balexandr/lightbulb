import { useLayoutEffect, useRef } from 'react';
import { Image, View } from 'react-native';

import { placePageCopy } from '@/utils/pagePicture.web';
import type { PagePictureProps } from './PagePicture';

export function PagePicture({ source, width, height, offset, onLoad }: PagePictureProps) {
  const spot = useRef<View>(null);
  const id = typeof source === 'object' && 'uri' in source && source.uri?.startsWith('page-copy:') ? source.uri : null;

  useLayoutEffect(() => {
    if (!id) return;
    placePageCopy(id, spot.current as unknown as HTMLElement);
    onLoad?.();
    // Placed once; onLoad changes every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const style = { width, height, marginLeft: -offset };
  return id ? <View ref={spot} style={style} /> : <Image source={source} style={style} onLoad={onLoad} />;
}

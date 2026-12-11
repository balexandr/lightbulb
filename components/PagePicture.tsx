import { Image, ImageSourcePropType } from 'react-native';

export interface PagePictureProps {
  source: ImageSourcePropType;
  width: number;
  height: number;
  // How much of its left side to push out of view.
  offset: number;
  onLoad?: () => void;
}

// A page of the paper, as it turns.
export function PagePicture({ source, width, height, offset, onLoad }: PagePictureProps) {
  return <Image source={source} style={{ width, height, marginLeft: -offset }} fadeDuration={0} onLoad={onLoad} />;
}

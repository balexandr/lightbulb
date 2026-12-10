import { Image } from 'react-native';

// Our own lightbulb, the same one as the app icon.
export function Bulb({ size, color }: { size: number; color: string }) {
  return (
    <Image
      source={require('@/assets/images/bulb.png')}
      style={{ width: size, height: size }}
      tintColor={color}
      resizeMode="contain"
      accessible={false}
    />
  );
}

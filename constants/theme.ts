/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#11181C';
const tintColorDark = '#fff';

// Shared brand accent for buttons/badges (Illuminate, filter chips) and the
// Illuminate modal's personalized "How Does This Affect You?" section -
// the one color that specifically means "this is tailored to you."
// Fills only: yellow text or icons can't be read on white, so those use
// Colors[scheme].accent, or OnAccent on top of an AccentColor fill.
export const AccentColor = '#FFD91A';
export const OnAccent = '#11181C';

// A small categorical palette for the Illuminate modal's other info
// sections, so each reads as its own thing instead of every section
// reaching for the same yellow. Deliberately NOT tied to source lean/stance
// in any way (lean stays text-only per LEAN_LABELS, never color-coded) -
// these three only distinguish "what kind of information is this,"
// matching the lean-color-coding ban's reasoning, not its subject matter.
export const FactColor = '#3B82F6'; // the plain factual summary layer
export const TrustColor = '#14B8A6'; // the source trust checklist
export const TransparencyColor = '#8B5CF6'; // the "show your work" box
// "Where the sides stand" - a deliberately neutral slate, since it lists
// every side of a debate and must not read as belonging to any of them.
export const SidesColor = '#64748B';
// Cache badge, flag-destructive, and secondary-action colors - same value
// in both modes (like AccentColor above), pulled out of the half-dozen
// places each was previously copy-pasted as a raw hex literal.
export const SuccessColor = '#4CAF50';
export const DestructiveColor = '#E53935';
export const SecondaryActionColor = '#6B7280';
// Translucent gray reads correctly against either background, so these -
// unlike `border` below - don't need a light/dark split either. Replaces
// the raw `rgba(128, 128, 128, x)` literal that was copy-pasted across
// most modal/panel components for dividers, subtle panel fills, and
// unselected chip/input outlines.
export const Divider = 'rgba(128, 128, 128, 0.2)';
export const SurfaceSubtle = 'rgba(128, 128, 128, 0.08)';
export const OutlineSubtle = 'rgba(128, 128, 128, 0.3)';
export const PlaceholderText = 'rgba(128, 128, 128, 0.6)';

export const Colors = {
  light: {
    text: '#11181C',
    background: '#fff',
    tint: tintColorLight,
    icon: '#687076',
    tabIconDefault: '#687076',
    tabIconSelected: tintColorLight,
    border: '#e5e5e5',
    accent: '#11181C',
    accentSoft: '#FFF6C2',
    highlight: '#FFE97A',
  },
  dark: {
    text: '#ECEDEE',
    background: '#151718',
    tint: tintColorDark,
    icon: '#9BA1A6',
    tabIconDefault: '#9BA1A6',
    tabIconSelected: tintColorDark,
    border: '#333333',
    accent: AccentColor,
    accentSoft: '#2B2710',
    highlight: '#5C5014',
  },
};

// Headlines, the logo, and screen titles. Loaded in app/_layout.tsx, and
// already bold: don't add a fontWeight, or the web fakes extra thickness.
export const HeadlineFont = Platform.select({ web: 'Besley_700Bold, Georgia, serif', default: 'Besley_700Bold' });

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});

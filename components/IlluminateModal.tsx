import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ComponentProps, useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

import { AccentColor, Colors, FactColor, HeadlineFont, OnAccent, SidesColor, SuccessColor, TransparencyColor, TrustColor } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { FlagReason } from '@/services/flagService';
import { PreferenceBucket } from '@/services/preferencesService';
import { AIExplanation, FactBasis, RelevanceLayer } from '@/types/news';
import { describeImpact } from '@/utils/lensPresets';
import { explanationShareMessage } from '@/utils/shareMessage';
import { shareText } from '@/utils/shareText';
import { describeSourceTrust, findFeedConfig } from '@/utils/sourceTrust';
import { FlagExplanationPanel } from './FlagExplanationPanel';
import { LensCompareSection } from './LensCompareSection';
import { Bulb } from './Bulb';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

interface IlluminateModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  // Looked up against RSS_FEEDS for the §17.2 static trust checklist below
  // - optional because this modal can render before a source is known
  // (e.g. default props in tests), and Reddit sources have no RSS_FEEDS
  // entry at all (see renderSourceTrust).
  sourceName?: string;
  // Only used to append a link in the share text below - optional for the
  // same reason sourceName is (tests, and the brief window before an item
  // is selected).
  url?: string;
  loading?: boolean;
  fromCache?: boolean;
  explanation?: AIExplanation;
  bucket?: PreferenceBucket;
  // A sports story's team: the explanation is for its fans.
  team?: string;
  onFlag?: (flaggedField: FlagReason, freeText?: string) => Promise<void>;
  // §19.1 "See It As"/"compare to the generic version" - a read-only cache
  // peek the caller (app/index.tsx) wires to aiService.peekRelevance.
  // Threaded straight through to LensCompareSection; this modal never
  // calls that service directly, same separation as onFlag above.
  onPeekLens?: (lensBucket: PreferenceBucket) => Promise<RelevanceLayer | null>;
  // Opens the Pro paywall from the locked "Where the sides stand" row.
  onUpgrade?: () => void;
  onRetry?: () => void;
  // Opens the story on the outlet's own site.
  onOpenArticle?: () => void;
}

// §17.6 "show your work" - names which bucket values actually shaped the
// "How Does This Affect You?" section, sourced directly from the same
// PreferenceBucket used as the cache key (§15.3). If this ever reads like
// it's nudging an opinion rather than naming inputs, that's a signal the
// underlying prompt has drifted (§14.6).
function describeBucket(bucket: PreferenceBucket): string {
  const parts: string[] = [];
  if (bucket.age !== 'unspecified') parts.push(`age ${bucket.age}`);
  if (bucket.stance !== 'unspecified') parts.push(`${bucket.stance}-leaning`);
  if (bucket.region !== 'unspecified') parts.push(bucket.region);
  if (bucket.gender !== 'unspecified') parts.push(bucket.gender);

  if (parts.length === 0) {
    return 'Shown because: none of your preferences were used, so this is a general explanation.';
  }
  return `Shown because: ${parts.join(', ')}.`;
}

// A colored circular backdrop behind a section's icon, used everywhere a
// bare icon used to sit flush against the text - the one change that turns
// every section header in this modal from "icon, then label" into a
// consistent, slightly-designed badge-and-label pattern instead of relying
// on a system spinner/icon font for all its visual interest.
function IconBadge({ name, tint, fill = `${tint}1F`, size = 16 }: { name: ComponentProps<typeof MaterialIcons>['name']; tint: string; fill?: string; size?: number }) {
  return (
    <View style={[styles.iconBadge, { backgroundColor: fill }]}>
      <MaterialIcons name={name} size={size} color={tint} />
    </View>
  );
}

// §17.2, rendered here instead of asking Claude for a per-article
// "credibility" paragraph (that used to vary wording across identical
// re-generations of the same outlet) - same static checklist FilterMenu.tsx
// shows, looked up by source name. No RSS_FEEDS entry (e.g. Reddit, or any
// source removed from the config) falls back to a plain line rather than
// silently showing nothing - a trust section with no content at all reads
// as a bug, not an intentional omission.
function renderSourceTrust(sourceName: string | undefined) {
  const trust = sourceName ? findFeedConfig(sourceName)?.trust : undefined;

  return (
    <View style={[styles.card, { backgroundColor: `${TrustColor}14` }]}>
      <View style={[styles.sectionHeader, styles.rowWithGap]}>
        <IconBadge name="verified" tint={TrustColor} />
        <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>Source Trust</ThemedText>
      </View>
      <ThemedText style={styles.sectionContent}>
        {trust
          ? describeSourceTrust(trust)
          : sourceName?.startsWith('r/')
            ? 'Reddit posts are community discussions, not edited journalism - always verify claims through primary sources.'
            : 'No trust signals on file yet for this source.'}
      </ThemedText>
      <ThemedText style={styles.trustDisclaimer}>Self-assessed, not independently verified.</ThemedText>
    </View>
  );
}

export function IlluminateModal({ visible, onClose, title, sourceName, url, loading, fromCache, explanation, bucket, team, onFlag, onPeekLens, onUpgrade, onRetry, onOpenArticle }: IlluminateModalProps) {
  const colorScheme = useColorScheme() ?? 'light';
  // Forces LensCompareSection/FlagExplanationPanel to remount - and so
  // reset their own internal state - every time a different article opens,
  // or the same article is closed and reopened. Replaces what used to be a
  // manual reset-on-prop-change effect living in this modal and reaching
  // into both features' state; each feature now owns resetting itself.
  const instanceKey = `${visible}-${title}`;

  // A slow opacity pulse on the header icon while waiting on Claude - purely
  // decorative, replacing a bare spinner-and-static-icon loading state with
  // something that reads as "working" rather than "stuck." Resets to fully
  // opaque (not left mid-fade) whenever loading stops, including on unmount.
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!loading) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.35, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      pulseAnim.setValue(1);
    };
  }, [loading, pulseAnim]);

  // Plain text only, same reasoning as CoverageComparisonModal's share -
  // this is the app's actual acquisition loop (showing what Illuminate
  // does to someone outside the app), so it should be the real headline
  // and the real two-layer explanation, not a marketing paraphrase of it.
  const handleShare = async () => {
    if (!explanation) return;
    const message = explanationShareMessage({ title, url, explanation, bucket });
    await shareText(message);
  };

  // The outlet's own line, with no AI: there's nothing to explain, so
  // the button to the story is the point.
  const isBlurb = explanation?.basis === 'blurb';

  const readStory = onOpenArticle && (
    <TouchableOpacity onPress={onOpenArticle} style={[styles.button, isBlurb ? { backgroundColor: AccentColor, borderColor: AccentColor } : { borderColor: Colors[colorScheme].text }]} accessibilityRole="link">
      <ThemedText style={[styles.buttonText, isBlurb && { color: OnAccent }]}>Read the full story{sourceName ? ` at ${sourceName}` : ''}</ThemedText>
    </TouchableOpacity>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <ThemedView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <Animated.View style={{ opacity: pulseAnim }}>
              <View style={[styles.headerIconBadge, { backgroundColor: AccentColor }]}>
                <Bulb size={20} color={OnAccent} />
              </View>
            </Animated.View>
            <View>
              <ThemedText type="title" style={styles.headerTitle}>Illuminate</ThemedText>
              <ThemedText style={styles.headerSubtitle}>{team ? 'The story, in short' : 'Fact, then personal context'}</ThemedText>
            </View>
          </View>
          <View style={styles.headerActions}>
            {explanation && (
              <TouchableOpacity onPress={handleShare} style={styles.closeButton} accessibilityLabel="Share this explanation">
                <MaterialIcons name="ios-share" size={22} color={Colors[colorScheme].text} />
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={onClose} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Close">
              <MaterialIcons name="close" size={24} color={Colors[colorScheme].text} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView style={styles.content}>
          {sourceName && <ThemedText style={styles.sourceKicker}>{sourceName}</ThemedText>}
          {/* The headline font, like story titles in the feed. */}
          <ThemedText style={styles.articleTitle} numberOfLines={4}>
            {title}
          </ThemedText>

          {fromCache && !loading && (
            <View style={[styles.cacheBadge, styles.rowWithGap]}>
              <MaterialIcons name="cached" size={14} color={SuccessColor} />
              <ThemedText style={styles.cacheText}>Cached explanation</ThemedText>
            </View>
          )}

          {loading ? (
            <View style={styles.loadingContainer}>
              <Animated.View style={{ opacity: pulseAnim }}>
                <Bulb size={64} color={AccentColor} />
              </Animated.View>
              <ActivityIndicator size="small" color={Colors[colorScheme].icon} style={styles.loadingSpinner} />
              <ThemedText style={styles.loadingText}>Illuminating this story...</ThemedText>
            </View>
          ) : explanation ? (
            <>
              <View style={[styles.card, { backgroundColor: `${FactColor}14` }]}>
                <View style={[styles.sectionHeader, styles.rowWithGap]}>
                  <IconBadge name="description" tint={FactColor} />
                  <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>{team ? 'The Story' : "What's This About?"}</ThemedText>
                </View>
                <ThemedText style={styles.sectionContent}>
                  {explanation.summary.trim() || (isBlurb ? title : 'No summary available for this story.')}
                </ThemedText>
                <ThemedText style={styles.basisNote}>{isBlurb ? `That's all ${sourceName ?? 'this outlet'} shares with apps like this one.` : describeBasis(explanation.basis, explanation.outlets)}</ThemedText>
              </View>

              {!!explanation.impact.trim() || !team ? <View style={[styles.card, { backgroundColor: Colors[colorScheme].accentSoft }]}>
                <View style={[styles.sectionHeader, styles.rowWithGap]}>
                  <IconBadge name="gps-fixed" tint={OnAccent} fill={AccentColor} />
                  <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>{team ? `What It Means for the ${team}` : 'How Does This Affect You?'}</ThemedText>
                </View>
                <ThemedText style={styles.sectionContent}>{describeImpact(explanation.impact)}</ThemedText>
              </View> : null}

              {explanation.sides && explanation.sides.length > 0 && (
                <View style={[styles.card, { backgroundColor: `${SidesColor}14` }]}>
                  <View style={[styles.sectionHeader, styles.rowWithGap]}>
                    <IconBadge name="balance" tint={SidesColor} />
                    <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>Where the Sides Stand</ThemedText>
                  </View>
                  {explanation.sides.map(side => (
                    <View key={side.group} style={styles.side}>
                      <ThemedText type="defaultSemiBold" style={styles.sideGroup}>{side.group}</ThemedText>
                      <ThemedText style={styles.sectionContent}>{side.position}</ThemedText>
                    </View>
                  ))}
                  <ThemedText style={styles.sidesNote}>Each side&apos;s own argument, summarized. Lightbulb doesn&apos;t take a side.</ThemedText>
                </View>
              )}

              {explanation.sidesLocked && onUpgrade && (
                <TouchableOpacity
                  onPress={onUpgrade}
                  style={[styles.card, styles.rowWithGap, { backgroundColor: `${SidesColor}14` }]}
                  accessibilityRole="button"
                  accessibilityLabel="Where the sides stand, part of Lightbulb Pro. Opens upgrade options."
                >
                  <IconBadge name="lock" tint={SidesColor} />
                  <View style={styles.lockedText}>
                    <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>Where the Sides Stand · Pro</ThemedText>
                    <ThemedText style={styles.sidesNote}>See how each side argues this story.</ThemedText>
                  </View>
                  <MaterialIcons name="chevron-right" size={22} color={Colors[colorScheme].icon} />
                </TouchableOpacity>
              )}

              {!isBlurb && <ThemedText style={styles.disclaimer}>
                AI explanations can be wrong and aren&apos;t financial, legal, or medical advice. Check the original story
                before acting on it.
              </ThemedText>}

              {readStory}

              {onPeekLens && (
                <LensCompareSection key={instanceKey} explanation={explanation} bucket={bucket} onPeekLens={onPeekLens} />
              )}

              {renderSourceTrust(sourceName)}

              {!isBlurb && <View style={[styles.transparencyBox, { backgroundColor: `${TransparencyColor}14` }]}>
                <View style={styles.rowWithGap}>
                  <IconBadge name="visibility" tint={TransparencyColor} size={14} />
                  <ThemedText style={styles.transparencyTitle}>Show your work</ThemedText>
                </View>
                {bucket && (
                  <ThemedText style={styles.transparencyText}>{describeBucket(bucket)}</ThemedText>
                )}
                <ThemedText style={styles.transparencyText}>
                  We send Claude this headline, its source, the outlet&apos;s own short summary (or the full article,
                  for outlets that allow it)
                  {team
                    ? ', and the team it\'s about. Nothing about you.'
                    : ', and — only if you\'ve set them and allowed it — your general age range, region, political leaning, and gender. Never your exact age, name, or location.'}
                </ThemedText>
              </View>}

              {!isBlurb && onFlag && <FlagExplanationPanel key={instanceKey} onFlag={onFlag} />}
            </>
          ) : (
            <View style={styles.errorContainer}>
              <MaterialIcons name="error-outline" size={32} color={Colors[colorScheme].icon} />
              <ThemedText style={styles.errorText}>Couldn&apos;t load the explanation. Check your connection and try again.</ThemedText>
              {onRetry && (
                <TouchableOpacity onPress={onRetry} style={[styles.button, { backgroundColor: AccentColor, borderColor: AccentColor }]} accessibilityRole="button">
                  <ThemedText style={[styles.buttonText, { color: OnAccent }]}>Try again</ThemedText>
                </TouchableOpacity>
              )}
              {readStory}
            </View>
          )}
        </ScrollView>
      </ThemedView>
    </Modal>
  );
}

// Most outlets don't allow AI to read the full story, so say what this
// explanation was actually built from.
export function describeBasis(basis: FactBasis | undefined, outlets?: number): string {
  if (basis === 'article') return 'Based on the full article.';
  if (outlets && outlets > 1) return `Based on headlines and short summaries from ${outlets} outlets, not the full articles.`;
  if (basis === 'headline') return 'Based on the headline only. Read the article for the full story.';
  return "Based on the headline and the outlet's short summary, not the full article. Read it for the full story.";
}

const styles = StyleSheet.create({
  basisNote: {
    marginTop: 10,
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.7,
  },
  side: {
    marginBottom: 10,
  },
  sideGroup: {
    fontSize: 14,
    marginBottom: 2,
  },
  sidesNote: {
    fontSize: 12,
    opacity: 0.6,
    lineHeight: 17,
  },
  lockedText: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 2,
    borderBottomColor: AccentColor,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 22,
    lineHeight: 28,
  },
  headerSubtitle: {
    fontSize: 12,
    opacity: 0.6,
    marginTop: 1,
  },
  headerIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  closeButton: {
    padding: 8,
  },
  rowWithGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  content: {
    flex: 1,
    padding: 20,
  },
  sourceKicker: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    opacity: 0.5,
    marginBottom: 4,
  },
  articleTitle: {
    fontFamily: HeadlineFont,
    fontSize: 22,
    letterSpacing: -0.5,
    marginBottom: 12,
    lineHeight: 28,
  },
  cacheBadge: {
    backgroundColor: `${SuccessColor}1A`,
    borderRadius: 8,
    padding: 8,
    marginBottom: 16,
    alignSelf: 'flex-start',
  },
  cacheText: {
    fontSize: 12,
    color: SuccessColor,
    fontWeight: '600',
  },
  card: {
    marginBottom: 24,
    padding: 16,
    borderRadius: 12,
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
  },
  sectionContent: {
    fontSize: 15,
    lineHeight: 24,
    opacity: 0.85,
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
    opacity: 0.65,
    marginTop: -8,
    marginBottom: 24,
  },
  button: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderRadius: 24,
    marginBottom: 24,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  trustDisclaimer: {
    fontSize: 11,
    lineHeight: 16,
    opacity: 0.5,
    marginTop: 6,
  },
  transparencyBox: {
    marginBottom: 24,
    padding: 14,
    borderRadius: 10,
    gap: 6,
  },
  transparencyTitle: {
    fontSize: 13,
    fontWeight: '600',
    opacity: 0.7,
  },
  transparencyText: {
    fontSize: 12,
    lineHeight: 18,
    opacity: 0.6,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  loadingSpinner: {
    marginTop: 20,
  },
  loadingText: {
    marginTop: 16,
    opacity: 0.6,
  },
  errorContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 12,
  },
  errorText: {
    opacity: 0.6,
    textAlign: 'center',
  },
});

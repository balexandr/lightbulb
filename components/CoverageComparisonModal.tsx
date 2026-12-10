import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image, Modal, ScrollView, Share, StyleSheet, TouchableOpacity, View } from 'react-native';

import { Colors, Divider, HeadlineFont } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { NewsItem } from '@/types/news';
import { logger } from '@/utils/logger';
import { describeSourceTrust, findFeedConfig } from '@/utils/sourceTrust';
import { diffTitleWords } from '@/utils/storyClustering';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { WordDiff } from './WordDiff';

// §16.3 #1: renders `title` word-by-word against the cluster's lead
// headline via diffTitleWords/WordDiff (see utils/storyClustering.ts for
// the mechanical-signal-not-a-judgment rationale and highlight-style
// constraints). `isLead` skips the diff for the reference headline itself,
// which would otherwise trivially highlight nothing anyway.
function renderDiffedTitle(title: string, leadTitle: string, isLead: boolean) {
  if (isLead) {
    return <ThemedText style={styles.cardTitle}>{title}</ThemedText>;
  }

  return <WordDiff tokens={diffTitleWords(leadTitle, title)} style={styles.cardTitle} alreadyBold />;
}

interface CoverageComparisonModalProps {
  visible: boolean;
  onClose: () => void;
  mainItem: NewsItem | null;
  relatedItems: NewsItem[];
  onOpenArticle: (item: NewsItem) => void;
}

// §16.3 #1 - the guide's highest-leverage feature: shows how other outlets
// covered the same story, side by side. Deliberately no AI/personalization
// involved (see docs/TECHNICAL_GUIDE.md §16.1) - pure display of articles
// already fetched, clustered by utils/storyClustering.ts.
export function CoverageComparisonModal({ visible, onClose, mainItem, relatedItems, onOpenArticle }: CoverageComparisonModalProps) {
  const colorScheme = useColorScheme() ?? 'light';

  if (!mainItem) {
    return null;
  }

  const allItems = [mainItem, ...relatedItems];

  // Plain text only, deliberately - the word-diff highlighting above is a
  // visual aid, not content; a text message can't carry it, and trying to
  // fake it with asterisks/caps would misrepresent the mechanical diff as
  // something the recipient is meant to read into. Just the headlines and
  // their outlets, which is the actual shareable fact here.
  const handleShare = async () => {
    const lines = allItems.map(item => `${item.source.name}: "${item.title}"`);
    const message = `${allItems.length} outlets covering this story:\n\n${lines.join('\n')}\n\nRead it: ${mainItem.url}\n\nSee how coverage differs with Lightbulb: https://getlightbulb.app`;
    try {
      await Share.share({ message });
    } catch (error: any) {
      logger.error('Error sharing coverage comparison:', error);
    }
  };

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
            <MaterialIcons name="compare-arrows" size={20} color={Colors[colorScheme].text} />
            <ThemedText type="title" style={styles.headerTitle}>Coverage Comparison</ThemedText>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={handleShare} style={styles.closeButton} accessibilityLabel="Share this comparison">
              <MaterialIcons name="ios-share" size={22} color={Colors[colorScheme].text} />
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <MaterialIcons name="close" size={24} color={Colors[colorScheme].text} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView style={styles.content}>
          <ThemedText style={styles.intro}>
            {allItems.length} outlets are covering a story like this one. Here&apos;s how each one framed it
            {relatedItems.length > 0 ? ' - highlighted words differ from the first headline below' : ''}.
          </ThemedText>

          {allItems.map(item => {
            const trust = findFeedConfig(item.source.name)?.trust;
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.card, { borderColor: Colors[colorScheme].border }]}
                onPress={() => onOpenArticle(item)}
              >
                <View style={styles.cardSource}>
                  {item.source.icon && (
                    <Image source={{ uri: item.source.icon }} style={styles.sourceIcon} />
                  )}
                  <ThemedText style={styles.sourceName}>{item.source.name}</ThemedText>
                </View>
                {renderDiffedTitle(item.title, mainItem.title, item.id === mainItem.id)}
                {/* Same static checklist IlluminateModal shows, surfaced here too
                    since weighing which outlet is a wire service vs. an opinion
                    blog matters most exactly when reading several side by side. */}
                {trust && <ThemedText style={styles.sourceTrust}>{describeSourceTrust(trust)}</ThemedText>}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 60,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 19,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  closeButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    padding: 20,
  },
  intro: {
    fontSize: 14,
    opacity: 0.7,
    marginBottom: 16,
    lineHeight: 20,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  cardSource: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  sourceIcon: {
    width: 16,
    height: 16,
    marginRight: 6,
    borderRadius: 2,
  },
  sourceName: {
    fontSize: 12,
    opacity: 0.7,
    fontWeight: '600',
  },
  sourceTrust: {
    fontSize: 11,
    opacity: 0.55,
    marginTop: 6,
  },
  cardTitle: {
    fontFamily: HeadlineFont,
    letterSpacing: -0.3,
    fontSize: 15,
    lineHeight: 27,
  },
});

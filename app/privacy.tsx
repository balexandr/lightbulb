import { Linking, ScrollView, StyleSheet } from 'react-native';

import { PageTitle } from '@/components/PageTitle';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { CONTACT_URL } from '@/constants/links';

// Kept in sync by hand with legal/PRIVACY_POLICY.md - that file is the
// source of review copy (has the "needs a lawyer" banner and reviewer
// notes); this is the clean, end-user-facing rendering of the same
// content, plus a live URL for App Store Connect's privacy policy field
// once web.output: "server" is deployed (this screen is also a web route).
export default function PrivacyPolicyScreen() {
  return (
    <ThemedView style={styles.container}>
      <PageTitle title="Privacy Policy" path="/privacy" />
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="title" style={styles.title}>Privacy Policy</ThemedText>
        <ThemedText style={styles.meta}>Last updated: 2026-12-15</ThemedText>

        <ThemedText style={styles.paragraph}>
          Lightbulb doesn&apos;t require you to create an account, sign in, or provide your name,
          email address, or any other identifying information to use the app.
        </ThemedText>

        <ThemedText type="subtitle" style={styles.heading}>Information you provide</ThemedText>
        <ThemedText style={styles.paragraph}>
          In the app&apos;s Preferences screen, you may optionally set an age range (a broad
          bracket, not your exact age), a political leaning (a broad category, not a detailed
          political profile), a gender (Woman, Man, or Non-binary, with an explicit &quot;Prefer
          not to say&quot; choice), and a location (a metro area such as Philadelphia, or a
          broad region - never your address, zip code, or device location). All of these are stored only on your device, never on a server or
          account we control (except your city, if you turn on the morning alert). You can change or clear any of them anytime in Preferences.
        </ThemedText>
        <ThemedText style={styles.paragraph}>
          We do not currently collect your name, email address, exact age, or precise location. (The
          optional &quot;Nearest&quot; switch reads your phone&apos;s location, but only on the phone; see
          Food &amp; Drink below.)
        </ThemedText>

        <ThemedText type="subtitle" style={styles.heading}>The &quot;Illuminate&quot; AI feature</ThemedText>
        <ThemedText style={styles.paragraph}>
          When you tap Illuminate on an article, we send the headline, source name, domain, and the
          short summary from the publisher&apos;s own feed (and other outlets&apos; headlines and
          summaries for the same story) — plus your bucketed age range, political
          leaning, gender, and region, only if you&apos;ve set them and allowed it — to our AI provider, Anthropic, to
          generate an explanation. The app asks before sending those the first time, explanations work
          without them, and you can change your answer anytime in Preferences. For publishers that allow AI use (currently 33 local outlets, such as WHYY, KQED, and MPR News),
          our server also reads the article itself so the explanation can be more specific; it
          isn&apos;t stored or shown to you. Four sports sites (Pro Football Rumors, Hoops Rumors, MLB Trade
          Rumors, and Pro Hockey Rumors) put the article&apos;s text in their public feeds, and the app sends
          part of it for the same use. We never send your exact age, name, or precise location.
          Anthropic acts as a data processor for this feature.
        </ThemedText>
        <ThemedText style={styles.paragraph}>
          If you set a city, opening the app also tells our server, without a tap, which city you
          chose and nothing else from your preferences, to show &quot;What affects you today.&quot;
          Once a day per city, our server sends Anthropic that city&apos;s recent headlines and
          short summaries, a few national ones, and the city&apos;s name; every reader there gets
          the same answer. Articles it picks are handled as described above.
        </ThemedText>
        <ThemedText style={styles.paragraph}>
          If you turn on the morning alert (off by default) and have set a city, our server stores
          an alert ID for your phone and your city, and nothing else with them, to send you a local
          story. Alerts are delivered through Expo and Apple or Google, which receive the alert ID
          and the alert&apos;s text. Turning it off deletes both from our server as soon as the app
          can reach it; otherwise they are deleted after 60 days without you opening the app.
        </ThemedText>
        <ThemedText style={styles.paragraph}>
          To keep the app fast and affordable, we cache generated explanations on our own server
          infrastructure (currently Upstash). The cache is keyed by the article and, for the
          personalized portion, by your bucketed age range, political leaning, gender, and region
          — never by anything tied to you or your device.
        </ThemedText>
        <ThemedText style={styles.paragraph}>
          Political opinion is treated as sensitive data in some jurisdictions (GDPR
          &quot;special category data,&quot; CCPA/CPRA &quot;sensitive personal
          information&quot;) — setting it is entirely optional. Gender is not on either of
          those lists, but we still treat it with the same care: optional, device-local, and
          bucketed.
        </ThemedText>

        <ThemedText type="subtitle" style={styles.heading}>Lightbulb Pro (optional subscription)</ThemedText>
        <ThemedText style={styles.paragraph}>
          Lightbulb is free to download, and a limited number of AI explanations per day are free.
          Lightbulb Pro, an optional subscription, unlocks unlimited explanations and the daily audio
          briefing. Payments are handled by Apple or Google — we never see your card details. We use
          RevenueCat to manage subscriptions; it assigns the app a random, anonymous identifier (not
          your name, email, or advertising ID) and receives your purchase history from the store.
        </ThemedText>
        <ThemedText style={styles.paragraph}>
          Each AI request includes that anonymous identifier (on web, a random one stored in your
          browser) so our server can count today&apos;s free uses and check whether Pro is active.
          It is used for nothing else: never stored with your preferences, never sent to Anthropic,
          and never used for advertising or analytics. Daily counts are deleted after 2 days.
        </ThemedText>

        <ThemedText type="subtitle" style={styles.heading}>News sources</ThemedText>
        <ThemedText style={styles.paragraph}>
          Lightbulb aggregates headlines from public RSS feeds and links to the original publisher
          for every article — we don&apos;t republish full article text. On web, RSS and
          article-image fetches are routed through our own server, not a third party — no outside
          service sees which feeds or articles you&apos;re loading.
        </ThemedText>
        <ThemedText style={styles.paragraph}>
          The Weather page shows the forecast and weather warnings from the National Weather
          Service. Our server asks for them by city, so the Weather Service learns nothing about you.
        </ThemedText>
        <ThemedText style={styles.paragraph}>
          The Going Out page lists concerts and shows from SeatGeek or Ticketmaster, comedy clubs&apos;
          own listings, local papers&apos; events stories, and, in Philadelphia, quizzo nights from a public
          Google Sheet kept by local fans. Our server fetches these by city, so none of them learns
          anything about you. Tapping an event opens the seller&apos;s or club&apos;s own page, where its
          privacy policy applies.
        </ThemedText>
        <ThemedText style={styles.paragraph}>
          The Food &amp; Drink page lists MICHELIN Guide stars and Bib Gourmands (names, addresses, and
          links only) and headlines from local food writers&apos; public feeds, such as Eater. Our server
          fetches these by city. If you turn on &quot;Nearest,&quot; your phone asks for your location and the
          app uses it on your phone to put the closest places first. Your location is never sent to us or
          anyone else, and turning the switch off stops it. You can also turn location off for Lightbulb in
          your phone&apos;s Settings. Instead of your location, you can pick a neighborhood in Preferences, from
          a list built into the app (from OpenStreetMap); only something not on the list, like a zip code, is
          looked up once with Apple&apos;s maps service. Your neighborhood is kept only on your phone, and its
          page is put together there from the news the app already has. Booking, directions, and website buttons open Resy, OpenTable, Tock,
          SevenRooms, Apple Maps, or the restaurant&apos;s own site, where their privacy policies apply.
          Stories and places you save, and the Quill result Quill hands back when you finish, are kept only on
          your phone.
        </ThemedText>

        <ThemedText type="subtitle" style={styles.heading}>What we don&apos;t do</ThemedText>
        <ThemedText style={styles.paragraph}>
          As of this writing, Lightbulb shows no ads, uses no analytics or crash-reporting tools,
          doesn&apos;t collect hardware device or advertising identifiers or precise location (the
          only identifiers are the anonymous one and the optional alert ID described above), and doesn&apos;t sell or share
          your data for advertising. If any of this
          changes, we&apos;ll update this policy first.
        </ThemedText>

        <ThemedText type="subtitle" style={styles.heading}>Children&apos;s privacy</ThemedText>
        <ThemedText style={styles.paragraph}>
          Lightbulb is not directed at children, and the age-range preference starts at 18-24. We
          do not knowingly collect data from children.
        </ThemedText>

        <ThemedText type="subtitle" style={styles.heading}>Contact us</ThemedText>
        <ThemedText style={styles.paragraph}>
          Questions about this policy or your data: use the contact form at{' '}
          <ThemedText type="link" onPress={() => Linking.openURL(CONTACT_URL)}>getlightbulb.app/#support</ThemedText>. The
          form asks for your name, email, and message, which are delivered to us by Web3Forms and
          used only to reply to you. Using it is optional and separate from the app.
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 60,
  },
  title: {
    marginBottom: 4,
  },
  meta: {
    fontSize: 13,
    opacity: 0.6,
    marginBottom: 20,
  },
  heading: {
    marginTop: 20,
    marginBottom: 8,
  },
  paragraph: {
    fontSize: 15,
    lineHeight: 22,
    opacity: 0.9,
    marginBottom: 8,
  },
});

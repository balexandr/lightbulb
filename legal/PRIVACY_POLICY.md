# Lightbulb Privacy Policy

**DRAFT — not reviewed by a lawyer.** This is an engineering-written first
pass, accurate to the app's actual code as of the date below. Have an
actual attorney review it — especially the political-preference handling
below — before publishing or submitting to an app store. Fill in the
bracketed placeholders before publishing.

Last updated: 2026-12-15 · Effective date: 2026-12-08

## Who we are

Lightbulb is developed by Bryan Alexander. If you have questions about
this policy or your data, contact us at
https://getlightbulb.app/#support.

## No account required

Lightbulb doesn't require you to create an account, sign in, or provide
your name, email address, or any other identifying information to use
the app.

## Information you provide

In the app's Preferences screen, you may optionally set:

- **Age range** (a broad bracket, e.g. "25-34" — not your exact age)
- **Political leaning** (a broad category, e.g. "progressive," "moderate,"
  "conservative" — not a detailed political profile)
- **Gender** (Woman, Man, or Non-binary — entirely optional, with an
  explicit "Prefer not to say" choice that behaves the same as never
  setting it)
- **Location** (a metro area such as "Philadelphia" or "Kansas City", or a
  broad region such as "Northeast" — never your address, zip code, or
  device location)

All of these are stored **only on your device** (local app storage), not
on any server or account we control, with one exception: if you turn on
the morning alert, our server stores your city (see "Morning alert"). You can change or clear any of them
at any time in Preferences, and clearing them deletes them from your
device.

The app does not collect your name, email address, exact age, or
precise location, and nothing in the app's Preferences screen asks for
them. (The optional "Nearest" switch reads your phone's location, but
only on the phone; see Food & Drink below.)

**Political opinion is treated as sensitive data in some jurisdictions**
(e.g. "special category data" under GDPR Article 9, "sensitive personal
information" under CCPA/CPRA). Setting a political-leaning preference is
entirely optional, and the app functions fully without it.

**Gender, by contrast, is not on either of those lists** — GDPR Article 9
covers data about sex life or sexual orientation, and CPRA's sensitive-PI
list doesn't include gender or political affiliation at all. We're still
treating it with the same care (optional, device-local, bucketed, never
required) since it's still personal data, just not one that triggers the
heavier special-category consent requirements political opinion does.
[Not legal advice — verify this characterization if it matters for your
jurisdiction.]

## The "Illuminate" AI feature

When you tap "Illuminate" on an article, the app sends the following to
our AI provider, **Anthropic** (maker of Claude), to generate an
explanation:

- The article's headline, source name, and domain (e.g. "bbc.com"), and
  the short summary the publisher includes in its own RSS feed, plus the
  headlines and summaries other outlets in your feed gave the same story
- For publishers whose robots.txt permits AI use (currently 33 local
  outlets, such as WHYY, KQED, and MPR News), the article's link: our server fetches the article text itself,
  identifying as "LightbulbBot", and passes it to Anthropic only to write
  the explanation. It is not stored or shown to you. Four sports sites
  (Pro Football Rumors, Hoops Rumors, MLB Trade Rumors, and Pro Hockey
  Rumors) include the article's text in their public feeds; the app sends
  up to 3,000 characters of it, for the same use. Every other publisher's
  full article text is never sent.
- If you've set them **and allowed it** (the app asks first, and the choice
  can be changed anytime in Preferences): your bucketed age range, political leaning, gender,
  and region (e.g. "25-34," "progressive," "woman," "northeast") — never
  your exact age, name, or precise location

Anthropic acts as a data processor for this feature. See
[Anthropic's privacy policy](https://www.anthropic.com/legal/privacy) for
how they handle data submitted to their API.

### "What affects you today"

If you set a city, opening the app also tells our server, without a tap,
**which city you chose and nothing else** from your preferences. Once a
day per city, our server sends Anthropic that city's recent headlines and
short summaries, a few national ones, and the city's name, to pick the
ones that touch people there; every reader in the city gets the same
answer. For the stories it picks, the article handling above applies too.
With no city set, nothing is sent until you tap Illuminate.

### Morning alert (optional, off by default)

If you turn on the morning alert and have set a city, our server stores
**an alert ID for your phone (a push token) and your city**, so it can
send you a local story. Nothing else is stored with them: not your age,
political leaning, gender, or Lightbulb Pro identifier. Alerts are
delivered through **Expo** and **Apple** or **Google**, which receive the
alert ID and the alert's text. Turning the alert off deletes both from
our server (as soon as the app can reach it); otherwise they are deleted
after 60 days without you opening the app.

### Caching (why this matters for your privacy)

To avoid generating the same explanation repeatedly and to keep the app
fast and affordable to run, we cache AI-generated explanations on our own
server infrastructure, currently hosted via **Upstash** (a Redis
database provider). This cache is keyed by the article and, for the
personalized portion of the explanation, by your *bucketed* age range,
political leaning, gender, and region (e.g. a cache key might look like
`article-x::25-34::progressive::woman::northeast`) — never by any
identifier tied to you or your device. Upstash cannot connect a cached
entry back to any individual user.

This means a bucketed category value (like "progressive") can
transiently exist in our cache infrastructure, associated only with an
article and not with you personally. **This is a nuance worth specific
legal review** given political opinion's sensitive-data status in some
jurisdictions — the data is anonymized/aggregated at the point it's
cached, but a cautious reading of some regulations may still warrant
explicit disclosure, which this section is intended to provide.

## Lightbulb Pro (optional subscription)

Lightbulb is free to download. The news feed, filters, and coverage
comparison are free. A limited number of AI explanations per day are free;
**Lightbulb Pro**, an optional subscription, unlocks unlimited AI
explanations and the daily audio briefing.

Purchases are processed by **Apple (App Store)** or **Google (Google
Play)** — we never see or store your payment card details. We use
**RevenueCat** to manage subscriptions. RevenueCat assigns the app a
random, anonymous identifier (not your name, email, or advertising ID)
and receives your purchase history from Apple or Google so the app knows
whether Pro is active. See
[RevenueCat's privacy policy](https://www.revenuecat.com/privacy).

To enforce the free daily limit, every AI request from the app includes
that anonymous identifier (on web, a random identifier stored in your
browser). Our server uses it **only** to count today's free uses (that
count is stored with the identifier and deleted after 2 days) and to ask
RevenueCat whether Pro is active. The identifier is never stored together
with your preferences, never sent to Anthropic, and never used for
advertising or analytics.

## News sources

Lightbulb aggregates headlines from public RSS feeds, currently: BBC,
NPR, PBS NewsHour, Ars Technica, TechCrunch, The Guardian, Al Jazeera,
CBC, The New York Times, Wired, Engadget, KFF Health News, and The Center
Square, plus these hyperlocal
sources, each fetched and shown only for readers who set the matching city
in Preferences: WHYY and Billy Penn (Philadelphia), Gothamist (New York
City), LA Public Press and CalMatters (Los Angeles), Block Club Chicago
(Chicago), KQED and CalMatters (Bay Area), WTOP (Washington, D.C.), KJZZ
(Phoenix), KPBS and CalMatters (San Diego), Texas Tribune (Houston,
Dallas–Fort Worth, Austin, San Antonio), TPR (San Antonio), WDET
(Detroit), MPR News (Minneapolis–St. Paul), The Nevada Independent (Las
Vegas), WPLN (Nashville), Signal Cleveland (Cleveland), The Lens and WWNO
(New Orleans), WFYI (Indianapolis), WOSU (Columbus), WLRN (Miami), WUWM
(Milwaukee), WFAE (Charlotte), KCUR (Kansas City), GBH, CommonWealth
Beacon, and WBUR (Boston), Rough Draft Atlanta and Capital B Atlanta
(Atlanta), The Seattle Times and KNKX (Seattle), Denverite, CPR News,
and Colorado Newsline (Denver), PublicSource and WESA (Pittsburgh), The Baltimore Banner and
WYPR (Baltimore), WVXU (Cincinnati), WUSF (Tampa Bay), Central Florida
Public Media and Orlando Weekly (Orlando), BTPM (Buffalo), OPB
(Portland), Abridged and CalMatters (Sacramento), St. Louis Public Radio
(St. Louis), KUER (Salt Lake City), MLK50 and Tennessee Lookout
(Memphis), OKC Free Press and KOSU (Oklahoma City), Jacksonville Today
(Jacksonville), and WUNC and INDY Week (Raleigh–Durham). [Reddit support exists in the
app's code but is disabled by default as of this writing — update this
section if it's ever turned back on.] For readers who set a city with a
major sports team, the Sports section also reads that city's team sites,
MLB.com, MLB Trade Rumors, Hoops Rumors, Pro Football Rumors, Pro Hockey
Rumors, fan sites (such as FanSided and The Hockey Writers), and sports
newsrooms. The teams you pick stay on your
phone; tapping Illuminate on a sports story sends the story and its team,
and nothing about you. Scores come from BALLDONTLIE and Highlightly, through
our server: the app asks it for today's games by sport (such as hockey), and
neither service learns anything about you. We link to the original publisher
for every article; we don't republish full article text.

The Weather page shows the forecast and weather warnings from the
**National Weather Service**. Our server asks for them by city (the
city's center); the Weather Service learns nothing about you.

The Going Out page lists concerts and shows from **SeatGeek** or
**Ticketmaster**, comedy clubs' own listings from their websites, local
papers' events stories from their public RSS feeds, and, in Philadelphia,
quizzo nights from a public Google Sheet kept by local quizzo fans. Our
server fetches these by city (the city's center and a radius) and keeps
them a short while; none of these services learns anything about you.
Tapping an event opens the seller's or club's own page, where its privacy
policy applies.

The Food & Drink page lists **MICHELIN Guide** stars and Bib Gourmands
(names, addresses, and links only) and headlines from local food writers'
public feeds, such as **Eater**. Our server fetches these by city. If you
turn on **"Nearest"**, your phone asks for your location and the app uses
it on your phone to put the closest places first. Your location is never
sent to us or anyone else, and turning the switch off stops it; you can
also turn location off for Lightbulb in your phone's Settings. Instead of
your location, you can pick a neighborhood in Preferences, from a list
built into the app (from OpenStreetMap); only something not on the list,
like a zip code, is looked up once with Apple's maps service. Your
neighborhood is kept only on your phone, and its page is put together
there from the news the app already has. Booking,
directions, and website buttons open Resy, OpenTable, Tock, SevenRooms,
Apple Maps, or the restaurant's own site, where their privacy policies
apply. Stories and places you save, and the Quill result Quill hands
back when you finish, are kept only on your phone.

On the web version of the app, RSS and article-image fetches are routed
through our own server (`/api/rss-proxy`), not a third party, to work
around browser cross-origin restrictions. No outside service sees the
URLs being fetched (RSS feed URLs and article URLs) — this used to go
through a third-party proxy, api.allorigins.win, but that dependency was
removed after it had a full outage that took every news source down at
once.

## Contacting us

The contact form on our website (getlightbulb.app) asks for your name,
email address, and message. It is optional and separate from the app.
Messages are delivered to us by email through **Web3Forms**, and we use
them only to reply to you. See
[Web3Forms' privacy policy](https://web3forms.com/privacy).

## What we don't do

As of this writing, Lightbulb:

- Does not show ads or use any advertising SDK
- Does not use your purchase or usage data for advertising (the optional
  Pro subscription is described above)
- Does not use analytics or tracking SDKs
- Does not use crash-reporting tools
- Does not collect hardware device identifiers, advertising IDs, or
  precise location (the only identifiers are the random, anonymous one
  described under Lightbulb Pro and, if you turn it on, the morning
  alert's ID)
- Does not sell or share your data with third parties for advertising

If any of this changes (e.g. ads, analytics, or accounts are added
later), this policy will be updated first.

## Children's privacy

Lightbulb is not directed at children, and the age-range preference
starts at 18-24. We do not knowingly collect data from children.

## Changes to this policy

We'll update the "Last updated" date above when this policy changes. If
we start collecting new categories of data, we'll update this policy
before that change ships.

## Contact us

Questions about this policy or your data: https://getlightbulb.app/#support

# App Store Privacy Nutrition Label — worksheet

**DRAFT — this is a starting point for filling out the actual App Store
Connect privacy questionnaire, not a substitute for it.** Apple's
categories and their exact rules change; verify each row against the
current App Store Connect UI when you actually submit, not just this
file. Best-effort mapping based on the app's code as of this writing —
rows marked ⚠️ need a second look before you submit, since they hinge on
Apple-specific judgment calls, not just "do we collect X."

Per docs/TECHNICAL_GUIDE.md §12.4: mis-declaring the political-belief
data type is a more common rejection/removal reason in practice than
content-moderation issues. Don't skip the ⚠️ rows.

## How to read this

For each Apple category: do we collect it, and if so, is it "Linked to
You" (tied to identity), "Used to Track You" (linked across apps/sites
for advertising), or "Not Linked to You" (collected but not tied to an
identifiable person). Lightbulb has no accounts, no device/advertising
IDs sent anywhere, and no analytics SDK — so anything we do collect
should land in "Not Linked to You," but confirm that reasoning holds up
under Apple's actual definitions before you rely on it.

| Apple category | Collected? | Suggested declaration | Notes |
|---|---|---|---|
| Contact Info (name, email, phone, address) | No | — | No account, no forms collecting this |
| Health & Fitness | No | — | |
| Financial Info | No | — | Apple processes payment; we never receive card details |
| Location (precise or coarse) | ⚠️ Yes (coarse only) | Likely "Not Linked to You" | §17.4: the city or broad region the reader picks (e.g. "philadelphia," "northeast"), never their neighborhood, zip code, or device GPS. The city name is also sent, with no other preferences, for "What affects you today" (see the Privacy Policy). Same path as age range below - bucketed, device-local by default, sent per-request to Anthropic and transiently in our cache key. Confirm whether Apple's "Location" category is meant for this coarse, self-reported case or only device-sensor location before relying on this row. Device GPS (the Food & Drink "Nearest" switch) is read and used on the phone only and never sent off it, so under Apple's definition it isn't collected; it still shows the iOS permission prompt (text in app.json). |
| **Sensitive Info — Political opinion** | ⚠️ Yes | Likely "Not Linked to You" | User-set, device-local by default; bucketed value is sent to Anthropic per-request and transiently appears in our Redis cache key (see PRIVACY_POLICY.md "Caching") — never sent to Anthropic with any identifier, and never stored with one. ⚠️ Since Lightbulb Pro, the request *to our server* carries the anonymous RevenueCat ID alongside the bucket (for free-tier metering); the server uses the ID only for the quota counter and never logs or stores the two together. Whether "Not Linked to You" still holds when both arrive in one request is exactly the question to put to a reviewer. This is the highest-scrutiny row; get real legal/App-Review-experienced eyes on it before submitting. |
| Contacts (address book) | No | — | Not accessed |
| User Content (photos, videos, messages, etc.) | No | — | No user-generated content in the app |
| Browsing History | No | — | We don't track which articles you open across sessions |
| Search History | No | — | No in-app search feature currently |
| **Identifiers — User ID** | ⚠️ Yes | Likely "Linked to You", purpose App Functionality | Added with Lightbulb Pro: RevenueCat's random anonymous app user ID, sent with each AI request for free-tier metering and Pro checks, and to RevenueCat. Not a device/advertising ID. It is tied to purchase history, so treat it as linked. No tracking. |
| **Identifiers — Device ID** | ⚠️ Yes | Ask a reviewer (likely "Linked to You"), purpose App Functionality | Only with the opt-in morning alert: a push token stored on our server with the reader's city (so the Location row above applies too, stored this time). Deleted when turned off or after 60 days unused. No tracking. |
| **Purchases — Purchase History** | ⚠️ Yes | Likely "Linked to You", purpose App Functionality | Lightbulb Pro subscription, via Apple IAP + RevenueCat. Check RevenueCat's current App Store privacy guidance for exactly what its SDK collects (it publishes one) and mirror it here. |
| Usage Data (product interaction, ad data) | No | — | No analytics SDK integrated as of this writing |
| Diagnostics (crash/performance data) | No | — | No crash reporting SDK integrated as of this writing |
| **Other Data — Age range** | ⚠️ Yes | Likely "Not Linked to You" | Same path as political opinion: bucketed (e.g. "25-34"), device-local by default, sent per-request to Anthropic and transiently in our cache key. Not Apple's typical "Sensitive Info" bucket, but still real data leaving the device — probably belongs under "Other Data," confirm the exact sub-type when filling out App Store Connect. |
| **Other Data — Gender** | ⚠️ Yes | Likely "Not Linked to You" | Same path as age range: bucketed (Woman/Man/Non-binary), device-local by default, optional with an explicit "Prefer not to say," sent per-request to Anthropic and transiently in our cache key. Unlike political opinion, gender is not GDPR special-category or CPRA sensitive-PI data as such (see PRIVACY_POLICY.md) - but Apple's own privacy-label taxonomy may still have a specific place for it (check "Contact Info" vs "Other Data" in the live questionnaire, don't assume it maps the same way as age range). |

## If/when this changes

Update this worksheet (and the actual App Store Connect declaration)
*before* shipping any of the following, not after:

- Ads or an ad SDK (adds Identifiers/Usage Data, likely "Used to Track
  You" depending on the SDK)
- Analytics or crash reporting (adds Usage Data / Diagnostics)
- Accounts or sign-in (adds Contact Info, and likely upgrades the
  political-opinion/age/gender/location rows from "Not Linked to You" to
  "Linked to You," since they'd now be tied to an identity)
- Precise (device-sensor) location collection - coarse, self-reported
  region is already covered above; this is about adding GPS/precise
  location on top of that, a materially different privacy posture

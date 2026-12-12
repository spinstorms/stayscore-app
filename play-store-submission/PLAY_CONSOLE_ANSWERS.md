# Google Play Console — Verbatim Submission Pack for StayOdds

**App Package ID:** `com.stayodds.app`  
**Version:** `1.0.0` (`versionCode: 1`)  
**Production Binary (already signed via Expo EAS — do NOT rebuild):**  
`application-461b5301-52f3-4113-841a-35f127f3a351.aab` (EAS Build ID: `461b5301-52f3-4113-841a-35f127f3a351`)  
**Verified Against:** `app.json`, `app.config.js`, `package.json`, `components/SupportModals.tsx`, `components/map/NativeHotelMap.native.tsx`, `lib/api.ts`, and live Privacy Policy (`https://uncharteditinerary.com/privacy/`, HTTP 200).

---

## Missing Placeholders / Items to Confirm Before Submitting

None of the required listing URLs or emails are missing — all were verified live (`HTTP 200`):

- **Support / Store Contact Email:** `hello@uncharteditinerary.com` *(verified in `store/review-info.json` and live Privacy Policy — replace only if you prefer a different public inbox on the Play Store listing).*
- **Live Privacy Policy URL:** `https://uncharteditinerary.com/privacy/` *(HTTP 200; Section 6 specifically covers the StayOdds Android & iOS app).*
- **Demo Login Credentials:** **Not required** — StayOdds has **no user accounts, no login wall, and no paywall**.
- **Developer Phone Number (Optional in Store Settings):** Leave blank on the public Store Listing if you do not want a public phone number displayed. *(Note: Play Console requires a private verified phone number on your Google Play Developer Account profile, which is separate from Store Settings.)*
- **Closed Testing Testers List (Personal Play Developer Accounts only):** Google requires at least **12 testers** opted in continuously for **14 days** before you can click **Apply for production**. Prepare a list of 12+ Gmail addresses (or a Google Group) to add in **Closed testing → Testers**.
- **Optional Privacy Policy Polish:** Your live Privacy Policy already discloses Web3Forms, YouTube, and Google Maps. You may optionally add one line in Section 6 noting that the app uses Expo (`expo-updates`) to deliver over-the-air bug fixes and Google Maps SDK for Android for interactive maps.

---

## 1. Create App / App Setup
*Play Console menu: **All apps → Create app***

| Field | Verbatim Value |
|---|---|
| **App name** | `StayOdds: Hotel Score Compare` |
| **Default language** | `English (United Kingdom) – en-GB` *(or `English (United States) – en-US`; identical English copy works for both, and 12 additional locales are already translated in `store/google-play/`)* |
| **App or game** | `App` |
| **Free or paid** | `Free` |
| **Developer Program Policies declaration** | `Checked (Yes)` |
| **US export laws declaration** | `Checked (Yes)` |

---

## 2. Main Store Listing
*Play Console menu: **Grow users → Store presence → Main store listing***

### App name *(29 / 30 characters)*
```text
StayOdds: Hotel Score Compare
```

### Short description *(77 / 80 characters)*
```text
Compare luxury hotels by real guest scores, critics and our own filmed stays.
```

### Full description *(1,726 / 4,000 characters)*
```text
StayOdds helps you choose a luxury hotel the honest way: by what real guests say, what the critics think, and what we found when we stayed there ourselves.

Every hotel gets a StayOdds score — your odds of a great stay — calculated from verified guest reviews, the leading critics' lists (MICHELIN Keys, Forbes Travel Guide, The World's 50 Best Hotels, LA LISTE, and Travel + Leisure), and, for the hotels we have filmed, our own first-hand stay.

WHAT YOU CAN DO
• Describe your trip in plain English, like "sunny Caribbean in January", and see hotels that fit
• Compare two or three luxury hotels side by side, with clear insights on where they differ
• Explore 3,900+ luxury hotels on the interactive map, in street, satellite, or hybrid view
• See where critics and real guests disagree, which hotel brands guests rate highest, and where the best value is
• Browse curated award lists including MICHELIN Keys, Forbes Five-Star, World's 50 Best, LA LISTE Top 1000, and T+L World's Best
• Watch full hotel reviews and travel shorts from The Uncharted Itinerary right inside the app
• Check holiday dates and the best months to travel for each property
• Save a personal shortlist and share hotel comparisons as clean image cards

MADE FOR BIG SCREENS
Built for phones, foldables, and tablets alike: side-by-side hotel comparisons on unfolded devices, a dedicated navigation rail on foldables such as Pixel Fold, and a split-pane layout on Android tablets.

HONEST BY DESIGN
No account required and no ads in the app. If you book through one of our partner links we may earn a small commission at no extra cost to you — it never changes a hotel's score.

From The Uncharted Itinerary, an independent UK luxury travel channel.
```

### Graphics to Upload (from `./play-store-submission/graphics/`)

| Play Console Upload Slot | File Path | Verified Dimensions | Mode / Format | File Size |
|---|---|---|---|---|
| **App icon** (512×512, 32-bit PNG, max 1024 KB) | `graphics/icon-512x512.png` | `512 × 512` | 32-bit PNG (`RGBA`) | `26.1 KB` |
| **Feature graphic** (1024×500, max 15 MB) | `graphics/feature-graphic-1024x500.png` | `1024 × 500` | PNG (`RGB`) | `499.4 KB` |
| **Phone screenshots** (6 images, exact 9:16) | `graphics/screenshots/phone/01-home.png` through `06-watch.png` | `1080 × 1920` each | PNG (`RGB`) | `234.6 KB – 1,590.6 KB` |
| **7-inch tablet screenshots** (6 images, 10:16) | `graphics/screenshots/tablet/7-inch/01-home.png` through `06-watch.png` | `1200 × 1920` each | PNG (`RGB`) | `301.6 KB – 1,892.5 KB` |
| **10-inch tablet screenshots** (6 images, 10:16) | `graphics/screenshots/tablet/10-inch/01-home.png` through `06-watch.png` | `1600 × 2560` each | PNG (`RGB`) | `320.0 KB – 2,780.8 KB` |

*Optional: YouTube promo video URL — leave blank for initial launch, or paste a channel trailer from `https://www.youtube.com/@TheUnchartedItinerary`.*

---

## 3. Store Settings
*Play Console menu: **Grow users → Store presence → Store settings***

| Field | Verbatim Value |
|---|---|
| **App or game** | `App` |
| **Category** | `Travel & Local` |
| **Tags (choose up to 5 from Play Console tag picker)** | `Travel`, `Hotels`, `Vacation`, `Trip planning`, `Reviews` *(pick the closest available tags in Google Play's predefined Travel & Local tag list)* |
| **Email address** | `hello@uncharteditinerary.com` |
| **Phone number** | *(Leave blank — optional)* |
| **Website** | `https://stayodds.com/` |
| **External marketing** | `Checked (Advertise my app outside of Google Play)` *(optional; safe to leave checked)* |

---

## 4. App Content & Policy Declarations
*Play Console menu: **Monitor and improve → Policy and programs → App content***

### 4.1 Privacy Policy
- **Privacy policy URL:**
```text
https://uncharteditinerary.com/privacy/
```

### 4.2 App Access
- **Selection:** `All functionality in my app is available without any access restrictions`
- **Reason:** StayOdds requires no login, no account creation, no subscription, and no region lock. All 3,900+ luxury hotel scorecards, interactive map, head-to-head comparison, Guest Insights, award lists, and YouTube review embeds are immediately accessible on first launch.

### 4.3 Ads
- **Selection:** `No, my app does not contain ads`
- **Verified against `package.json` & `app.json`:** Zero advertising SDKs (`AdMob`, `AppLovin`, `ironSource`, `Meta Audience Network`, etc.) are installed or loaded in the native app. *(Outbound hotel booking links open external partner sites in the system browser and may carry affiliate parameters, which are disclosed in the store description and Privacy Policy, not in-app display ads.)*

### 4.4 Content Rating (IARC Questionnaire)
- **Email address for rating certificate:** `hello@uncharteditinerary.com`
- **App category:** `Reference, News, or Educational` *(or `All Other App Types → Utility, Productivity, Communication, or Other` if Play Console presents the streamlined 3-bucket selector — select `Utility, Productivity, Communication, or Other`)*

| Questionnaire Section | Answer | Notes |
|---|---|---|
| **Violence** (depictions, references, gore) | `No` | Luxury hotel ratings and travel reviews only. |
| **Sexuality / Nudity** | `No` | Standard hotel/resort/pool photography only. |
| **Language** (profanity / crude humor) | `No` | Editorial travel copy only. |
| **Controlled Substances** (alcohol, tobacco, drugs references) | `No` | Not a focus or reference of the app. |
| **Gambling** (simulated or real-money) | `No` | "StayOdds" refers strictly to hotel quality odds; zero gambling or betting mechanics. |
| **User Interaction** (can users natively exchange user-generated content with other users?) | `No` | No public comments, chat, or user-to-user messaging. Optional forms go only to the developer's inbox. |
| **Shares user's current physical location with other users** | `No` | No location sharing; no GPS permission on Android. |
| **Allows users to purchase digital goods** | `No` | No in-app purchases or subscriptions. |
| **Is the app a web browser or search engine** | `No` | Curated luxury hotel directory and comparison tool. |
| **Is the app primarily a news or educational product** | `No` | Travel & hotel comparison utility. |

- **Expected Rating:** `Everyone` (ESRB) / `PEGI 3` / `USK 0` / `G`.

### 4.5 Target Audience and Content
- **Target age group(s):** Check **`18 and over`** *(luxury hotel research, pricing, and external booking links are aimed exclusively at adult travellers).*
- **Could your store listing unintentionally appeal to children?** **`No`**

### 4.6 News Apps
- **Is your app a news app?** **`No`**

### 4.7 COVID-19 Contact Tracing and Status Apps
- **My app is not a publicly available COVID-19 contact tracing or status app:** **`Checked`**

### 4.8 Health Apps
- **My app does not have any health features:** **`Checked`**

### 4.9 Government Apps
- **Is your app developed by or on behalf of a government?** **`No`**

### 4.10 Financial Features
- **My app doesn't provide any financial features:** **`Checked`** *(the app displays hotel nightly rate estimates and outbound travel links only; it does not process payments, banking, lending, crypto, or brokerage services).*

### 4.11 Advertising ID
- **Does your app use advertising ID?** **`No`** *(no ad SDKs, no `com.google.android.gms.permission.AD_ID` used in app code).*

---

## 5. Data Safety Form (Verified Against `package.json`, `app.json` & SDK Docs)
*Play Console menu: **Monitor and improve → Policy and programs → App content → Data safety***

### Why these exact answers?
Audited directly from `package.json`, `app.json`, `components/SupportModals.tsx`, `components/map/NativeHotelMap.native.tsx`, and `lib/api.ts`:
1. **Our own app code** collects zero personal info, zero login/auth, zero GPS location, and zero analytics — the **only** user data sent off-device by our code is optional free-text typed into **Request a Resort** or **Quick App Feedback** (`https://api.web3forms.com/submit`, which does not ask for name or email). Everything else (saved shortlist, language, hotel cache) stays on-device in `AsyncStorage` / `expo-file-system`.
2. **Bundled SDKs (`expo-maps` → Google Maps SDK for Android, and `expo-updates` → EAS Update)** automatically send standard technical metadata over HTTPS (IP-derived approximate location, map camera pan/zoom interactions, SDK crash logs/diagnostics, and a pseudonymous SDK/install ID) to render maps and deliver OTA bug fixes. Disclosing these SDK telemetry items prevents automated Google Play Data Safety rejections.

### Step 1: Data Collection and Security

| Play Console Question | Verbatim Answer |
|---|---|
| **Does your app collect or share any of the required user data types?** | **`Yes`** |
| **Is all of the user data collected by your app encrypted in transit?** | **`Yes`** *(all endpoints — Supabase, StayOdds, Web3Forms, Google Maps SDK, Expo Updates, YouTube — use HTTPS/TLS)* |
| **Which of the following methods of account creation does your app support?** | Select **`My app does not allow users to create an account`** |
| **Do you provide a way for users to request that their data is deleted?** | **`Yes`** *(users can request deletion of any optional form submission via email/contact form)* |
| **Delete data URL** *(if Play Console asks for a web URL for non-account data deletion)* | `https://uncharteditinerary.com/contact/` *(or `https://uncharteditinerary.com/privacy/`)* |
| **Independent security review** | Leave unchecked (`No`) |

### Step 2: Data Types to Select

Check **ONLY** the 6 data types below (leave Personal info, Financial info, Health and fitness, Messages, Photos and videos, Audio, Files and docs, Calendar, Contacts, and Web browsing **UNCHECKED**):

| Category | Data Type | Check? | Source in Codebase |
|---|---|---|---|
| **Location** | **Approximate location** | **YES** | Google Maps SDK for Android (`expo-maps`) collects IP address / network request metadata (GPS is **not** used; leave *Precise location* **UNCHECKED**). |
| **App activity** | **App interactions** | **YES** | Google Maps SDK for Android (`expo-maps`) collects map pan/zoom camera events to operate & improve Maps. |
| **App activity** | **Other user-generated content** | **YES** | Optional *Request a Resort* and *Quick App Feedback* text submitted via `SupportModals.tsx` → Web3Forms. |
| **App info and performance** | **Crash logs** | **YES** | Google Maps SDK for Android crash stack traces + `expo-updates` native rollback/crash diagnostics. |
| **App info and performance** | **Diagnostics** | **YES** | Google Maps SDK for Android & `expo-updates` device model, OS version, and SDK request metadata. |
| **Device or other IDs** | **Device or other IDs** | **YES** | Pseudonymous Google Maps SDK identifier + random Expo Updates client ID (never linked to user identity or ads). |

### Step 3: Data Usage and Handling (Per Selected Data Type)

| Data Type | Collected or Shared? | Processed ephemerally? | Required or Optional? | Purposes |
|---|---|---|---|---|
| **Location → Approximate location** | `Collected` *(NOT Shared)* | `No` | `Data collection is required (users can't turn off this data collection)` | `App functionality`, `Analytics` |
| **App activity → App interactions** | `Collected` *(NOT Shared)* | `No` | `Data collection is required (users can't turn off this data collection)` | `App functionality`, `Analytics` |
| **App activity → Other user-generated content** | `Collected` *(NOT Shared)* | `No` | `Users can choose whether this data is collected` (**Optional**) | `App functionality` |
| **App info and performance → Crash logs** | `Collected` *(NOT Shared)* | `No` | `Data collection is required (users can't turn off this data collection)` | `App functionality`, `Analytics` |
| **App info and performance → Diagnostics** | `Collected` *(NOT Shared)* | `No` | `Data collection is required (users can't turn off this data collection)` | `App functionality`, `Analytics` |
| **Device or other IDs → Device or other IDs** | `Collected` *(NOT Shared)* | `No` | `Data collection is required (users can't turn off this data collection)` | `App functionality`, `Analytics` |

> **Why "Collected" and NOT "Shared"?**  
> Under Google Play's Data Safety definitions, transferring data to a service provider acting on your behalf (Web3Forms for inbox delivery, Expo for OTA updates, Google Maps SDK for map rendering) counts as **Collection**, not third-party **Sharing** (no data is sold, brokered, or used for cross-app advertising).

---

## 6. Testing Track Release (Initial Closed Testing)
*Play Console menu: **Test and release → Testing → Closed testing → Manage track → Create new release***

### App Bundle to Upload
- Upload your existing locally saved, EAS-signed production bundle:  
  `/Users/oliverkhademi/Documents/application-461b5301-52f3-4113-841a-35f127f3a351.aab`
- **Release name:** `1 (1.0.0)` *(auto-filled by Play Console from the `.aab`)*

### Release Notes (`en-GB` / `en-US`) *(475 / 500 characters)*
```text
Initial Closed Testing release of StayOdds (v1.0.0):
• Explore 3,900+ luxury hotels with StayOdds scores combining verified guest reviews, major critic awards (MICHELIN Keys, Forbes, World's 50 Best, LA LISTE), and our own filmed stays.
• Interactive Google Maps view, plain-English trip finder, and 2- or 3-way head-to-head hotel comparison.
• Brand & hotel-group Guest Insights, full video reviews, shortlist saving, and adaptive layouts for phones, foldables, and tablets.
```

---

## 7. Quick Manual Checklist in Google Play Console

1. **Create app** using Section 1 (`com.stayodds.app` is bound automatically when you upload the `.aab`).
2. Complete all **App content** questionnaires (Section 4 & Section 5: Privacy Policy, App Access, Ads, IARC Content Rating, Target Audience, News/Health/Gov/Financial, Advertising ID, Data Safety).
3. Complete **Store settings** (Section 3) and **Main store listing** (Section 2) — upload `icon-512x512.png`, `feature-graphic-1024x500.png`, the 6 phone screenshots, the 6 7-inch tablet screenshots, and the 6 10-inch tablet screenshots.
4. Go to **Testing → Closed testing → Closed testing - Alpha** (or create a closed track):
   - **Countries/regions:** Select all countries/regions where you want testers to join.
   - **Testers:** Create an email list (or Google Group) with **12+ Gmail testers** and save.
   - **Releases → Create new release:** Accept Google Play App Signing (default), upload `application-461b5301-52f3-4113-841a-35f127f3a351.aab`, paste the Release Notes above, click **Next → Save**.
5. Go to **Publishing overview** and click **Send changes for review**.
6. Once the closed test is approved, share the **Join on Android** / **Join on the web** opt-in link with your 12+ testers and keep at least 12 testers opted in continuously for **14 days**, then click **Apply for production** in Play Console.
7. *(Optional, for future releases)* You can also paste the localized titles/descriptions for Spanish, Portuguese, French, German, Italian, Arabic, Japanese, Indonesian, Persian, Chinese, and Korean from `store/google-play/<lang>/` anytime in **Main store listing → Manage translations**.

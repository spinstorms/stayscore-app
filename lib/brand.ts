export const BRAND = {
  name: 'StayOdds',
  appStoreTitle: 'StayOdds: Hotel Score Compare',
  subtitle: 'Critics vs Real Guest Reviews',
  bundleId: 'com.stayodds.app',
  foundingContributor: 'The Uncharted Itinerary',
  foundingContributorUrl: 'https://uncharteditinerary.com/',
  youtubeChannelUrl: 'https://www.youtube.com/@TheUnchartedItinerary',
  liveApiBaseUrl: 'https://uncharteditinerary.com',
  stayOddsUrl: 'https://stayodds.com/',
  aboutUrl: 'https://uncharteditinerary.com/about/',
  faqUrl: 'https://uncharteditinerary.com/faq/',
  contactUrl: 'https://uncharteditinerary.com/contact/',
  web3FormsKey: 'dd98b520-df29-4647-9613-87671569c0c1',
  supabaseUrl: 'https://yfupehkygkkccybefuam.supabase.co',
  supabasePublishableKey: 'sb_publishable_uOxstpHWaiYEhRUnmKY4hg_o_30iq0U',
  // N169: the Firebase project's Android app (Firebase console › Project settings › Your apps). Public values, like
  // the Supabase key above. Empty = Android flight updates over Google's push service stay off.
  firebaseAndroid: { appId: '', apiKey: '', projectId: '', senderId: '' },
  liveGoogleEdgeUrl: 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/live-google-rating',
} as const;

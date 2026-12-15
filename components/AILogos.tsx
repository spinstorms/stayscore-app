import { Image } from 'expo-image';
import React from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { AI_LOGO_IMAGES as L } from '../lib/aiLogoImages';
import { useThemeColors } from '../lib/theme';

/**
 * The AI assistants StayOdds works with, for Connect your AI (Oliver 15 Dec 2026, from Tripsy's "AI Agent
 * Integrations"). Each company's own mark, unaltered and all the same size, shown as "works with", never as a partner.
 * Meta AI is left out: its app can't add outside connectors (checked 15 Dec 2026).
 */
export const STAYODDS_MCP_URL = 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/stayodds-mcp';

export type AIApp = {
  key: 'claude' | 'chatgpt' | 'gemini' | 'grok';
  name: string;
  logo: { uri: string };
  logoDark?: { uri: string };
  /** where to add a connector */
  openUrl: string;
  /** true when openUrl already carries StayOdds' name and address (Claude's install link), so one tap is all it takes */
  prefilled?: boolean;
  /** only adds connectors on a computer (Gemini, ChatGPT's Developer mode): the app sends the person a ready-made
   *  message with the link, the address and the clicks instead of opening a page they can't use on the phone */
  computer?: boolean;
  /** the clicks, as plain lines for that message (the address goes in where {url} is) */
  shareSteps?: string[];
  /** steps on Android, where Chrome adds the connector right on the phone */
  androidSteps?: string[];
  /** who can add one, in a few words */
  who: string;
  steps: string[];
};

export const AI_APPS: AIApp[] = [
  {
    key: 'claude',
    name: 'Claude',
    logo: { uri: L.claude },
    // Claude's own install link opens "Add custom connector" with the name and address filled in (claude.com docs,
    // "Custom connector install link", checked 15 Dec 2026): the person only checks it and taps Add
    openUrl: `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=StayOdds&connectorUrl=${encodeURIComponent(STAYODDS_MCP_URL)}`,
    prefilled: true,
    who: 'One tap · every plan, including Free',
    steps: [
      'Tap Connect. Claude opens with StayOdds already filled in.',
      'Sign in if Claude asks, check the name and address, then tap Add.',
      'Start a chat and ask about any hotel. It then works in the Claude app on your phone too.',
    ],
  },
  {
    key: 'chatgpt',
    name: 'ChatGPT',
    logo: { uri: L.chatgpt },
    logoDark: { uri: L.chatgpt_dark },
    openUrl: 'https://chatgpt.com/plugins',
    computer: true,
    who: Platform.OS === 'ios' ? 'Plus, Pro, Business and Enterprise · set up on a computer' : 'Plus, Pro, Business and Enterprise · set up in Chrome',
    steps: [
      'Tap Send to my computer and send it to yourself (AirDrop, Mail or Messages). It has the link and the address.',
      'On the computer, open the link. On Plus or Pro, first turn on Developer mode in Settings, Security.',
      'In Plugins, click +, then Add custom MCP server. Name it StayOdds, paste the address, choose No authentication, then Create.',
      'Ask ChatGPT about any hotel. It then works in the ChatGPT app on your phone too.',
    ],
    androidSteps: [
      'Tap Connect: the address is copied and ChatGPT opens in Chrome.',
      'On Plus or Pro, first turn on Developer mode in Settings, Security.',
      'In Plugins, tap +, then Add custom MCP server. Name it StayOdds, paste the address, choose No authentication, then Create.',
    ],
    shareSteps: [
      'On Plus or Pro, first turn on Developer mode: Settings, Security.',
      'In Plugins, click +, then Add custom MCP server.',
      'Name: StayOdds. Address: {url}',
      'Choose No authentication, then Create.',
    ],
  },
  {
    key: 'gemini',
    name: 'Gemini',
    logo: { uri: L.gemini },
    // Gemini's own Connectors page (Customize, Connectors). It has no link that fills in the address, and custom apps
    // can only be added on the web, then work in the phone app too (checked 15 Dec 2026)
    openUrl: 'https://gemini.google.com/customize/connectors',
    computer: true,
    who: Platform.OS === 'ios' ? 'Personal Google accounts · set up on a computer' : 'Personal Google accounts · set up in Chrome',
    steps: [
      'Tap Send to my computer and send it to yourself (AirDrop, Mail or Messages). It has the link and the address.',
      'On the computer, open the link. It goes straight to Gemini’s Connectors page.',
      'Click + Custom, paste the StayOdds address and click Next.',
      'Tick the box, click Connect, then Accept and continue. StayOdds needs no sign-in.',
      'In any chat, type @StayOdds and ask. It then works in the Gemini app on your phone too.',
    ],
    androidSteps: [
      'Tap Connect: the address is copied and Gemini’s Connectors page opens in Chrome.',
      'Tap + Custom, paste the address and tap Next.',
      'Tick the box, tap Connect, then Accept and continue. StayOdds needs no sign-in.',
      'In any chat, type @StayOdds and ask. It then works in the Gemini app too.',
    ],
    shareSteps: [
      'Click + Custom and paste: {url}',
      'Click Next, tick the box, click Connect, then Accept and continue.',
      'In any chat, type @StayOdds and ask about a hotel.',
    ],
  },
  {
    key: 'grok',
    name: 'Grok',
    logo: { uri: L.grok },
    logoDark: { uri: L.grok_dark },
    openUrl: 'https://grok.com/connectors',
    who: 'Grok on the web',
    steps: [
      'Tap Connect: the address is copied and Grok opens.',
      'In Connectors, tap New connector, then Custom.',
      'Name it StayOdds, paste the address and save. No sign-in is needed.',
      'Ask Grok about any hotel and it checks StayOdds.',
    ],
  },
];

export function AILogo({ app, size = 28 }: { app: AIApp; size?: number }) {
  const { isDark } = useThemeColors();
  return <Image source={isDark && app.logoDark ? app.logoDark : app.logo} style={{ width: size, height: size }} contentFit="contain" accessibilityLabel={app.name} />;
}

/** The four marks in a row (the Settings card). */
export function AILogoRow({ size = 28, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', gap: Math.round(size * 0.6), alignItems: 'center' }, style]}>
      {AI_APPS.map((a) => (
        <AILogo key={a.key} app={a} size={size} />
      ))}
    </View>
  );
}

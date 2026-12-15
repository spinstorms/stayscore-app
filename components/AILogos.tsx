import { Image } from 'expo-image';
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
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
    who: 'Plus, Pro, Business and Enterprise, on the web',
    steps: [
      'Tap Connect: the address is copied and ChatGPT opens (on a computer is easiest).',
      'On Plus or Pro, first turn on Developer mode in Settings, Security.',
      'In Plugins, tap +, then Add custom MCP server.',
      'Name it StayOdds, paste the address, choose No authentication and tap Create.',
    ],
  },
  {
    key: 'gemini',
    name: 'Gemini',
    logo: { uri: L.gemini },
    openUrl: 'https://gemini.google.com/',
    who: 'Personal Google accounts in the US, on a computer',
    steps: [
      'Tap Connect to copy the address. On a computer, open gemini.google.com.',
      'Go to Settings, Connected apps, Custom apps, then Add a custom app.',
      'Paste the address and tap Next.',
      'In any chat, type @StayOdds and ask your question. It then works in the Gemini app too.',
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

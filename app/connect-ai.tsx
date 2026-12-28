import { LaptopPlace, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import * as Clipboard from 'expo-clipboard';
import { Stack } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { usePageInsets } from '../lib/layout';
import { AI_APPS, AILogo, STAYODDS_MCP_URL, type AIApp } from '../components/AILogos';
import { ORANGE, SettingsGroup, SettingsItem, useSettingsPalette } from '../components/SettingsList';
import { openExternalUrl } from '../lib/api';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';

/**
 * Connect your AI (Oliver 15 Dec 2026, from Tripsy's AI Agent Integrations): put StayOdds inside ChatGPT, Claude,
 * Gemini or Grok, with each one's own steps and a one-tap copy of the address, so nobody has to type a long code.
 * The connector (supabase/functions/stayodds-mcp in the website repo) only reads stayodds.com's public scores: no
 * sign-in, and it never sees your trips.
 */
const IOS = Platform.OS === 'ios';

const ASK = [
  'Find me a quiet beach hotel in the Maldives under £800 a night with a StayOdds score over 90.',
  'Compare Aman Tokyo, The Peninsula Tokyo and Park Hyatt Tokyo.',
  'Which Lapland glass igloo hotels have the best scores?',
  'What do guests say about Capella Bangkok?',
];

export default function ConnectAIScreen() {
  const c = useSettingsPalette();
  const { isDark } = useThemeColors();
  const insets = usePageInsets();
  const [open, setOpen] = useState<AIApp['key'] | null>('claude');
  const [copied, setCopied] = useState<string | null>(null);
  const accent = ORANGE;

  const copy = async (text: string, what: string) => {
    lightImpact();
    await Clipboard.setStringAsync(text);
    setCopied(what);
    setTimeout(() => setCopied((x) => (x === what ? null : x)), 2200);
  };

  // Gemini and ChatGPT only add connectors on a computer: one tap sends the person everything they need there (Oliver
  // 15 Dec: "Gemini links just to the normal page ... I'd have no idea what to do with Gemini")
  const sendToComputer = (a: AIApp) => {
    lightImpact();
    const lines = (a.shareSteps ?? []).map((l, i) => `${i + 2}. ${t(l).replace('{url}', STAYODDS_MCP_URL)}`);
    const message = [
      t('Add StayOdds to {0} (about a minute):', { 0: a.name }),
      `1. ${t('Open')} ${a.openUrl}`,
      ...lines,
      '',
      `${t('Step by step, with a copy button:')} https://stayodds.com/connect/#${a.key}`,
    ].join('\n');
    void Share.share({ message, title: t('Add StayOdds to {0}', { 0: a.name }) });
  };

  // one tap: Claude opens already filled in; Gemini and ChatGPT open their steps (set up on a computer); Grok gets
  const lap = useLaptop();
  // the address copied first, then opens where it's pasted
  const connect = async (a: AIApp) => {
    lightImpact();
    // iPhone: the Gemini and ChatGPT apps can't add a connector and their links open the apps, so one tap opens the
    // steps and the share sheet (to a computer). Android: Chrome adds it right on the phone (Oliver did, 15 Dec), so it
    // copies the address and opens the page like Grok
    if (a.computer && IOS) {
      setOpen(a.key);
      sendToComputer(a);
      return;
    }
    if (!a.prefilled) {
      await Clipboard.setStringAsync(STAYODDS_MCP_URL);
      setCopied(a.key);
      setTimeout(() => setCopied((x) => (x === a.key ? null : x)), 4000);
      await new Promise((r) => setTimeout(r, 600));
    }
    void openExternalUrl(a.openUrl);
  };

  const Button = ({ label, icon, filled, onPress }: { label: string; icon?: string; filled?: boolean; onPress: () => void }) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      android_ripple={{ color: c.pressed }}
      style={({ pressed }) => [st.btn, filled ? { backgroundColor: accent } : { backgroundColor: isDark ? '#3A2418' : '#FFF1E8' }, pressed && IOS && { opacity: 0.7 }]}
    >
      <Text style={[st.btnText, { color: filled ? '#FFFFFF' : accent }]} numberOfLines={1}>
        {icon ? `${icon} ` : ''}
        {label}
      </Text>
    </Pressable>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: t('Connect your AI'),
          headerShown: true,
          headerLargeTitle: false,
          // (a pushed page's native large title didn't draw: the page draws its own, Apple size)
          headerTitle: IOS ? '' : undefined,
          headerTransparent: false,
          headerBackTitle: t('Settings'),
          headerTintColor: IOS ? ORANGE : c.label,
          headerStyle: { backgroundColor: c.bg },
          headerLargeStyle: { backgroundColor: c.bg },
          headerTitleStyle: { color: c.label },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
        }}
      />
      <ScrollView
        style={[{ flex: 1, backgroundColor: c.bg }, lap.body]}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: 16, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingTop: 4, paddingBottom: insets.bottom + 40, gap: IOS ? 30 : 24, maxWidth: 720, width: '100%', alignSelf: 'center' }}
      >
        {IOS ? <Text style={{ fontSize: 34, fontWeight: '700', letterSpacing: 0.4, color: c.label, marginHorizontal: 4, marginBottom: -14 }}>{t('Connect your AI')}</Text> : null}
        <Text style={[st.intro, { color: c.secondary }]}>
          {t('Plan with your favourite AI assistant and it checks StayOdds for you: the scores, guest and critic ratings, prices and what guests say about every hotel.')}
        </Text>

        <SettingsGroup title={t('AI assistants')} footer={IOS ? t('Claude opens with StayOdds filled in. Gemini and ChatGPT are set up once on a computer: StayOdds sends you the link and the address. StayOdds also has free AI built in: Ask StayOdds on Home.') : t('Claude opens with StayOdds filled in. For the others the address is copied and the page opens in your browser: paste it there. StayOdds also has free AI built in: Ask StayOdds on Home.')}>
          {AI_APPS.flatMap((a) => {
            const on = open === a.key;
            const rows = [
              <SettingsItem
                key={a.key}
                leading={<AILogo app={a} size={28} />}
                title={a.name}
                sub={a.who}
                onPress={() => {
                  lightImpact();
                  setOpen(on ? null : a.key);
                }}
                chevron={on ? 'collapse' : 'expand'}
                right={
                  <Pressable
                    onPress={() => void connect(a)}
                    accessibilityRole="button"
                    accessibilityLabel={t('Connect {0}', { 0: a.name })}
                    hitSlop={6}
                    style={({ pressed }) => [st.pill, { backgroundColor: accent }, pressed && { opacity: 0.75 }]}
                  >
                    <Text style={st.pillText}>{copied === a.key ? t('Copied') : a.computer && IOS ? t('Set up') : t('Connect')}</Text>
                  </Pressable>
                }
              />,
            ];
            if (on) {
              rows.push(
                <View key={`${a.key}:steps`} style={[st.steps, { backgroundColor: c.cell }, !IOS && { borderRadius: 5 }]}>
                  {a.computer && IOS ? (
                    <View style={[st.callout, { backgroundColor: isDark ? '#3A2418' : '#FFF1E8' }]}>
                      <Text style={[st.calloutText, { color: c.label }]}>
                        {t('{0} only adds apps on a computer. Send yourself the link, add StayOdds there once, and it works in the {1} app on your phone too.', { 0: a.name, 1: a.name })}
                      </Text>
                    </View>
                  ) : null}
                  {(IOS || !a.androidSteps ? a.steps : a.androidSteps).map((s, i) => (
                    <View key={i} style={st.step}>
                      <View style={[st.num, { backgroundColor: isDark ? '#3A2418' : '#FFF1E8' }]}>
                        <Text style={[st.numText, { color: accent }]}>{i + 1}</Text>
                      </View>
                      <Text style={[st.stepText, { color: c.label }]}>{t(s)}</Text>
                    </View>
                  ))}
                  <View style={st.btns}>
                    {a.computer && IOS ? (
                      <>
                        <Button filled label={t('Send to my computer')} onPress={() => sendToComputer(a)} />
                        <Button label={copied === `${a.key}:c` ? t('Copied') : t('Copy address')} onPress={() => void copy(STAYODDS_MCP_URL, `${a.key}:c`)} />
                      </>
                    ) : (
                    <Button filled label={a.prefilled ? t('Add to {0}', { 0: a.name }) : copied === a.key ? t('Address copied, opening…') : t('Connect {0}', { 0: a.name })} onPress={() => void connect(a)} />
                    )}
                    {a.prefilled || (a.computer && IOS) ? null : <Button label={copied === `${a.key}:c` ? t('Copied') : t('Copy address')} onPress={() => void copy(STAYODDS_MCP_URL, `${a.key}:c`)} />}
                  </View>
                  {a.computer && IOS ? (
                    <Pressable onPress={() => { lightImpact(); void openExternalUrl(a.openUrl); }} accessibilityRole="link" hitSlop={8}>
                      <Text style={{ color: accent, fontSize: 15, fontWeight: '600' }}>{t('On a computer or iPad now? Open {0}', { 0: a.name })}</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            }
            return rows;
          })}
        </SettingsGroup>

        <SettingsGroup title={t('Your StayOdds address')} footer={t('Paste this wherever your assistant asks for a connector or MCP server address.')}>
          <SettingsItem ion="link-outline" md="link" title={STAYODDS_MCP_URL} onPress={() => void copy(STAYODDS_MCP_URL, 'url')} right={<Text style={{ color: accent, fontSize: 15, fontWeight: '600' }}>{copied === 'url' ? t('Copied') : t('Copy')}</Text>} />
        </SettingsGroup>

        <SettingsGroup title={t('What you can do')}>
          <SettingsItem ion="search-outline" md="search" title={t('Find hotels')} sub={t('By place, country, brand, budget or score')} />
          <SettingsItem ion="ribbon-outline" md="workspace-premium" title={t('Check a hotel')} sub={t('Its StayOdds score, guest and critic ratings, best points and watch-outs')} />
          <SettingsItem ion="git-compare-outline" md="compare-arrows" title={t('Compare hotels')} sub={t('Side by side, with the reasons')} />
          <SettingsItem ion="albums-outline" md="collections-bookmark" title={t('Browse our lists')} sub={t('Like Christmas in Lapland or the best Maldives resorts')} />
        </SettingsGroup>

        <SettingsGroup title={t('Try asking')} footer={t('Tap one to copy it.')}>
          {ASK.map((q, i) => (
            <SettingsItem key={i} ion="chatbubble-outline" md="chat-bubble-outline" title={t(q)} onPress={() => void copy(t(q), `q${i}`)} right={copied === `q${i}` ? <Text style={{ color: accent, fontSize: 15, fontWeight: '600' }}>{t('Copied')}</Text> : undefined} />
          ))}
        </SettingsGroup>

        <Text style={[st.note, { color: c.secondary }]}>
          {t('Read only and private: the assistant can read StayOdds scores, but it never sees your trips and can’t change anything. What each assistant can do depends on its plan. ChatGPT, Claude, Gemini and Grok are trademarks of their owners.')}
        </Text>
      </ScrollView>
      <LaptopTop lap={lap}><LaptopPlace k="hong-kong" /></LaptopTop>
    </>
  );
}

const st = StyleSheet.create({
  pill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, marginLeft: 8 },
  pillText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  intro: { fontSize: 17, lineHeight: 23, marginHorizontal: 4 },
  steps: { paddingLeft: 56, paddingRight: 16, paddingTop: 4, paddingBottom: 16, gap: 12 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  num: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  numText: { fontSize: 15, fontWeight: '700' },
  stepText: { flex: 1, fontSize: 16, lineHeight: 21, paddingTop: 3 },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  btn: { borderRadius: 999, paddingHorizontal: 18, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 16, fontWeight: '600' },
  callout: { borderRadius: 12, padding: 12 },
  calloutText: { fontSize: 15, lineHeight: 20 },
  note: { fontSize: 13, lineHeight: 18, marginHorizontal: 20 },
});

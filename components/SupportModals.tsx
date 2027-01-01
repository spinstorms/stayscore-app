import { Ionicons } from '../lib/SystemIcon';
import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { swipeKeyboardAway } from '../lib/swipeKeyboard';
import { Text, TextInput } from '../lib/TText';
import { BRAND } from '../lib/brand';
import { useFootInPopUp } from '../lib/navButtons';
import { Colors, useThemeColors } from '../lib/theme';
import { t } from '../lib/i18n';
import { useSafeAreaInsets } from '../lib/safeArea';

/** Keeps the form clear of the iPhone Duo's rail (a side safe-area inset when closed), the notch and the home bar,
 *  so the close button is never underneath them. */
function useBackdropInsets() {
  const i = useSafeAreaInsets();
  return { paddingLeft: 18 + i.left, paddingRight: 18 + i.right, paddingTop: 18 + i.top, paddingBottom: 18 + i.bottom };
}

/** Open "Suggest a hotel" or "Send feedback" from anywhere (tour, Home, Guide, Explore). */
type SupportKind = 'hotel' | 'feedback';
const supportListeners = new Set<(k: SupportKind, name?: string) => void>();
/** Dark Mode colours for these forms (they were always white, even in Dark Mode). */
function useFormDark() {
  const { isDark, colors: c } = useThemeColors();
  if (!isDark) return null;
  return {
    card: { backgroundColor: c.bgWhite },
    ink: { color: c.inkPrimary },
    input: { backgroundColor: c.charcoalCard, borderColor: c.border, color: c.inkPrimary },
    choice: { backgroundColor: c.charcoalCard, borderColor: c.border },
  };
}

/** with the name someone searched for, when it found nothing */
export function openSuggestHotel(name?: string) {
  supportListeners.forEach((l) => l('hotel', typeof name === 'string' ? name : undefined));
}
export function openFeedback() {
  supportListeners.forEach((l) => l('feedback'));
}
/** Mounted once at the app root so every screen can open the two forms. */
export function SupportHost() {
  const [open, setOpen] = useState<SupportKind | null>(null);
  const [name, setName] = useState('');
  React.useEffect(() => {
    const l = (k: SupportKind, n?: string) => { setName(n ?? ''); setOpen(k); };
    supportListeners.add(l);
    return () => {
      supportListeners.delete(l);
    };
  }, []);
  return (
    <>
      <RequestResortModal key={name} name={name} visible={open === 'hotel'} onClose={() => setOpen(null)} />
      <QuickFeedbackModal visible={open === 'feedback'} onClose={() => setOpen(null)} />
    </>
  );
}

interface RequestResortModalProps {
  visible: boolean;
  /** already filled in */
  name?: string;
  onClose: () => void;
}

export function RequestResortModal({ visible, name: given = '', onClose }: RequestResortModalProps) {
  useFootInPopUp(visible);
  const pad = useBackdropInsets();
  const dk = useFormDark();
  const [resortName, setResortName] = useState(given);
  const [destination, setDestination] = useState('');
  const [compareNote, setCompareNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const resetAndClose = () => {
    setError('');
    setDone(false);
    setResortName('');
    setDestination('');
    setCompareNote('');
    onClose();
  };

  const handleSubmit = async () => {
    const name = resortName.trim();
    const dest = destination.trim();
    if (!name || !dest) {
      setError('Please fill in the hotel and the place.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          access_key: BRAND.web3FormsKey,
          subject: 'StayOdds App - Hotel suggestion',
          botcheck: false,
          resort_name: name,
          destination: dest,
          loved_about_it: compareNote.trim() || '(none)',
          platform: Platform.OS,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Could not submit right now.');
      }
      setDone(true);
    } catch (err: any) {
      setError(err?.message || 'Network error — please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={resetAndClose}>
      <KeyboardAvoidingView
        {...swipeKeyboardAway}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.backdrop, pad]}
      >
        <View style={[styles.card, dk?.card]}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t('Suggest a hotel')}</Text>
              <Text style={styles.sub}>{t('Loved one that is missing? We add the good ones, at any price.')}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={resetAndClose} hitSlop={10}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          {done ? (
            <View style={styles.successWrap}>
              <View style={styles.checkCircle}>
                <Ionicons name="checkmark" size={26} color="#0F766E" />
              </View>
              <Text style={styles.successTitle}>Request received!</Text>
              <Text style={styles.successSub}>
                Thank you. We will look at it, and add it if guests love it.
              </Text>
              <Pressable accessibilityRole="button" style={styles.primaryBtn} onPress={resetAndClose}>
                <Text style={styles.primaryBtnText}>Done</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.body}>
              <Text style={[styles.label, dk?.ink]}>Hotel name</Text>
              <TextInput
                style={[styles.input, dk?.input]}
                value={resortName}
                onChangeText={setResortName}
                placeholder="e.g. Mosaic House"
                placeholderTextColor={Colors.inkMuted}
              />

              <Text style={[styles.label, dk?.ink]}>Town or country</Text>
              <TextInput
                style={[styles.input, dk?.input]}
                value={destination}
                onChangeText={setDestination}
                placeholder="e.g. Prague"
                placeholderTextColor={Colors.inkMuted}
              />

              <Text style={[styles.label, dk?.ink]}>What did you love about it? (Optional)</Text>
              <TextInput
                style={[styles.input, dk?.input, styles.textArea]}
                value={compareNote}
                onChangeText={setCompareNote}
                placeholder="The breakfast, the view, the people..."
                placeholderTextColor={Colors.inkMuted}
                multiline
              />

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <Pressable accessibilityRole="button"
                style={[styles.primaryBtn, submitting && { opacity: 0.65 }]}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Send</Text>
                )}
              </Pressable>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

interface QuickFeedbackModalProps {
  visible: boolean;
  onClose: () => void;
}

export function QuickFeedbackModal({ visible, onClose }: QuickFeedbackModalProps) {
  useFootInPopUp(visible);
  const pad = useBackdropInsets();
  const dk = useFormDark();
  const [useful, setUseful] = useState<'Feature idea' | "Something's wrong" | 'Other' | null>(null);
  const [comment, setComment] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const resetAndClose = () => {
    setUseful(null);
    setComment('');
    setEmail('');
    setError('');
    setDone(false);
    onClose();
  };

  const handleSubmit = async () => {
    if (!useful) {
      setError('Please pick what kind of feedback this is.');
      return;
    }
    if (!comment.trim()) {
      setError('Please tell us a little more.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          access_key: BRAND.web3FormsKey,
          subject: `StayOdds App Feedback: ${useful}`,
          botcheck: false,
          kind: useful,
          comment: comment.trim(),
          reply_to: email.trim() || undefined,
          email: email.trim() || '(not given)',
          platform: Platform.OS,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Could not send feedback right now.');
      }
      setDone(true);
    } catch (err: any) {
      setError(err?.message || 'Network error — please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={resetAndClose}>
      <KeyboardAvoidingView
        {...swipeKeyboardAway}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.backdrop, pad]}
      >
        <View style={[styles.card, dk?.card]}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t('Send feedback')}</Text>
              <Text style={styles.sub}>{t('Ideas for new features, something not working, anything. It comes straight to us.')}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={resetAndClose} hitSlop={10}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          {done ? (
            <View style={styles.successWrap}>
              <View style={styles.checkCircle}>
                <Ionicons name="checkmark" size={26} color="#0F766E" />
              </View>
              <Text style={styles.successTitle}>Thanks for helping improve StayOdds!</Text>
              <Pressable accessibilityRole="button" style={styles.primaryBtn} onPress={resetAndClose}>
                <Text style={styles.primaryBtnText}>{t("Close")}</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.body}>
              <Text style={[styles.label, dk?.ink]}>{t('What is it about?')}</Text>
              <View style={styles.choiceRow}>
                {(['Feature idea', "Something's wrong", 'Other'] as const).map((opt) => (
                  <Pressable accessibilityRole="button"
                    key={opt}
                    onPress={() => setUseful(opt)}
                    style={[styles.choiceBtn, dk?.choice, useful === opt && styles.choiceBtnActive]}
                  >
                    <Ionicons
                      name={opt === 'Feature idea' ? 'bulb-outline' : opt === 'Other' ? 'chatbubble-outline' : 'bug-outline'}
                      size={20}
                      color={useful === opt || dk ? '#FFFFFF' : Colors.inkPrimary}
                    />
                    <Text style={[styles.choiceText, dk?.ink, useful === opt && styles.choiceTextActive]}>
                      {t(opt)}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.label, dk?.ink]}>{t('Tell us more')}</Text>
              <TextInput
                style={[styles.input, dk?.input, styles.textArea]}
                value={comment}
                onChangeText={setComment}
                placeholder={t('e.g. "Show home time next to flight arrivals"')}
                placeholderTextColor={Colors.inkMuted}
                multiline
              />
              <Text style={[styles.label, dk?.ink]}>{t('Your email (optional, if you would like a reply)')}</Text>
              <TextInput
                style={[styles.input, dk?.input]}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={Colors.inkMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <Pressable accessibilityRole="button"
                style={[styles.primaryBtn, submitting && { opacity: 0.65 }]}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>{t("Send Feedback")}</Text>
                )}
              </Pressable>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 35, 0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
  },
  head: {
    backgroundColor: Colors.navy,
    paddingHorizontal: 18,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  title: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  sub: { fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  body: { padding: 18, gap: 10 },
  label: { fontSize: 12.5, fontWeight: '700', color: Colors.inkPrimary, marginTop: 2 },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.inkPrimary,
    backgroundColor: '#FFFFFF',
  },
  textArea: { minHeight: 74, textAlignVertical: 'top' },
  choiceRow: { flexDirection: 'row', gap: 8 },
  // the icon over its words: beside them, two words pushed it out of the box on a phone (31 Dec 2026)
  choiceBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 5,
    paddingVertical: 11,
    paddingHorizontal: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#F8FAFC',
  },
  choiceBtnActive: {
    backgroundColor: '#E8501A',
    borderColor: Colors.accent,
  },
  choiceText: { fontSize: 13, fontWeight: '700', color: Colors.inkPrimary, textAlign: 'center' },
  choiceTextActive: { color: '#FFFFFF' },
  errorText: { fontSize: 12.5, color: '#B91C1C', fontWeight: '600' },
  primaryBtn: {
    marginTop: 6,
    backgroundColor: '#E8501A',
    borderRadius: 11,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  successWrap: { padding: 24, alignItems: 'center', gap: 10 },
  checkCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(15, 118, 110, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: { fontSize: 16, fontWeight: '800', color: Colors.inkPrimary, textAlign: 'center' },
  successSub: { fontSize: 13, color: Colors.inkSecondary, textAlign: 'center' },
});

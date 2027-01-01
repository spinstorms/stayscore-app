import * as Clipboard from 'expo-clipboard';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { collectTripMail, deleteTripMailAddress, dropWaitingMail, makeTripMailAddress, tripMailAddress, tripMailOn, waitingMail, type WaitingMail } from '../lib/tripMail';
import { BigAnswer, QuietLink, StepButton, useStepColors } from './Steps';

const OFFLINE = 'Could not reach StayOdds. Check your connection and try again.';

/** Forward a booking to your own StayOdds address, one step at a time: the address, and the emails that have arrived */
export function useTripMail(on: boolean) {
  const [address, setAddress] = useState<string | null>(null);
  const [mails, setMails] = useState<WaitingMail[]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const check = useCallback(async (say: boolean) => {
    setBusy(true);
    try {
      const list = await collectTripMail();
      setMails(list);
      setNote(say && !list.length ? t('Nothing new yet. A forwarded email usually takes a minute.') : null);
      return list;
    } catch {
      if (say) setNote(t(OFFLINE));
      return [];
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!on || !tripMailOn()) return;
    void tripMailAddress().then((a) => {
      setNote(null);
      setCopied(false);
      setAddress(a);
      if (a) void waitingMail().then(setMails).then(() => check(false));
      else setMails([]);
    });
  }, [on, check]);

  const make = async () => {
    setBusy(true);
    setNote(null);
    try {
      setAddress(await makeTripMailAddress());
    } catch {
      setNote(t(OFFLINE));
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    if (!address) return;
    await Clipboard.setStringAsync(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const stop = () =>
    Alert.alert(t('Stop using this address?'), t('Emails sent to it will no longer reach you. You can get a new address at any time.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Stop using it'),
        style: 'destructive',
        onPress: () =>
          void deleteTripMailAddress()
            .then(() => { setAddress(null); setMails([]); setNote(null); })
            .catch(() => setNote(t(OFFLINE))),
      },
    ]);
  const remove = async (k: string) => {
    const list = await dropWaitingMail(k);
    setMails(list);
    return list;
  };
  return { address, mails, busy, copied, note, check, make, copy, stop, remove };
}
export type TripMail = ReturnType<typeof useTripMail>;

/** under "Forward it to us": what it does, then the address itself */
export function ForwardBody({ mail }: { mail: TripMail }) {
  const c = useStepColors();
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: c.sub, fontSize: 16, lineHeight: 22, fontWeight: '600' }} maxFontSizeMultiplier={1.3}>
        {mail.address ? t('Send the booking email to this address. It opens here by itself.') : t('You get your own address. Send a booking email to it and it opens here by itself.')}
      </Text>
      {mail.address ? (
        <View style={{ borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: c.tile, paddingHorizontal: 16, paddingVertical: 16 }}>
          <Text selectable style={{ color: c.ink, fontSize: 20, lineHeight: 26, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.2}>{mail.address}</Text>
        </View>
      ) : null}
      {mail.note ? <Text style={{ color: c.ink, fontSize: 16, lineHeight: 21, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{mail.note}</Text> : null}
    </View>
  );
}
/** outside the scrolling part. `onMails`: "Check for mail" found some */
export function ForwardButtons({ mail, onMails }: { mail: TripMail; onMails: () => void }) {
  if (!mail.address) return <StepButton label={t('Get my address')} busy={mail.busy} onPress={() => void mail.make()} />;
  return (
    <>
      <StepButton label={mail.copied ? t('Copied') : t('Copy address')} onPress={() => void mail.copy()} />
      <QuietLink label={t('Check for mail')} onPress={() => { if (!mail.busy) void mail.check(true).then((list) => { if (list.length) onMails(); }); }} />
      <QuietLink bad label={t('Stop using this address')} onPress={mail.stop} />
    </>
  );
}

/** the emails that have arrived, newest first; `removing`: a tap takes it away instead of opening it */
export function MailAnswers({ mails, removing, onPick }: { mails: WaitingMail[]; removing: boolean; onPick: (m: WaitingMail) => void }) {
  return (
    <>
      {[...mails].reverse().map((m) => (
        <BigAnswer key={m.k} label={m.subject || t('Forwarded email')} icon={removing ? 'trash-outline' : 'mail-unread-outline'} bad={removing} onPress={() => onPick(m)} />
      ))}
    </>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Pressable, TextInput, View } from 'react-native';
import { airportCountry } from '../../lib/airports';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { niceExpiry, passportState, readTyped, typedDate } from '../../lib/passportDates';
import { loadPassportExpiry, savePassportExpiry } from '../../lib/passportReminder';
import { countryName } from '../../lib/regionFlags';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { useFS, type FlightItem } from '../FlightsScreen';

/** When your passport runs out: a reminder in time to renew, and a warning on the trip it would spoil */
export function PassportExpiry({ list, home, now }: { list: FlightItem[]; home: string | null; now: number }) {
  const { s, p } = useFS();
  const [date, setDate] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  useEffect(() => { void loadPassportExpiry().then(setDate); }, []);
  const abroad = useMemo(
    () => list.filter((f) => !f.who && !f.demo && f.arr > now).map((f) => ({ country: airportCountry(f.leg.toCode) ?? '', day: new Date(f.arr).toISOString().slice(0, 10) })).filter((x) => x.country && x.country !== home),
    [list, home, now],
  );
  if (date === undefined) return null;
  const state = date ? passportState(date, new Date(now).toISOString().slice(0, 10), abroad) : null;
  const bad = state && state.kind !== 'fine';
  const line = !date
    ? t('We remind you in time to renew it.')
    : state!.kind === 'over'
      ? t('It has run out. Renew it before you fly.')
      : state!.kind === 'trip'
        ? state!.ends
          ? t('It runs out before your trip to {country}.', { country: t(countryName(state!.country)) })
          : t('It has under 6 months left on your trip to {country}. Check their entry rules.', { country: t(countryName(state!.country)) })
        : state!.kind === 'soon'
          ? t('Time to renew it soon.')
          : t('We remind you 9, 6 and 3 months before.');
  const typed = readTyped(text, now);
  const save = (d: string | null) => {
    lightImpact();
    Keyboard.dismiss();
    setDate(d);
    setOpen(false);
    void savePassportExpiry(d);
  };
  return (
    <View style={[s.addBar, { flexDirection: 'column', alignItems: 'stretch', gap: 0 }, bad ? { borderColor: '#D97706', borderStyle: 'solid' } : null]}>
      <Pressable onPress={() => { lightImpact(); setText(date ? niceExpiry(date) : ''); setOpen(!open); }} accessibilityRole="button" accessibilityLabel={`${date ? t('Passport runs out {date}', { date: niceExpiry(date) }) : t('When does your passport run out?')} ${line}`} accessibilityState={{ expanded: open }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.75 : 1 })}>
        <View style={[s.addPlus, { backgroundColor: bad ? '#B45309' : '#7A2436' }]}>
          <Ionicons name={bad ? 'alert' : 'book-outline'} size={18} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.addTitle, { color: p.INK }]}>{date ? t('Passport runs out {date}', { date: niceExpiry(date) }) : t('When does your passport run out?')}</Text>
          <Text style={s.small}>{line}</Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={p.SUB} />
      </Pressable>
      {open ? (
        <View style={{ marginTop: 14 }}>
          <Text style={s.famLabel}>{t('Expiry date, day first')}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={text}
              onChangeText={(v) => setText(typedDate(v))}
              placeholder="09/04/2031"
              placeholderTextColor={p.SUB}
              keyboardType="number-pad"
              autoFocus
              maxLength={10}
              accessibilityLabel={t('Expiry date, day first')}
              style={[s.famInput, { flex: 1, fontSize: 19, fontWeight: '800', color: p.INK, backgroundColor: p.TILE, borderColor: typed ? '#1B8A5A' : p.LINE }]}
            />
            <Pressable disabled={!typed} onPress={() => save(typed)} accessibilityRole="button" style={({ pressed }) => ({ minWidth: 92, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: typed ? '#E8501C' : p.TILE, opacity: pressed ? 0.8 : 1 })}>
              <Text style={{ color: typed ? '#FFFFFF' : p.SUB, fontSize: 16, fontWeight: '800' }}>{t('Save')}</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 9 }}>
            <Text style={[s.small, { flex: 1 }]}>{t('Only the date is kept, on this phone.')}</Text>
            {date ? <Text onPress={() => save(null)} accessibilityRole="button" style={{ color: p.CORAL, fontSize: 14.5, fontWeight: '800', padding: 6 }}>{t('Remove')}</Text> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

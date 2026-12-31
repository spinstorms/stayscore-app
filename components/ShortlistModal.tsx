import { Ionicons } from '../lib/SystemIcon';
import React, { Fragment, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Modal } from './FadeModal';
import { Text, TextInput } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { lightImpact } from '../lib/haptics';
import { getMonthShortName } from '../lib/insights';
import { shareTripShortlist } from '../lib/shareShortlist';
import { useStayOdds } from '../lib/store';
import { usePastTrips } from '../lib/usePastTrips';
import { Fonts, useThemeColors } from '../lib/theme';
import { Image } from 'expo-image';
import { TAP } from '../lib/palette';
import { baseHotelId } from '../lib/tripExport';
import { tripCover, useTripCovers } from '../lib/tripCover';
import { goesTo, hotelsNearPlace } from '../lib/tripPlace';
import { t } from '../lib/i18n';
import { closeUnlessTyping } from '../lib/tapAway';

interface ShortlistModalProps {
  visible: boolean;
  hotelId: string | null;
  hotelName?: string;
  onClose: () => void;
}

const SUGGESTED_TRIPS = [
  { name: 'Maldives 2027', month: 2 },
  { name: 'Japan & Vietnam', month: 4 },
  { name: 'Europe Summer', month: 7 },
  { name: 'Winter Sun', month: 1 },
];

/** every month on show, in columns that line up: a row that ran off the edge hid half the year. "Any month" stands beside the question */
function MonthGrid({ value, onPick }: { value: number; onPick: (m: number) => void }) {
  const { colors } = useThemeColors();
  const chip = (m: number) => {
    const on = value === m;
    return (
      <Pressable
        key={m}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        onPress={() => onPick(m)}
        style={[styles.monthChip, { backgroundColor: on ? '#E8501A' : colors.bgWhite, borderColor: on ? '#E8501A' : colors.border }]}
      >
        <Text style={[styles.monthChipText, { color: on ? '#FFFFFF' : colors.inkPrimary }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
          {m === 0 ? t('Any month') : getMonthShortName(m)}
        </Text>
      </Pressable>
    );
  };
  return (
    <View style={styles.monthGrid}>
      <View style={[styles.monthRow, { alignItems: 'center' }]}>
        <Text style={[styles.monthHelper, { color: colors.inkPrimary }]}>{t('When are you going?')}</Text>
        {chip(0)}
      </View>
      {[1, 5, 9].map((from) => (
        <View key={from} style={styles.monthRow}>{[0, 1, 2, 3].map((n) => chip(from + n))}</View>
      ))}
    </View>
  );
}

/**
 * Named Trip Shortlists sheet: organize favourites into named trip collections
 * with optional target travel months (for Best Season weather badges) and 1-tap share links.
 */
export function ShortlistModal({ visible, hotelId, hotelName, onClose }: ShortlistModalProps) {
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const { colors, isDark } = useThemeColors();
  const {
    hotels,
    tripCollections,
    isShortlisted,
    toggleShortlist,
    createTripCollection,
    setTripCollectionMonth,
    deleteTripCollection,
    toggleHotelInCollection,
  } = useStayOdds();

  const { ahead, past, meta } = usePastTrips(tripCollections, visible);
  const covers = useTripCovers();
  // each trip wears the same photo as on the Trips page, never the same one twice (Oliver: real photos, not plain icons)
  const photos = useMemo(() => {
    const out: Record<string, ReturnType<typeof tripCover>> = {};
    if (!visible) return out;
    const byId = new Map(hotels.map((h) => [h.id, h]));
    const used = new Set<string>();
    for (const c of [...ahead, ...past]) {
      const own = c.hotelIds.flatMap((id) => byId.get(baseHotelId(id)) ?? byId.get(id) ?? []);
      const goes = own.length ? null : goesTo(meta[c.id], c.name);
      const near = own.length ? own : hotelsNearPlace(hotels, goes);
      // its hotel is not in our list: a hotel of the country in the trip's name, as on the Trips page
      const named = near.length || goes ? undefined : hotels.find((h) => h.country && c.name.toLowerCase().includes(h.country.toLowerCase()));
      const pic = tripCover(covers[c.id], named ? [named] : near, used, goes);
      if (pic) used.add(pic.k);
      out[c.id] = pic;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, hotels, tripCollections, meta, covers]);
  const [newTripName, setNewTripName] = useState('');
  const [newTripMonth, setNewTripMonth] = useState<number>(0);
  const [editingMonthId, setEditingMonthId] = useState<string | null>(null);
  const [sharedToast, setSharedToast] = useState<string | null>(null);

  const saved = hotelId ? isShortlisted(hotelId) : false;

  const handleCreate = (nameOverride?: string, monthOverride?: number) => {
    const raw = (nameOverride ?? newTripName).trim();
    if (!raw) return;
    const m = monthOverride ?? newTripMonth;
    createTripCollection(raw, hotelId ?? undefined, m > 0 ? m : undefined);
    setNewTripName('');
    setNewTripMonth(0);
  };

  const handleShareTrip = async (colId: string, name: string, hotelIds: string[], targetMonth?: number) => {
    const idSet = new Set(hotelIds);
    const matched = hotels.filter((h) => idSet.has(h.id));
    if (!matched.length) return;
    await shareTripShortlist({ tripName: name, hotels: matched, targetMonth });
    setSharedToast(colId);
    setTimeout(() => setSharedToast(null), 2000);
  };

  return (
    <Modal
      visible={visible}
      transparent
      reachesClock
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.bgWhite,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
              /* the folded Duo's clock and camera stand down one side */
              paddingLeft: 18 + (insets.left > 40 ? insets.left : 0),
              paddingRight: 18 + (insets.right > 40 ? insets.right : 0),
            },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.kicker, { color: colors.accent }]}>TRIP SHORTLISTS</Text>
              <Text style={[styles.title, { color: colors.inkPrimary }]} numberOfLines={2}>
                {hotelName ? `Save ${hotelName}` : 'Manage Trip Collections'}
              </Text>
            </View>
            <Pressable accessibilityRole="button"
              onPress={onClose}
              hitSlop={10}
              style={[styles.closeBtn, { backgroundColor: colors.bgCanvas }]}
              accessibilityLabel={t('Close')}
            >
              <Ionicons name="close" size={20} color={colors.inkPrimary} />
            </Pressable>
          </View>

          <ScrollView keyboardDismissMode="on-drag" style={{ maxHeight: Math.max(400, Math.round(winH * 0.66)) }} showsVerticalScrollIndicator={false}>
            {/* All Saved toggle */}
            {hotelId ? (
              <Pressable accessibilityRole="button"
                onPress={() => toggleShortlist(hotelId)}
                style={[
                  styles.row,
                  {
                    backgroundColor: saved
                      ? isDark
                        ? '#2E1A22'
                        : '#FFF1F2'
                      : colors.bgCanvas,
                    borderColor: saved ? '#F43F5E' : colors.border,
                  },
                ]}
              >
                <View style={[styles.rowIcon, { backgroundColor: saved ? '#E11D48' : colors.slateSoft }]}>
                  <Ionicons name={saved ? 'heart' : 'heart-outline'} size={17} color={saved ? '#FFFFFF' : colors.inkSecondary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.inkPrimary }]}>All Saved</Text>
                  <Text style={[styles.rowSub, { color: colors.inkSecondary }]}>
                    {saved ? 'Saved in your shortlist' : 'Tap to save to All Saved'}
                  </Text>
                </View>
                <Ionicons
                  name={saved ? 'checkmark-circle' : 'add-circle-outline'}
                  size={22}
                  color={saved ? '#E11D48' : isDark ? TAP.dark : TAP.light}
                />
              </Pressable>
            ) : null}

            {/* Named Trip Collections */}
            {tripCollections.length > 0 ? (
              <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>YOUR TRIPS</Text>
            ) : null}

            {[...ahead, ...past].map((col) => {
              const inCol = hotelId ? col.hotelIds.includes(hotelId) : false;
              const isEditingMonth = editingMonthId === col.id;
              return (
                <Fragment key={col.id}>
                {col === past[0] ? <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>{t('Past trips').toLocaleUpperCase()}</Text> : null}
                <View
                  style={[
                    styles.tripBlock,
                    {
                      backgroundColor: inCol ? colors.accentSoft : colors.bgCanvas,
                      borderColor: inCol ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <View style={styles.tripTopRow}>
                    <Pressable accessibilityRole="button"
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 }}
                      onPress={() => {
                        if (hotelId) {
                          toggleHotelInCollection(col.id, hotelId);
                        } else {
                          lightImpact();
                        }
                      }}
                    >
                      {photos[col.id] ? (
                        <Image source={photos[col.id]!.source} placeholder={photos[col.id]!.placeholder} placeholderContentFit="cover" contentFit="cover" style={styles.rowPhoto} accessible={false} />
                      ) : (
                      <View style={[styles.rowIcon, styles.rowPhoto, { backgroundColor: inCol ? '#E8501A' : colors.slateSoft }]}>
                        <Ionicons
                          name="briefcase-outline"
                          size={16}
                          color={inCol ? '#FFFFFF' : colors.inkSecondary}
                        />
                      </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: colors.inkPrimary }]} numberOfLines={1}>
                          {col.name}
                        </Text>
                        <Text style={[styles.rowSub, { color: colors.inkSecondary }]}>
                          {col.hotelIds.length} {col.hotelIds.length === 1 ? 'hotel' : 'hotels'}
                          {col.targetMonth ? ` · Target: ${getMonthShortName(col.targetMonth)}` : ''}
                        </Text>
                      </View>
                      {hotelId ? (
                        <Ionicons
                          name={inCol ? 'checkmark-circle' : 'ellipse-outline'}
                          size={22}
                          color={inCol ? colors.accent : isDark ? TAP.dark : TAP.light}
                        />
                      ) : null}
                    </Pressable>

                    {/* Target Month toggle */}
                    <Pressable accessibilityRole="button"
                      onPress={() => {
                        lightImpact();
                        setEditingMonthId(isEditingMonth ? null : col.id);
                      }}
                      hitSlop={6}
                      style={[
                        styles.miniAction,
                        { backgroundColor: col.targetMonth ? colors.accentSoft : colors.bgWhite, borderColor: colors.border },
                      ]}
                      accessibilityLabel={`Set target travel month for ${col.name}`}
                    >
                      <Ionicons
                        name="calendar-outline"
                        size={14}
                        color={col.targetMonth ? colors.accent : colors.inkSecondary}
                      />
                    </Pressable>

                    {/* 1-tap Share Trip comparison link */}
                    {col.hotelIds.length > 0 ? (
                      <Pressable accessibilityRole="button"
                        onPress={() => handleShareTrip(col.id, col.name, col.hotelIds, col.targetMonth)}
                        hitSlop={6}
                        style={[styles.miniAction, { backgroundColor: colors.bgWhite, borderColor: colors.border }]}
                        accessibilityLabel={`Share ${col.name}`}
                      >
                        <Ionicons
                          name={sharedToast === col.id ? 'checkmark' : 'share-outline'}
                          size={14}
                          color={sharedToast === col.id ? colors.teal : colors.inkSecondary}
                        />
                      </Pressable>
                    ) : null}

                    <Pressable accessibilityRole="button"
                      onPress={() =>
                        Alert.alert(t('Delete trip?'), t('Remove “{name}” from your trips?', { name: col.name }), [
                          { text: t('Cancel'), style: 'cancel' },
                          { text: t('Delete'), style: 'destructive', onPress: () => deleteTripCollection(col.id) },
                        ])
                      }
                      hitSlop={6}
                      style={{ paddingLeft: 2 }}
                      accessibilityLabel={`Delete ${col.name}`}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.inkMuted} />
                    </Pressable>
                  </View>

                  {/* Inline target travel month selector */}
                  {isEditingMonth ? (
                    <MonthGrid
                      value={col.targetMonth ?? 0}
                      onPick={(m) => {
                        setTripCollectionMonth(col.id, m > 0 ? m : undefined);
                        setEditingMonthId(null);
                      }}
                    />
                  ) : null}
                </View>
                </Fragment>
              );
            })}

            {/* Create new named trip */}
            <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>CREATE A NEW TRIP</Text>
            <View style={styles.createRow}>
              <TextInput
                value={newTripName}
                onChangeText={setNewTripName}
                onSubmitEditing={() => handleCreate()}
                placeholder="e.g. Maldives 2027, Japan & Vietnam…"
                placeholderTextColor={colors.inkMuted}
                returnKeyType="done"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.bgCanvas,
                    borderColor: colors.border,
                    color: colors.inkPrimary,
                  },
                ]}
              />
              <Pressable accessibilityRole="button"
                onPress={() => handleCreate()}
                disabled={!newTripName.trim()}
                style={[
                  styles.addBtn,
                  { backgroundColor: '#E8501A', opacity: newTripName.trim() ? 1 : 0.45 },
                ]}
              >
                <Text style={styles.addBtnText}>Add</Text>
              </Pressable>
            </View>

            {/* Target travel month for new trip (auto weather badges) */}
            {/* one set of months at a time: another trip's are open above */}
            {editingMonthId ? null : (
            <View style={{ marginTop: 8 }}>
              <MonthGrid value={newTripMonth} onPick={(m) => { lightImpact(); setNewTripMonth(m); }} />
            </View>
            )}

            {/* Quick suggestions when user has no collections yet */}
            {tripCollections.length === 0 ? (
              <View style={styles.suggestionsRow}>
                {SUGGESTED_TRIPS.map((idea) => (
                  <Pressable accessibilityRole="button"
                    key={idea.name}
                    onPress={() => handleCreate(idea.name, idea.month)}
                    style={[
                      styles.suggestionPill,
                      { backgroundColor: colors.bgCanvas, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="add" size={13} color={colors.accent} />
                    <Text style={[styles.suggestionText, { color: colors.inkSecondary }]}>
                      {idea.name} · {getMonthShortName(idea.month)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </ScrollView>

          <Pressable accessibilityRole="button" onPress={onClose} style={[styles.doneBtn, { backgroundColor: '#E8501A' }]}>
            <Text style={styles.doneBtnText}>Done</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 12, 14, 0.62)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 18,
    gap: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kicker: { fontSize: 11, fontFamily: Fonts.sansExtra, fontWeight: '800', letterSpacing: 1.1 },
  title: { fontSize: 19, fontFamily: Fonts.serifBold, fontWeight: '700', marginTop: 2 },
  closeBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  sectionLabel: {
    fontSize: 11,
    fontFamily: Fonts.sansExtra,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 10,
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  tripBlock: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  tripTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniAction: {
    width: 30,
    height: 30,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowPhoto: { width: 58, height: 44, borderRadius: 11 },
  rowTitle: { fontSize: 14.5, fontFamily: Fonts.sansBold, fontWeight: '700' },
  rowSub: { fontSize: 12, fontFamily: Fonts.sans, marginTop: 1 },
  createRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    fontFamily: Fonts.sans,
  },
  addBtn: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12 },
  addBtnText: { color: '#FFFFFF', fontSize: 13.5, fontFamily: Fonts.sansBold, fontWeight: '700' },
  monthHelper: { fontSize: 16, fontWeight: '800', flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  monthGrid: { gap: 8, paddingVertical: 2, alignSelf: 'stretch' },
  monthRow: { flexDirection: 'row', gap: 8 },
  monthChip: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 42, paddingHorizontal: 6, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  monthChipText: { fontSize: 15, fontWeight: '700' },
  suggestionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 },
  suggestionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  suggestionText: { fontSize: 12, fontFamily: Fonts.sansSemi, fontWeight: '600' },
  doneBtn: {
    marginTop: 6,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  doneBtnText: { color: '#FFFFFF', fontSize: 14.5, fontFamily: Fonts.sansExtra, fontWeight: '800' },
});

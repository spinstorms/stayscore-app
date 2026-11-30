import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { lightImpact } from '../lib/haptics';
import { useStayOdds } from '../lib/store';
import { Fonts, useThemeColors } from '../lib/theme';

interface ShortlistModalProps {
  visible: boolean;
  hotelId: string | null;
  hotelName?: string;
  onClose: () => void;
}

const SUGGESTED_TRIPS = ['Maldives 2027', 'Japan & Vietnam', 'Europe Summer', 'Winter Sun'];

/**
 * Named Trip Shortlists sheet: organize favourites into named trip collections
 * alongside "All Saved", or create a new trip collection in one tap.
 */
export function ShortlistModal({ visible, hotelId, hotelName, onClose }: ShortlistModalProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useThemeColors();
  const {
    tripCollections,
    isShortlisted,
    toggleShortlist,
    createTripCollection,
    deleteTripCollection,
    toggleHotelInCollection,
  } = useStayOdds();

  const [newTripName, setNewTripName] = useState('');
  const saved = hotelId ? isShortlisted(hotelId) : false;

  const handleCreate = (nameOverride?: string) => {
    const raw = (nameOverride ?? newTripName).trim();
    if (!raw) return;
    createTripCollection(raw, hotelId ?? undefined);
    setNewTripName('');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.bgWhite,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
            },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.kicker, { color: colors.accent }]}>TRIP SHORTLISTS</Text>
              <Text style={[styles.title, { color: colors.inkPrimary }]} numberOfLines={1}>
                {hotelName ? `Save ${hotelName}` : 'Manage Trip Collections'}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={[styles.closeBtn, { backgroundColor: colors.bgCanvas }]}
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={20} color={colors.inkPrimary} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
            {/* All Saved toggle (when opened for a specific hotel) */}
            {hotelId ? (
              <Pressable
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
                  color={saved ? '#E11D48' : colors.inkMuted}
                />
              </Pressable>
            ) : null}

            {/* Named Trip Collections */}
            {tripCollections.length > 0 ? (
              <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>YOUR TRIPS</Text>
            ) : null}

            {tripCollections.map((col) => {
              const inCol = hotelId ? col.hotelIds.includes(hotelId) : false;
              return (
                <View
                  key={col.id}
                  style={[
                    styles.row,
                    {
                      backgroundColor: inCol ? colors.accentSoft : colors.bgCanvas,
                      borderColor: inCol ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Pressable
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 }}
                    onPress={() => {
                      if (hotelId) {
                        toggleHotelInCollection(col.id, hotelId);
                      } else {
                        lightImpact();
                      }
                    }}
                  >
                    <View style={[styles.rowIcon, { backgroundColor: inCol ? colors.accent : colors.slateSoft }]}>
                      <Ionicons
                        name="briefcase-outline"
                        size={16}
                        color={inCol ? '#FFFFFF' : colors.inkSecondary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowTitle, { color: colors.inkPrimary }]} numberOfLines={1}>
                        {col.name}
                      </Text>
                      <Text style={[styles.rowSub, { color: colors.inkSecondary }]}>
                        {col.hotelIds.length} {col.hotelIds.length === 1 ? 'hotel' : 'hotels'}
                      </Text>
                    </View>
                    {hotelId ? (
                      <Ionicons
                        name={inCol ? 'checkmark-circle' : 'ellipse-outline'}
                        size={22}
                        color={inCol ? colors.accent : colors.inkMuted}
                      />
                    ) : null}
                  </Pressable>
                  <Pressable
                    onPress={() => deleteTripCollection(col.id)}
                    hitSlop={8}
                    style={{ paddingLeft: 6 }}
                    accessibilityLabel={`Delete ${col.name}`}
                  >
                    <Ionicons name="trash-outline" size={16} color={colors.inkMuted} />
                  </Pressable>
                </View>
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
              <Pressable
                onPress={() => handleCreate()}
                disabled={!newTripName.trim()}
                style={[
                  styles.addBtn,
                  { backgroundColor: colors.accent, opacity: newTripName.trim() ? 1 : 0.45 },
                ]}
              >
                <Text style={styles.addBtnText}>Add</Text>
              </Pressable>
            </View>

            {/* Quick suggestions when user has no collections yet */}
            {tripCollections.length === 0 ? (
              <View style={styles.suggestionsRow}>
                {SUGGESTED_TRIPS.map((idea) => (
                  <Pressable
                    key={idea}
                    onPress={() => handleCreate(idea)}
                    style={[
                      styles.suggestionPill,
                      { backgroundColor: colors.bgCanvas, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="add" size={13} color={colors.accent} />
                    <Text style={[styles.suggestionText, { color: colors.inkSecondary }]}>{idea}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </ScrollView>

          <Pressable onPress={onClose} style={[styles.doneBtn, { backgroundColor: colors.accent }]}>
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
  kicker: { fontSize: 10.5, fontFamily: Fonts.sansExtra, fontWeight: '800', letterSpacing: 1.1 },
  title: { fontSize: 19, fontFamily: Fonts.serifBold, fontWeight: '700', marginTop: 2 },
  closeBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  sectionLabel: {
    fontSize: 10.5,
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
  rowIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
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

import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { piecesOf } from './pieces';

/**
 * Storage for large JSON (the hotel directory, guest ranks, insights).
 * AsyncStorage on Android caps a single value at about 2 MB and the whole store at 6 MB,
 * so the directory never actually got saved there and every launch re-downloaded it.
 * On phones this writes plain files in the app's documents folder instead; the web build
 * keeps using AsyncStorage (browser storage).
 *
 * In pieces of about 1 MB since 30 Dec 2026: Android reads a file in one go, and the 15 MB hotel list needed some 35 MB of
 * memory at once. When that failed the app fell back to its small built-in list without a word, and a trip opened without
 * internet had lost its hotel. The pieces go into one of two places in turn and a small note says which is whole, so an app
 * closed halfway through a save still has the last good one.
 */
const IS_WEB = process.env.EXPO_OS === 'web';

function fileFor(key: string) {
  return new File(Paths.document, `${key.replace(/[^a-z0-9_-]/gi, '_')}.json`);
}

type Note = { slot: 'a' | 'b'; n: number; len: number };
const noteFor = (key: string) => fileFor(`${key}-note`);
const pieceFor = (key: string, slot: string, i: number) => fileFor(`${key}-${slot}${i}`);

async function readNote(key: string): Promise<Note | null> {
  try {
    const f = noteFor(key);
    if (!f.exists) return null;
    const n = JSON.parse(await f.text()) as Note;
    return (n.slot === 'a' || n.slot === 'b') && n.n > 0 ? n : null;
  } catch {
    return null;
  }
}

async function readPieces(key: string): Promise<string | null> {
  const note = await readNote(key);
  if (!note) return null;
  const parts: string[] = [];
  for (let i = 0; i < note.n; i++) parts.push(await pieceFor(key, note.slot, i).text());
  const all = parts.join('');
  return all.length === note.len ? all : null;
}

export async function readBig(key: string): Promise<string | null> {
  try {
    if (IS_WEB) return await AsyncStorage.getItem(key);
    const whole = await readPieces(key).catch(() => null);
    if (whole != null) return whole;
    // saved by an older version of the app, as one file
    const f = fileFor(key);
    if (!f.exists) return null;
    const text = await f.text();
    void writeBig(key, text); // in pieces from now on
    return text;
  } catch {
    return null;
  }
}

async function put(f: File, value: string) {
  if (!f.exists) f.create();
  await f.write(value);
}

async function writePieces(key: string, value: string) {
  const before = await readNote(key);
  const slot = before?.slot === 'a' ? 'b' : 'a';
  const parts = piecesOf(value);
  for (let i = 0; i < parts.length; i++) await put(pieceFor(key, slot, i), parts[i]);
  await put(noteFor(key), JSON.stringify({ slot, n: parts.length, len: value.length } satisfies Note));
  // the new copy is whole: the last one, and the single file of older versions, can go
  const old = [fileFor(key), ...Array.from({ length: before?.n ?? 0 }, (_, i) => pieceFor(key, before?.slot ?? 'b', i))];
  for (const f of old) if (f.exists) f.delete();
}

/** one save at a time for each list */
const saving = new Map<string, Promise<void>>();

export async function writeBig(key: string, value: string): Promise<void> {
  try {
    if (IS_WEB) {
      await AsyncStorage.setItem(key, value);
      return;
    }
    const mine = (saving.get(key) ?? Promise.resolve()).then(() => writePieces(key, value)).catch(() => {
      // storage full or unavailable: the app still works from the bundled copy
    });
    saving.set(key, mine);
    await mine;
  } catch {
    // storage full or unavailable: the app still works from the bundled copy
  }
}

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

/**
 * Share a picture the app made (share cards). On iPhone, from the build that has NSPhotoLibraryAddUsageDescription
 * (N87), this opens Apple's normal share sheet, which offers "Save Image" (to Photos) as well as Messages,
 * WhatsApp, Instagram and so on. Before (Oliver 10 Dec): expo-sharing opened the file sheet, which only offered
 * "Save to Files". Older builds keep that sheet: without the permission line, Save Image would crash the app.
 * Android's share sheet already lists Photos / Gallery.
 */
function canSaveImageToPhotos(): boolean {
  if (Platform.OS !== 'ios') return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    const b = requireOptionalNativeModule('StayOddsWidgetBridge') as { canSaveImageToPhotos?: () => boolean } | null;
    return typeof b?.canSaveImageToPhotos === 'function' ? !!b.canSaveImageToPhotos() : false;
  } catch {
    return false;
  }
}

/** "London to Mexico City · StayOdds.jpg": what the picture is called wherever it is shared or saved */
export function pictureName(title: string | undefined, mimeType: string): string {
  const words = (title || 'StayOdds').replace(/[\\/:*?"<>|%#\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).trim();
  return `${words.replace(/^\.+/, '') || 'StayOdds'}.${mimeType === 'image/png' ? 'png' : 'jpg'}`;
}

/** The same picture under its own name: it was sent as "CA5B4CA6-5203-4DC4….jpg" (1 Jan 2027). Any trouble: the picture as it is. */
function named(uri: string, title: string | undefined, mimeType: string): string {
  try {
    const from = new File(uri.startsWith('/') ? `file://${uri}` : uri);
    const to = new File(Paths.cache, pictureName(title, mimeType));
    if (to.exists) to.delete();
    from.copySync(to);
    return to.exists ? to.uri : uri;
  } catch {
    return uri;
  }
}

export async function shareImageFile(raw: string, opts: { title?: string; mimeType: string; UTI: string }): Promise<boolean> {
  const uri = Platform.OS === 'web' ? raw : named(raw, opts.title, opts.mimeType);
  if (canSaveImageToPhotos()) {
    await Share.share({ url: uri }, { subject: opts.title });
    return true;
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: opts.mimeType, dialogTitle: opts.title, UTI: opts.UTI });
    return true;
  }
  return false;
}

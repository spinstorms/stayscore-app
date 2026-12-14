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

export async function shareImageFile(uri: string, opts: { title?: string; mimeType: string; UTI: string }): Promise<boolean> {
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

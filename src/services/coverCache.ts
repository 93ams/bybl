import { Image, Alert } from 'react-native';

const getFileSystemModule = (): any => {
  try {
    const raw = require('expo-file-system');
    if (!raw) return null;
    return raw.getInfoAsync ? raw : (raw.default || raw);
  } catch (e) {
    return null;
  }
};

const getImagePickerModule = (): any => {
  try {
    const raw = require('expo-image-picker');
    if (!raw) return null;
    return raw.launchImageLibraryAsync ? raw : (raw.default || raw);
  } catch (e) {
    return null;
  }
};

const getDocumentPickerModule = (): any => {
  try {
    const raw = require('expo-document-picker');
    if (!raw) return null;
    return raw.getDocumentAsync ? raw : (raw.default || raw);
  } catch (e) {
    return null;
  }
};

/**
 * Downloads a remote image URL to local device storage for offline availability.
 * If URL is already local or downloading fails, returns the original URL.
 */
export async function cacheImageLocally(url: string | undefined): Promise<string | undefined> {
  if (!url || typeof url !== 'string') return url;
  if (url.startsWith('file://') || url.startsWith('data:') || url.startsWith('content://')) {
    return url;
  }

  try {
    const FileSystem = getFileSystemModule();
    if (!FileSystem) return url;

    const filename = url.split('/').pop()?.split('?')[0] || `cover_${Date.now()}.jpg`;
    const localDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
    if (!localDir) return url;

    const fileUri = `${localDir}covers/${filename}`;

    // Ensure directory exists
    const dirInfo = await FileSystem.getInfoAsync(`${localDir}covers/`);
    if (!dirInfo?.exists) {
      await FileSystem.makeDirectoryAsync(`${localDir}covers/`, { intermediates: true });
    }

    // Check if file already cached
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    if (fileInfo?.exists) {
      return fileUri;
    }

    // Download image
    const downloadRes = await FileSystem.downloadAsync(url, fileUri);
    if (downloadRes && downloadRes.status === 200) {
      return downloadRes.uri;
    }
  } catch (e) {
    // Ignore offline caching errors silently
  }

  return url;
}

export interface VerifyImageResult {
  valid: boolean;
  localUri?: string;
  error?: string;
}

/**
 * Verifies if a given string is a valid, safe, decodable HTTP/HTTPS image URL,
 * and automatically caches it locally if valid.
 */
export async function verifyAndCacheImageUrl(rawUrl: string): Promise<VerifyImageResult> {
  const url = rawUrl.trim();
  if (!url) {
    return { valid: false, error: 'URL is empty' };
  }

  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return { valid: false, error: 'URL must start with http:// or https://' };
  }

  try {
    // 1. Check network reachability and header content-type
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    let res: Response | null = null;
    try {
      res = await fetch(url, { method: 'HEAD', signal: controller.signal });
    } catch (e) {
      try {
        res = await fetch(url, { method: 'GET', signal: controller.signal });
      } catch (err) {
        // network fetch failed
      }
    } finally {
      clearTimeout(timeoutId);
    }

    if (res && res.status >= 400) {
      return { valid: false, error: `Server returned HTTP ${res.status}` };
    }

    if (res) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType && !contentType.toLowerCase().includes('image/') && !contentType.toLowerCase().includes('octet-stream')) {
        return { valid: false, error: 'URL content is not an image' };
      }
    }

    // 2. Prefetch with Image component to guarantee image decoding capability
    const isDecodable = await Image.prefetch(url).catch(() => false);
    if (!isDecodable && (!res || (res.headers.get('content-type') && !res.headers.get('content-type')?.includes('image/')))) {
      return { valid: false, error: 'Could not decode image' };
    }

    // 3. Cache image locally for offline availability
    const cachedUri = await cacheImageLocally(url);

    return {
      valid: true,
      localUri: cachedUri || url,
    };
  } catch (e: any) {
    return { valid: false, error: e.message || 'Image verification failed' };
  }
}

/**
 * Prompts user to pick an image from photo library or take a photo with camera.
 * Fallback chain:
 * 1. expo-image-picker (native app / dev client)
 * 2. expo-document-picker (native app / dev client)
 * 3. HTML File Input (web browser)
 */
export async function pickCoverImage(useCamera: boolean = false): Promise<string | null> {
  // Tier 1: Try expo-image-picker
  try {
    const ImagePicker = getImagePickerModule();
    if (ImagePicker) {
      if (useCamera) {
        if (typeof ImagePicker.requestCameraPermissionsAsync === 'function') {
          const perm = await ImagePicker.requestCameraPermissionsAsync().catch(() => null);
          if (perm && !perm.granted && perm.status === 'denied' && !perm.canAskAgain) {
            Alert.alert('Permission Required', 'Camera permission was denied. Please enable camera access in your device settings.');
            return null;
          }
        }

        if (typeof ImagePicker.launchCameraAsync === 'function') {
          const result = await ImagePicker.launchCameraAsync({
            quality: 0.8,
          }).catch(() => null);

          if (result) {
            if (result.canceled) {
              return null; // User explicitly cancelled camera
            }
            if (result.assets && result.assets.length > 0) {
              return result.assets[0].uri;
            }
          }
        }
      } else {
        if (typeof ImagePicker.requestMediaLibraryPermissionsAsync === 'function') {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync().catch(() => null);
          if (perm && !perm.granted && perm.status === 'denied' && !perm.canAskAgain) {
            Alert.alert('Permission Required', 'Photo library permission was denied. Please enable photo library access in your device settings.');
            return null;
          }
        }

        if (typeof ImagePicker.launchImageLibraryAsync === 'function') {
          const result = await ImagePicker.launchImageLibraryAsync({
            quality: 0.8,
          }).catch(() => null);

          if (result) {
            if (result.canceled) {
              return null; // User explicitly cancelled gallery picker
            }
            if (result.assets && result.assets.length > 0) {
              return result.assets[0].uri;
            }
          }
        }
      }
    }
  } catch (e) {
    // Native module ExponentImagePicker missing in current app binary
  }

  // Tier 2: Fallback to expo-document-picker (only reached if ImagePicker was missing or threw error)
  try {
    const DocumentPicker = getDocumentPickerModule();
    if (!useCamera && DocumentPicker && typeof DocumentPicker.getDocumentAsync === 'function') {
      const docRes = await DocumentPicker.getDocumentAsync({
        type: 'image/*',
        copyToCacheDirectory: true,
      }).catch(() => null);

      if (docRes) {
        if (docRes.canceled) {
          return null; // User explicitly cancelled document picker
        }
        if (docRes.assets && docRes.assets.length > 0) {
          return docRes.assets[0].uri;
        }
      }
    }
  } catch (e) {
    // Native module ExpoDocumentPicker missing in current app binary
  }

  // Tier 3: Web File Input fallback
  if (typeof document !== 'undefined' && document.createElement) {
    return new Promise((resolve) => {
      try {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        if (useCamera) {
          input.capture = 'environment';
        }
        input.onchange = (e: any) => {
          const file = e.target?.files?.[0];
          if (file) {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          } else {
            resolve(null);
          }
        };
        input.click();
      } catch (e) {
        resolve(null);
      }
    });
  }

  return null;
}

import { Image as ExpoImage } from 'expo-image';
import { withUniwind } from 'uniwind';

/** expo-image that takes className. Created once, here, so images never remount. */
export const Image = withUniwind(ExpoImage);

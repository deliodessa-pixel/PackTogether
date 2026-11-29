import { View } from 'react-native';

/** A cream band behind the status bar so scrolled content never runs under the clock. */
export function StatusScrim() {
  return <View pointerEvents="none" className="absolute inset-x-0 top-0 pt-safe bg-background" />;
}

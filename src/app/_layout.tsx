import '@/global.css';

import { Lora_500Medium, Lora_600SemiBold, Lora_700Bold, useFonts } from '@expo-google-fonts/lora';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';
import { HeroUINativeProvider } from 'heroui-native';
import { ActivityIndicator, Appearance, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { Uniwind } from 'uniwind';
import { Newly } from '@newly/sdk-react-native';

import { ThemeSwitchHost } from '@/components/theme-switch-host';
import { Palette } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/features/auth/auth-context';
import { pendingInvite, useSharedStore } from '@/features/shared/store';
import { useTripSync } from '@/features/trip/hooks/use-trip-sync';
import { useTripStore } from '@/features/trip/store/trip-store';
import { hideExpoDeveloperUi } from '@/lib/dev-menu';
import generatedAnalytics from '@/lib/newly-analytics.json';

type NewlyAnalyticsExtra = {
  newlyAnalyticsEnabled?: unknown;
  newlyAnalyticsSamplingRate?: unknown;
  newlyApiUrl?: unknown;
  newlyIngestKey?: unknown;
};

// Newly writes this project's own analytics settings into src/lib/newly-analytics.json,
// which ships empty. They are deliberately NOT in app.json `expo.extra`: everything under
// `extra` is a native input, so a per-project value there gives the project its own
// fingerprint and costs it a full native build instead of the shared pre-built shell.
// Projects scaffolded before the move still carry the four keys in `extra`, so that stays
// the fallback.
const generated = generatedAnalytics as {
  ingestKey?: string;
  apiUrl?: string;
  enabled?: boolean;
  samplingRate?: number | null;
};
const analyticsExtra = (Constants.expoConfig?.extra ?? {}) as NewlyAnalyticsExtra;
const analytics = generated.ingestKey
  ? {
      ingestKey: generated.ingestKey,
      apiUrl: generated.apiUrl,
      enabled: generated.enabled,
      sampling: generated.samplingRate,
    }
  : {
      ingestKey: analyticsExtra.newlyIngestKey,
      apiUrl: analyticsExtra.newlyApiUrl,
      enabled: analyticsExtra.newlyAnalyticsEnabled,
      sampling: analyticsExtra.newlyAnalyticsSamplingRate,
    };

const newlyIngestKey = typeof analytics.ingestKey === 'string' ? analytics.ingestKey : '';
const newlyApiUrl = typeof analytics.apiUrl === 'string' ? analytics.apiUrl : '';
const newlyAnalyticsSampling = typeof analytics.sampling === 'number' ? analytics.sampling : undefined;

hideExpoDeveloperUi();

if (analytics.enabled !== false && newlyIngestKey && newlyApiUrl) {
  Newly.init({
    ingestKey: newlyIngestKey,
    apiUrl: newlyApiUrl,
    sampling: newlyAnalyticsSampling,
  });
}

// The watercolor art is painted on cream paper, so the app stays light in both system modes.
if (Platform.OS !== 'web') Appearance.setColorScheme('light');
Uniwind.setTheme('light');

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: Palette.paper, card: Palette.paper, primary: Palette.forest, text: Palette.ink },
};

function Splash() {
  return (
    <View style={{ flex: 1, backgroundColor: Palette.paper, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={Palette.forest} />
    </View>
  );
}

function Gate() {
  const { user, loading } = useAuth();
  const trip = useTripStore((s) => s.data);
  const checked = useTripStore((s) => s.checked);
  useTripSync(!!user);
  const url = Linking.useURL();

  // An invite link opened while signed out is kept until they sign in or sign up.
  useEffect(() => {
    if (!url) return;
    const { path, queryParams } = Linking.parse(url);
    const code = typeof queryParams?.code === 'string' ? queryParams.code : '';
    if (path?.replace(/^\/+/, '') === 'companion' && code && !user) pendingInvite.set(code);
  }, [url, user]);

  // Nothing shared survives a sign-out; after sign-in, finish a pending invite.
  const ready = !loading && !(user && !trip && !checked);
  useEffect(() => {
    if (!user) {
      useSharedStore.getState().reset();
      return;
    }
    if (!ready) return;
    const code = pendingInvite.get();
    if (code) setTimeout(() => router.push({ pathname: '/companion', params: { code } }), 300);
  }, [user, ready]);

  if (loading || (user && !trip && !checked)) return <Splash />;

  const hasTrip = !!user && !!trip;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Palette.paper } }}>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="forgot-password" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true }} />
      </Stack.Protected>
      <Stack.Protected guard={!!user && !trip}>
        <Stack.Screen name="setup" />
      </Stack.Protected>
      <Stack.Protected guard={hasTrip}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add-item" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true }} />
        <Stack.Screen name="add-document" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.8, 1], sheetGrabberVisible: true }} />
        <Stack.Screen name="wallet-entry" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true }} />
        <Stack.Screen name="edit-trip" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.7, 1], sheetGrabberVisible: true }} />
        <Stack.Screen name="traveler" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.9, 1], sheetGrabberVisible: true }} />
        <Stack.Screen name="assign" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true }} />
        <Stack.Screen name="import-list" options={{ presentation: 'modal' }} />
        <Stack.Screen name="export-list" options={{ presentation: 'modal' }} />
        <Stack.Screen name="plans" options={{ presentation: 'modal' }} />
        <Stack.Screen name="share-trip" options={{ presentation: 'modal' }} />
        <Stack.Screen name="manage-sharing" options={{ presentation: 'modal' }} />
        <Stack.Screen name="before-we-go" />
        <Stack.Screen name="task" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.85, 1], sheetGrabberVisible: true }} />
        <Stack.Screen name="task-templates" options={{ presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="companion" />
        <Stack.Screen name="shared/[id]" />
      </Stack.Protected>
      {/* Last on purpose: after sign-in the router opens the first screen it may show. */}
      <Stack.Screen name="reset-password" />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Lora_500Medium, Lora_600SemiBold, Lora_700Bold });
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <HeroUINativeProvider>
          <ThemeProvider value={navTheme}>
            <ThemeSwitchHost>
              <AuthProvider>{fontsLoaded ? <Gate /> : <Splash />}</AuthProvider>
            </ThemeSwitchHost>
          </ThemeProvider>
        </HeroUINativeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

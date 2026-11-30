import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { LogBox, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplash } from '@/components/animated-splash';
import { PublicationNotifier } from '@/components/publication-notifier';
import { PhotoImportNavigator } from '@/components/photo-import-navigator';
import { useAppTheme } from '@/hooks/use-app-theme';
import { StationsProvider } from '@/providers/stations-provider';
import { OnboardingScreen } from '@/screens/onboarding';
import { hasCompletedOnboarding } from '@/services/onboarding';

SplashScreen.preventAutoHideAsync();

// Un retour de sélecteur peut démarrer directement sur le viseur : garder un accueil sous la modale.
export const unstable_settings = { anchor: '(tabs)' };

// Avertissement connu de React Native, sans conséquence : une valeur animée native émet une
// mise à jour après le démontage de son écouteur. Il masquait le bas des écrans en développement.
LogBox.ignoreLogs(['Sending `onAnimatedValueUpdate` with no listeners registered']);

export default function RootLayout() {
  const theme = useAppTheme();
  const isDark = theme.scheme === 'dark';
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(null);
  const [showAnimatedSplash, setShowAnimatedSplash] = useState(true);

  const navigationTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme : DefaultTheme).colors,
      background: theme.background,
      card: theme.surface,
      text: theme.text,
      primary: theme.accent,
      border: theme.line,
    },
  };

  // iOS n'accorde que l'intersection des orientations déclarées par l'app et de celles demandées
  // à l'exécution : le viseur ne pouvait pas pivoter tant qu'`app.json` restait en « portrait ».
  // L'app les autorise donc toutes, et c'est ici qu'on repose le portrait pour tous les écrans —
  // le viseur reste seul à lever ce verrou, le temps de cadrer une archive au format paysage.
  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    void hasCompletedOnboarding()
      .then((completed) => {
        if (active) setOnboardingComplete(completed);
      })
      .catch(() => {
        // Une indisponibilité du stockage ne doit pas empêcher d'ouvrir l'application.
        if (active) setOnboardingComplete(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (onboardingComplete !== null) void SplashScreen.hideAsync();
  }, [onboardingComplete]);

  return (
    // Requis par react-native-gesture-handler, dont dépend le comparateur avant/après.
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.background }}>
      <ThemeProvider value={navigationTheme}>
        <View style={{ flex: 1 }}>
          <StationsProvider>
            {onboardingComplete && !showAnimatedSplash ? <PhotoImportNavigator /> : null}
            {onboardingComplete && !showAnimatedSplash ? <PublicationNotifier /> : null}
            {onboardingComplete === null ? (
              <View style={{ flex: 1, backgroundColor: theme.background }} />
            ) : onboardingComplete ? (
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: theme.background },
                }}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="coverage" />
                <Stack.Screen name="fieldbook" options={{ animation: 'none' }} />
                <Stack.Screen
                  name="about"
                  options={{ presentation: 'modal', sheetGrabberVisible: true }}
                />
                <Stack.Screen
                  name="album/[id]"
                  options={{ presentation: 'fullScreenModal', animation: 'fade', statusBarStyle: 'light' }}
                />
                <Stack.Screen
                  name="album-share/[id]"
                  options={{
                    presentation: 'formSheet',
                    sheetAllowedDetents: [0.94],
                    sheetCornerRadius: 34,
                    sheetGrabberVisible: false,
                  }}
                />
                <Stack.Screen name="contributor/[name]" />
                <Stack.Screen name="photographer/[name]" />
                <Stack.Screen name="station/[id]" />
                <Stack.Screen
                  name="align/[id]"
                  options={{ presentation: 'fullScreenModal', gestureEnabled: false, statusBarStyle: 'light' }}
                />
                <Stack.Screen
                  name="capture-review"
                  options={{ presentation: 'modal', sheetGrabberVisible: true }}
                />
                <Stack.Screen
                  name="official-submit"
                  options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
                />
              </Stack>
            ) : (
              <OnboardingScreen onComplete={() => setOnboardingComplete(true)} />
            )}
          </StationsProvider>
          {onboardingComplete !== null && showAnimatedSplash ? (
            <AnimatedSplash onFinish={() => setShowAnimatedSplash(false)} />
          ) : null}
        </View>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

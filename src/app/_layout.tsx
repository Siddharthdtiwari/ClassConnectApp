import { Slot, useRouter, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { View, StatusBar } from 'react-native';
import { enableScreens } from 'react-native-screens';
import { useFonts, Unbounded_700Bold, Unbounded_900Black } from '@expo-google-fonts/unbounded';
import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import * as SplashScreen from 'expo-splash-screen';
import AnimatedSplash from '../components/AnimatedSplash';
import DocViewerHost from '../components/DocViewer';
import ToastHost from '../components/ToastHost';
import UpdateNotice from '../components/UpdateNotice';
import OfflineBanner from '../components/OfflineBanner';
import { initOutbox } from '../api/outbox';

SplashScreen.preventAutoHideAsync();

// Real native screens: inactive tabs get display:none, so nothing bleeds through from a tab visited earlier.
enableScreens(true);

const RootLayoutNav = () => {
  const { user, isLoading } = useAuth();
  const { colors, isDark } = useTheme();
  const segments = useSegments();
  const router = useRouter();
  const [splashDone, setSplashDone] = useState(false);

  const [fontsLoaded] = useFonts({
    Unbounded_700Bold, Unbounded_900Black,
    SpaceMono_400Regular, SpaceMono_700Bold,
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold,
  });

  // Hand over from the (blank) native splash to our animated one as soon as fonts are in.
  useEffect(() => { if (fontsLoaded) SplashScreen.hideAsync(); }, [fontsLoaded]);

  const ready = fontsLoaded && !isLoading;
  useEffect(() => initOutbox(), []);

  useEffect(() => {
    if (!ready) return;
    const inAuthGroup = (segments[0] as string) === '(auth)';
    const inTabsGroup = (segments[0] as string) === '(tabs)';
    if (!user && !inAuthGroup) router.replace('/');
    else if (user && !inTabsGroup) router.replace('/(tabs)/dashboard');
  }, [user, ready, segments]);

  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      {/* The app boots underneath the splash, so data is loading while the logo builds. */}
      {!isLoading && <Slot />}
      <DocViewerHost />
      <ToastHost />
      <UpdateNotice />
      <OfflineBanner />
      {!splashDone && <AnimatedSplash ready={ready} onDone={() => setSplashDone(true)} />}
    </View>
  );
};

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RootLayoutNav />
      </AuthProvider>
    </ThemeProvider>
  );
}

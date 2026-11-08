import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { Fredoka_400Regular, Fredoka_500Medium, Fredoka_600SemiBold, useFonts } from '@expo-google-fonts/fredoka';
import type { UserDto } from '@lightning/shared';
import { refreshEvents, syncMonitoring } from './proximity/engine';
import { getSession, onSessionChange } from './session';
import { LoginScreen } from './screens/LoginScreen';
import { EventsScreen } from './screens/EventsScreen';
import { EventScreen } from './screens/EventScreen';
import { Bolt, brand } from './ui';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export default function App() {
  const [fontsLoaded] = useFonts({ Fredoka_400Regular, Fredoka_500Medium, Fredoka_600SemiBold });
  const [user, setUser] = useState<UserDto | null | undefined>(undefined);
  const [openEvent, setOpenEvent] = useState<string | null>(null);

  useEffect(() => {
    void getSession().then((s) => setUser(s?.user ?? null));
    return onSessionChange((u) => {
      setUser(u);
      if (!u) setOpenEvent(null);
    });
  }, []);

  // Re-arm geofences on every launch and foreground: they are lost on reboot (Android) and after
  // app data is cleared, and event windows change over time.
  useEffect(() => {
    if (!user) {
      void syncMonitoring().catch(() => undefined);
      return;
    }
    void refreshEvents().catch(() => syncMonitoring().catch(() => undefined));
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refreshEvents().catch(() => undefined);
    });
    return () => sub.remove();
  }, [user]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: brand.bg }}>
        <StatusBar style="light" />
        {user === undefined || !fontsLoaded ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Bolt size={50} />
          </View>
        ) : !user ? (
          <LoginScreen />
        ) : openEvent ? (
          <EventScreen eventId={openEvent} onBack={() => setOpenEvent(null)} />
        ) : (
          <EventsScreen onOpen={setOpenEvent} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

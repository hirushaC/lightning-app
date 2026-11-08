import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import type { MyEventDto } from '@lightning/shared';
import { refreshEvents } from '../proximity/engine';
import { clearSession } from '../session';
import { clearAll, loadEvents } from '../storage';
import { Button, Card, H1, P, useTheme } from '../ui';

export function EventsScreen({ onOpen }: { onOpen: (eventId: string) => void }) {
  const t = useTheme();
  const [events, setEvents] = useState<MyEventDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEvents(await refreshEvents());
    } catch {
      setEvents(await loadEvents());
      setError('Offline: showing the last saved data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function signOut() {
    await clearAll();
    await clearSession();
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <FlatList
        contentContainerStyle={{ padding: 20, gap: 12 }}
        data={events}
        keyExtractor={(e) => e.event.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListHeaderComponent={
          <View style={{ gap: 6, marginBottom: 4 }}>
            <H1>Your events</H1>
            {error && <P muted>{error}</P>}
          </View>
        }
        ListEmptyComponent={!loading ? <P muted>No active events are linked to your registration yet.</P> : undefined}
        renderItem={({ item }) => (
          <Pressable onPress={() => onOpen(item.event.id)}>
            <Card>
              <P style={{ fontWeight: '700', fontSize: 17 }}>{item.event.name}</P>
              {item.event.venueName && <P muted>{item.event.venueName}</P>}
              <P style={{ color: item.checkIn ? t.success : t.muted }}>
                {item.checkIn ? `Checked in${item.clan ? ` · ${item.clan.name}` : ''}` : item.checkInOpen ? 'Check-in is open' : 'Not checked in'}
              </P>
            </Card>
          </Pressable>
        )}
        ListFooterComponent={
          <View style={{ marginTop: 24 }}>
            <Button title="Sign out" variant="secondary" onPress={signOut} />
          </View>
        }
      />
    </View>
  );
}

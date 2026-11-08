import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import type { MyEventDto } from '@lightning/shared';
import { refreshEvents } from '../proximity/engine';
import { clearSession } from '../session';
import { clearAll, loadEvents } from '../storage';
import { Bolt, Button, H1, Label, P, brand, fonts } from '../ui';

export function EventsScreen({ onOpen }: { onOpen: (eventId: string) => void }) {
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
    <View style={{ flex: 1, backgroundColor: brand.bg }}>
      <FlatList
        contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
        data={events}
        keyExtractor={(e) => e.event.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={brand.fg} colors={[brand.bg]} />}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 28 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Bolt size={22} />
              <Text style={{ color: brand.fg, fontFamily: fonts.medium, fontSize: 18, letterSpacing: 5 }}>lightning</Text>
            </View>
            <View style={{ marginTop: 18 }}>
              <H1 size={64}>events</H1>
            </View>
            {error && <P muted>{error}</P>}
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: brand.line }} />}
        ListEmptyComponent={!loading ? <P muted>no active events are linked to your registration yet.</P> : undefined}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => onOpen(item.event.id)}
            style={({ pressed }) => [{ paddingVertical: 20, paddingHorizontal: 4 }, pressed && { backgroundColor: brand.blue }]}
          >
            <P style={{ fontSize: 22, fontWeight: '500' }}>{item.event.name}</P>
            {item.event.venueName && <P muted>{item.event.venueName}</P>}
            <View style={{ marginTop: 8 }}>
              <Label>
                {item.checkIn ? `checked in${item.clan ? ` · ${item.clan.name}` : ''}` : item.checkInOpen ? 'check-in is open' : 'not checked in'}
              </Label>
            </View>
          </Pressable>
        )}
        ListFooterComponent={
          <View style={{ marginTop: 40, borderTopWidth: 1, borderTopColor: brand.line, paddingTop: 24 }}>
            <Button title="sign out" variant="secondary" onPress={signOut} />
          </View>
        }
      />
    </View>
  );
}

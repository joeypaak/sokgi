import { useCallback, useMemo, useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SessionList } from './platforms/SessionList';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { NavigationContainer, useFocusEffect } from '@react-navigation/native';
import {
  createNativeStackNavigator,
  type NativeStackScreenProps,
} from '@react-navigation/native-stack';
import { sessionSearchText } from '../../core/session';
import { importAudio } from './importAudio';
import { listRecordings, type Recording } from './library';
import { Recorder } from './Recorder';
import { SessionView } from './SessionView';
import {
  Action,
  Canvas,
  Glass,
  Icon,
  ScrollEdge,
  showError,
  useTheme,
  Wave,
  confirmDelete,
} from './ui';

export type Routes = {
  Library: undefined;
  Session: { session: Recording; transcribeOnOpen?: boolean };
};
const Stack = createNativeStackNavigator<Routes>();

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <NavigationContainer>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Library" component={LibraryScreen} />
            <Stack.Screen
              name="Session"
              component={SessionScreen}
              options={{ gestureDirection: 'horizontal' }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function LibraryScreen({ navigation }: NativeStackScreenProps<Routes, 'Library'>) {
  return (
    <Canvas>
      <Library
        open={(session, transcribeOnOpen) =>
          navigation.navigate('Session', { session, transcribeOnOpen })
        }
      />
    </Canvas>
  );
}
function SessionScreen(props: NativeStackScreenProps<Routes, 'Session'>) {
  return (
    <Canvas>
      <SessionView {...props} />
    </Canvas>
  );
}

function Library({ open }: { open: (session: Recording, transcribeOnOpen?: boolean) => void }) {
  const { color, styles: s } = useTheme();
  const [sessions, setSessions] = useState<Recording[]>([]);
  const [recording, setRecording] = useState(false);
  const [importing, setImporting] = useState(false);
  const [query, setQuery] = useState('');
  const refresh = useCallback(() => {
    try {
      setSessions(listRecordings());
    } catch (error) {
      showError(error);
    }
  }, []);
  useFocusEffect(refresh);
  async function pickAudio() {
    if (importing) return;
    Keyboard.dismiss();
    setImporting(true);
    try {
      const session = await importAudio();
      if (session) {
        setQuery('');
        refresh();
        open(session, true);
      }
    } catch (error) {
      showError(error);
    } finally {
      setImporting(false);
    }
  }

  const search = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      search
        ? sessions.filter((item) => sessionSearchText(item).toLowerCase().includes(search))
        : sessions,
    [sessions, search],
  );
  const openRow = useCallback(
    (item: Recording) => {
      Keyboard.dismiss();
      open(item);
    },
    [open],
  );
  const removeRow = useCallback((item: Recording) => confirmDelete(item, refresh), [refresh]);

  return (
    <SafeAreaView style={s.screen}>
      <View style={s.row}>
        <Text style={s.title}>Sokgi</Text>
        {!recording && (
          <Action
            icon="upload"
            label={importing ? 'Importing…' : 'Import audio'}
            disabled={importing}
            onPress={pickAudio}
          />
        )}
      </View>
      {!recording && (
        <>
          {sessions.length > 0 && (
            <Glass style={s.search}>
              <Icon name="search" tint={color.muted} />
              <TextInput
                style={[s.fill, { fontSize: 17, color: color.text, minHeight: 46 }]}
                value={query}
                onChangeText={setQuery}
                returnKeyType="search"
                placeholderTextColor={color.muted}
                accessibilityLabel="Search sessions"
                placeholder="Search sessions"
              />
              {!!query && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  hitSlop={10}
                  onPress={() => setQuery('')}
                >
                  <Icon name="clear" tint={color.muted} />
                </Pressable>
              )}
            </Glass>
          )}
          {visible.length ? (
            <View style={s.fill}>
              <SessionList sessions={visible} open={openRow} remove={removeRow} />
              <ScrollEdge />
            </View>
          ) : (
            <View style={[s.center, { paddingBottom: 106 }]}>
              {search ? (
                <Text style={s.heading}>No matching sessions</Text>
              ) : (
                <>
                  <Wave
                    samples={[
                      0, 0.1, 0.25, 0.4, 0.18, 0.1, 0.3, 0.7, 1, 0.66, 0.36, 0.14, 0.32, 0.56, 0.26,
                      0.12, 0.06, 0,
                    ]}
                  />
                  <Text style={s.heading}>Record or import audio</Text>
                  <Text style={[s.muted, { textAlign: 'center', maxWidth: 265 }]}>
                    Your audio and notes stay on this device.
                  </Text>
                </>
              )}
            </View>
          )}
        </>
      )}
      <Recorder
        disabled={importing}
        recording={recording}
        onChange={(value) => {
          Keyboard.dismiss();
          setRecording(value);
          if (!value) {
            setQuery('');
            refresh();
          }
        }}
      />
    </SafeAreaView>
  );
}

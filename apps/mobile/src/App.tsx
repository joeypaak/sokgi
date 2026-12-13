import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import DrawerLayout, {
  DrawerKeyboardDismissMode,
  type DrawerLayoutMethods,
  DrawerLockMode,
  DrawerState,
  DrawerType,
} from 'react-native-gesture-handler/ReanimatedDrawerLayout';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { sessionSearchText } from '@sokgi/shared/session';
import { importAudio } from './importAudio';
import { listRecordings, type Recording } from './library';
import { Logo } from './Logo';
import { SessionList } from './platforms/SessionList';
import { Recorder } from './Recorder';
import { SessionView } from './SessionView';
import {
  Action,
  Canvas,
  ThemeProvider,
  Glass,
  Icon,
  showError,
  useTheme,
  Wave,
  confirmDelete,
} from './ui';

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <Workspace />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Workspace() {
  const { color, styles: s } = useTheme();
  const { width } = useWindowDimensions();
  const drawer = useRef<DrawerLayoutMethods>(null);
  const [expanded, setExpanded] = useState(false);
  const [rounded, setRounded] = useState(false);
  const [sessions, setSessions] = useState<Recording[]>([]);
  const [active, setActive] = useState<Recording>();
  const [autoTranscribe, setAutoTranscribe] = useState(false);
  const [progress, setProgress] = useState('');
  const [recording, setRecording] = useState(false);
  const [importing, setImporting] = useState(false);
  const locked = recording || importing || !!progress;

  const refresh = useCallback(() => {
    try {
      const items = listRecordings();
      setSessions(items);
      return items;
    } catch (error) {
      showError(error);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const updateSession = useCallback((saved: Recording) => {
    setSessions((items) => items.map((item) => (item.id === saved.id ? saved : item)));
  }, []);

  const showSessions = useCallback(() => {
    Keyboard.dismiss();
    drawer.current?.openDrawer();
  }, []);

  const select = useCallback((item?: Recording) => {
    Keyboard.dismiss();
    setActive(item);
    setAutoTranscribe(false);
    drawer.current?.closeDrawer();
  }, []);

  const remove = useCallback(
    (item: Recording) => {
      confirmDelete(item, () => {
        if (item.id === active?.id) setActive(undefined);
        refresh();
      });
    },
    [active, refresh],
  );

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (expanded) drawer.current?.closeDrawer();
      else if (progress)
        Alert.alert(
          'Transcription in progress',
          'Cancel the transcription before leaving this session.',
        );
      else if (active) showSessions();
      else return false;
      return true;
    });
    return () => sub.remove();
  }, [active, expanded, progress, showSessions]);

  async function pickAudio() {
    if (locked) return;
    setImporting(true);
    try {
      const session = await importAudio();
      if (session) {
        refresh();
        setAutoTranscribe(true);
        setActive(session);
      }
    } catch (error) {
      showError(error);
    } finally {
      setImporting(false);
    }
  }

  return (
    <DrawerLayout
      ref={drawer}
      drawerType={DrawerType.BACK}
      drawerWidth={Math.min(390, Math.round(width * 0.82))}
      drawerBackgroundColor={color.canvas}
      drawerLockMode={locked ? DrawerLockMode.LOCKED_CLOSED : DrawerLockMode.UNLOCKED}
      keyboardDismissMode={DrawerKeyboardDismissMode.ON_DRAG}
      overlayColor="rgba(0,0,0,0.55)"
      contentContainerStyle={{ overflow: 'hidden', borderRadius: rounded ? 40 : 0 }}
      onDrawerStateChanged={(state, opening) => setRounded(state !== DrawerState.IDLE || opening)}
      onDrawerOpen={() => setExpanded(true)}
      onDrawerClose={() => setExpanded(false)}
      renderNavigationView={() => (
        <Sidebar sessions={sessions} expanded={expanded} select={select} remove={remove} />
      )}
    >
      <Canvas>
        {active ? (
          <SessionView
            key={active.id}
            session={active}
            transcribeOnOpen={autoTranscribe}
            progress={progress}
            setProgress={setProgress}
            sidebarOpen={expanded}
            showSessions={showSessions}
            onSaved={updateSession}
            onDeleted={() => {
              setActive(undefined);
              refresh();
              showSessions();
            }}
          />
        ) : (
          <SafeAreaView style={s.screen}>
            <View style={[s.row, { paddingVertical: 4 }]}>
              <Action
                icon="menu"
                iconOnly
                label="Sessions"
                disabled={locked}
                onPress={showSessions}
              />
              {!recording && (
                <Action
                  icon="importAudio"
                  iconOnly
                  label={importing ? 'Importing audio' : 'Import audio'}
                  disabled={importing}
                  onPress={pickAudio}
                />
              )}
            </View>
            {!recording && (
              <View style={[s.center, { paddingBottom: 96 }]}>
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
              </View>
            )}
            <Recorder
              disabled={importing || expanded}
              recording={recording}
              onChange={(value, savedUri) => {
                setRecording(value);
                if (!value) {
                  setAutoTranscribe(false);
                  setActive(refresh()?.find((item) => item.audioPath === savedUri));
                }
              }}
            />
          </SafeAreaView>
        )}
      </Canvas>
    </DrawerLayout>
  );
}

function Sidebar({
  sessions,
  expanded,
  select,
  remove,
}: {
  sessions: Recording[];
  expanded: boolean;
  select: (item?: Recording) => void;
  remove: (item: Recording) => void;
}) {
  const { color, styles: s } = useTheme();
  const [query, setQuery] = useState<string | null>(null);
  useEffect(() => {
    if (!expanded) setQuery(null);
  }, [expanded]);
  const search = query?.trim().toLowerCase();
  const visible = useMemo(
    () =>
      search
        ? sessions.filter((item) => sessionSearchText(item).toLowerCase().includes(search))
        : sessions,
    [sessions, search],
  );

  return (
    <SafeAreaView
      style={[s.screen, { backgroundColor: color.canvas }]}
      accessibilityElementsHidden={!expanded}
      importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
      pointerEvents={expanded ? 'auto' : 'none'}
    >
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {query === null ? (
          <View style={s.row}>
            <View accessible accessibilityRole="header" accessibilityLabel="Sokgi" style={s.brand}>
              <Logo />
              <Text style={s.brandName}>Sokgi</Text>
            </View>
            <Action icon="search" iconOnly label="Search sessions" onPress={() => setQuery('')} />
          </View>
        ) : (
          <Glass style={[s.search, { marginVertical: 6 }]}>
            <Icon name="search" tint={color.muted} />
            <TextInput
              autoFocus
              style={[s.fill, { fontSize: 17, color: color.text, minHeight: 46 }]}
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
              placeholderTextColor={color.muted}
              accessibilityLabel="Search sessions"
              placeholder="Search sessions"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={query ? 'Clear search' : 'Close search'}
              hitSlop={10}
              onPress={() => setQuery(query ? '' : null)}
            >
              <Icon name="clear" tint={color.muted} />
            </Pressable>
          </Glass>
        )}
        {visible.length ? (
          <View style={s.fill}>
            <SessionList sessions={visible} open={select} remove={remove} />
            <LinearGradient
              pointerEvents="none"
              colors={[color.canvas + '00', color.canvas]}
              style={{ position: 'absolute', left: -20, right: -20, bottom: 0, height: 14 }}
            />
          </View>
        ) : (
          <View style={s.center}>
            <Text style={s.muted}>{search ? 'No matching sessions' : 'No sessions yet'}</Text>
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => select()}
          style={({ pressed }) => [
            s.action,
            {
              alignSelf: 'flex-end',
              marginVertical: 12,
              backgroundColor: color.text,
              borderRadius: 28,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Icon name="plus" tint={color.canvas} />
          <Text style={[s.link, { color: color.canvas }]}>New session</Text>
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  AppState,
  Platform,
  KeyboardAvoidingView,
  Pressable,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { shareAsync } from 'expo-sharing';
import { formatTimestamp } from '@sokgi/shared/session';
import { transcriptText } from '@sokgi/shared/transcript';
import { saveRecording, type Recording } from './library';
import { expoGo, modelReady, transcribe } from './transcription';
import { SafeAreaView } from 'react-native-safe-area-context';
import Slider from '@react-native-community/slider';
import { Action, Glass, ScrollEdge, confirmDelete, showError, useTheme } from './ui';

export function SessionView({
  session,
  transcribeOnOpen,
  progress,
  setProgress,
  sidebarOpen,
  showSessions,
  onSaved,
  onDeleted,
}: {
  session: Recording;
  transcribeOnOpen: boolean;
  progress: string;
  setProgress: (progress: string) => void;
  sidebarOpen: boolean;
  showSessions: () => void;
  onSaved: (session: Recording) => void;
  onDeleted: () => void;
}) {
  const { styles: s, color } = useTheme();
  const scrollY = useRef(new Animated.Value(0)).current;
  const [barHeight, setBarHeight] = useState(54);
  const [titleHeight, setTitleHeight] = useState(42);
  const titleOpacity = scrollY.interpolate({
    inputRange: [titleHeight, titleHeight + 24],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const deleted = useRef(false);
  const [draft, setDraft] = useState(session);
  const controller = useRef<AbortController | null>(null);
  const player = useAudioPlayer(session.audioPath);
  const status = useAudioPlayerStatus(player);
  const busy = !!progress;
  useEffect(() => {
    if (sidebarOpen) player.pause();
  }, [sidebarOpen, player]);

  const saved = useRef(session);
  useEffect(() => {
    if (draft === saved.current) return;
    const persist = () => {
      if (deleted.current || draft === saved.current) return;
      try {
        const updated = { ...draft, title: draft.title.trim() || session.title };
        saveRecording(updated);
        saved.current = draft;
        onSaved(updated);
      } catch (error) {
        showError(error);
      }
    };
    if (sidebarOpen) {
      persist();
      return;
    }
    const timer = setTimeout(persist, 600);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') persist();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [draft, session, sidebarOpen, onSaved]);

  async function play(at?: number) {
    if (status.playing && at == null) {
      player.pause();
      return;
    }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (at != null || status.didJustFinish || status.currentTime >= status.duration) {
      await player.seekTo(at ?? 0);
    }
    player.play();
  }

  async function runTranscription() {
    if (controller.current) return;
    const task = new AbortController();
    controller.current = task;
    setProgress('Starting…');
    try {
      const segments = await transcribe(session, setProgress, task.signal);
      if (!segments.length) {
        Alert.alert('No speech detected', 'Try a recording with clearer speech.');
        return;
      }
      setDraft((current) => ({ ...current, segments }));
    } catch (error) {
      if (!task.signal.aborted) showError(error);
    } finally {
      controller.current = null;
      setProgress('');
    }
  }

  function requestTranscription() {
    if (expoGo) {
      Alert.alert(
        'Native build required',
        'Install the Sokgi native app to transcribe offline. Expo Go supports importing, recording, playback and notes.',
      );
    } else if (modelReady()) {
      void runTranscription();
    } else {
      Alert.alert(
        'Download Cohere Transcribe 2 Nano?',
        'One-time 529 MB download including Silero speech detection. Transcription runs on this device.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Download', onPress: runTranscription },
        ],
      );
    }
  }

  const autoStarted = useRef(false);
  useEffect(() => {
    if (!transcribeOnOpen || autoStarted.current) return;
    autoStarted.current = true;
    requestTranscription();
  }, [transcribeOnOpen]);

  function remove() {
    confirmDelete(
      session,
      () => {
        deleted.current = true;
        onDeleted();
      },
      () => player.pause(),
    );
  }

  return (
    <SafeAreaView style={s.fill}>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.ScrollView
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
            useNativeDriver: true,
          })}
          scrollEventThrottle={16}
          scrollIndicatorInsets={{ top: barHeight }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            s.gutter,
            { gap: 14, paddingTop: barHeight + 8, paddingBottom: 32 },
          ]}
        >
          <TextInput
            style={s.title}
            onLayout={({ nativeEvent }) => setTitleHeight(nativeEvent.layout.height)}
            accessibilityLabel="Session title"
            value={draft.title}
            editable={!busy}
            onChangeText={(title) => setDraft({ ...draft, title })}
          />
          <Glass style={s.player} radius={26}>
            <View style={s.row}>
              <Action
                icon={status.playing ? 'pause' : 'play'}
                iconOnly
                plain
                label={status.playing ? 'Pause' : 'Play'}
                disabled={!status.isLoaded}
                onPress={() => {
                  void play().catch(showError);
                }}
              />
              <Text style={s.time}>
                {formatTimestamp(status.currentTime)} /{' '}
                {formatTimestamp(status.duration || session.durationSec)}
              </Text>
              <Action
                icon="share"
                iconOnly
                plain
                label="Share audio"
                onPress={() => {
                  void shareAsync(session.audioPath, {
                    ...(session.kind === 'live'
                      ? { mimeType: 'audio/wav', UTI: 'com.microsoft.waveform-audio' }
                      : {}),
                  }).catch(showError);
                }}
              />
            </View>
            <Slider
              accessibilityLabel="Playback position"
              minimumValue={0}
              maximumValue={status.duration || session.durationSec}
              value={status.currentTime}
              disabled={!status.isLoaded}
              minimumTrackTintColor={color.ice}
              maximumTrackTintColor={color.edge}
              onSlidingComplete={(value) => {
                void player.seekTo(value).catch(showError);
              }}
            />
          </Glass>
          <Text style={s.heading}>Notes</Text>
          <TextInput
            value={draft.notes}
            onChangeText={(notes) => setDraft({ ...draft, notes })}
            editable={!busy}
            multiline
            placeholder="Add a note…"
            accessibilityLabel="Notes"
            placeholderTextColor={color.muted}
            style={[s.input, { minHeight: 96, textAlignVertical: 'top' }]}
          />
          <View style={s.row}>
            <Text style={s.heading}>Transcript</Text>
            {draft.segments.length > 0 && (
              <Action
                icon="share"
                label="Share"
                onPress={() => {
                  void Share.share({ message: transcriptText(draft, true) }).catch(showError);
                }}
              />
            )}
          </View>
          {busy ? (
            <View style={s.row}>
              <Text style={s.muted}>{progress}</Text>
              <Action label="Cancel" onPress={() => controller.current?.abort()} />
            </View>
          ) : (
            <Action
              icon="transcript"
              label={draft.segments.length ? 'Transcribe again' : 'Transcribe on device'}
              onPress={requestTranscription}
            />
          )}
          {draft.segments.map((segment) => (
            <Pressable
              key={segment.id}
              accessibilityRole="button"
              accessibilityHint="Play from this timestamp"
              onPress={() => {
                void play(segment.timestampSec).catch(showError);
              }}
            >
              <Text style={s.time}>{formatTimestamp(segment.timestampSec)}</Text>
              <Text style={s.body}>{segment.text}</Text>
            </Pressable>
          ))}
        </Animated.ScrollView>
        <ScrollEdge barHeight={barHeight} />
        <View
          pointerEvents="box-none"
          style={[s.toolbar, s.gutter]}
          onLayout={({ nativeEvent }) => setBarHeight(nativeEvent.layout.height)}
        >
          <Action icon="menu" iconOnly label="Sessions" disabled={busy} onPress={showSessions} />
          <Animated.Text
            pointerEvents="none"
            accessible={false}
            numberOfLines={1}
            style={[s.compactTitle, { opacity: titleOpacity }]}
          >
            {draft.title || session.title}
          </Animated.Text>
          <Action
            icon={draft.pinned ? 'unpin' : 'pin'}
            iconOnly
            label={draft.pinned ? 'Unpin session' : 'Pin session'}
            disabled={busy}
            onPress={() => setDraft({ ...draft, pinned: !draft.pinned })}
          />
          <Action icon="trash" iconOnly label="Delete" disabled={busy} danger onPress={remove} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Pressable, Text, View } from 'react-native';
import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';
import { formatTimestamp } from '@sokgi/shared/session';
import { newRecordingUri, sampleRate } from './library';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass, showError, useTheme, Wave } from './ui';

interface Props {
  disabled: boolean;
  recording: boolean;
  onChange: (active: boolean, savedUri?: string) => void;
}

export function Recorder({ disabled, recording, onChange }: Props) {
  const { styles: s, color } = useTheme();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [seconds, setSeconds] = useState(0);
  const [samples, setSamples] = useState<number[]>(Array(28).fill(0));
  const recordingUri = useRef<string | undefined>(undefined);
  const frames = useRef(0);
  const last = useRef(0);
  const { stream } = useAudioStream({
    sampleRate,
    channels: 1,
    encoding: 'int16',
    onBuffer({ data }) {
      frames.current += data.byteLength / 2;
      const timestamp = frames.current / sampleRate;
      if (timestamp - last.current < 0.08) return;
      last.current = timestamp;
      const pcm = new Int16Array(data);
      let peak = 0;
      for (const value of pcm) peak = Math.max(peak, Math.abs(value));
      setSamples((prev) => [...prev.slice(1), Math.sqrt(peak / 32768)]);
      setSeconds(Math.floor(timestamp));
    },
  });

  async function start() {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Microphone access needed', 'Allow microphone access to record a session.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Settings',
          onPress: () => {
            void Linking.openSettings();
          },
        },
      ]);
      return;
    }
    frames.current = 0;
    last.current = 0;
    setSeconds(0);
    setSamples(Array(28).fill(0));
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await stream.start();
    if (stream.sampleRate !== sampleRate || stream.channels !== 1) {
      throw new Error('This microphone does not support mono 16 kHz audio.');
    }
    recordingUri.current = newRecordingUri();
    await stream.startFileRecordingAsync({ uri: recordingUri.current, format: 'wav' });
    onChange(true);
  }

  async function toggle() {
    if (pending.current) return;
    let savedUri: string | undefined;
    pending.current = true;
    setBusy(true);
    try {
      try {
        if (recording) {
          const result = await stream.stopFileRecordingAsync();
          if (result.size <= 44) throw new Error('No audio captured. Try a longer recording.');
          savedUri = recordingUri.current;
        } else {
          await start();
          if (stream.isStreaming && AppState.currentState !== 'background') return;
        }
      } catch (error) {
        showError(error);
      }
      stream.stop();
      onChange(false, savedUri);
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    } catch (error) {
      showError(error);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!recording || busy) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') void toggle();
    });
    return () => sub.remove();
  }, [recording, busy, stream]);

  return (
    <>
      {recording && (
        <View style={[s.center, { paddingBottom: 96 }]}>
          <Text style={s.heading}>Recording</Text>
          <Text style={s.clock}>{formatTimestamp(seconds)}</Text>
          <Wave samples={samples} />
          <Text style={[s.muted, { textAlign: 'center' }]}>
            Leaving Sokgi stops and saves the session.
          </Text>
        </View>
      )}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          bottom: insets.bottom + 14,
          alignItems: 'center',
        }}
      >
        <Pressable
          disabled={busy || disabled}
          accessibilityRole="button"
          onPress={toggle}
          accessibilityLabel={recording ? 'Stop and save' : 'Record session'}
          style={({ pressed }) => ({
            opacity: busy || disabled ? 0.55 : 1,
            transform: [{ scale: pressed ? 0.97 : 1 }],
          })}
        >
          <Glass interactive radius={34} style={s.recordButton}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                borderWidth: 2,
                borderColor: color.red,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View
                style={{
                  width: recording ? 17 : 28,
                  height: recording ? 17 : 28,
                  borderRadius: recording ? 4 : 14,
                  backgroundColor: color.red,
                }}
              />
            </View>
          </Glass>
        </Pressable>
      </View>
    </>
  );
}

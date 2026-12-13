import { deleteRecording, type Recording } from './library';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useColorScheme,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import * as SystemUI from 'expo-system-ui';
import { SymbolView } from 'expo-symbols';

const light = {
  canvas: '#F6F8FC',
  horizon: '#C7DFEF',
  text: '#142234',
  muted: '#526275',
  panel: '#FFFFFFC0',
  edge: '#53698444',
  ice: '#07678D',
  red: '#C92F39',
  solid: '#F9FBFF',
};
const dark = {
  canvas: '#131C29',
  horizon: '#243F54',
  text: '#F2F7FF',
  muted: '#BBCADC',
  panel: '#FFFFFF0E',
  edge: '#C3DFFF40',
  ice: '#80D6FB',
  red: '#FF8587',
  solid: '#29394B',
};

function makeTheme(color: typeof light) {
  const styles = StyleSheet.create({
    screen: { flex: 1, paddingHorizontal: 20 },
    gutter: { paddingHorizontal: 20 },
    toolbar: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 4,
    },
    compactTitle: {
      flex: 1,
      color: color.text,
      fontSize: 17,
      fontWeight: '600',
      textAlign: 'center',
    },
    fill: { flex: 1 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      flexWrap: 'wrap',
    },
    brand: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 14 },
    brandName: { color: color.text, fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
    title: {
      color: color.text,
      fontSize: 34,
      fontWeight: '700',
      letterSpacing: -1,
      marginVertical: 14,
    },
    heading: { fontSize: 19, color: color.text, fontWeight: '600', letterSpacing: -0.35 },
    body: { color: color.text, fontSize: 17, lineHeight: 26 },
    muted: { color: color.muted, fontSize: 15, lineHeight: 22 },
    link: { fontSize: 16, fontWeight: '600', color: color.ice },
    action: {
      minHeight: 46,
      minWidth: 46,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      justifyContent: 'center',
    },
    input: {
      color: color.text,
      fontSize: 17,
      backgroundColor: color.panel,
      borderRadius: 18,
      padding: 16,
    },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      minHeight: 48,
    },
    listItem: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      paddingHorizontal: 4,
    },
    section: {
      color: color.muted,
      fontWeight: '600',
      fontSize: 16,
      marginTop: 20,
      marginBottom: 10,
      marginLeft: 4,
    },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
    wave: { height: 92, flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 10 },
    clock: {
      fontSize: 56,
      color: color.text,
      fontVariant: ['tabular-nums'],
      fontWeight: '300',
      letterSpacing: -2,
    },
    time: { color: color.muted, fontSize: 15, fontVariant: ['tabular-nums'] },
    recordButton: {
      width: 68,
      height: 68,
      alignItems: 'center',
      justifyContent: 'center',
    },
    player: { paddingHorizontal: 18, paddingVertical: 14, gap: 8 },
  });
  return { color, styles, isDark: color === dark };
}

const themes = { light: makeTheme(light), dark: makeTheme(dark) };
const MaterialContext = createContext({ ...themes.light, opaque: false });
export const useTheme = () => useContext(MaterialContext);
const nativeGlass =
  Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useColorScheme() === 'dark' ? themes.dark : themes.light;
  const [opaque, setOpaque] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    void AccessibilityInfo.isReduceTransparencyEnabled().then(setOpaque);
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setOpaque);
    return () => sub.remove();
  }, []);
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.color.canvas);
  }, [theme]);
  return (
    <MaterialContext.Provider value={{ ...theme, opaque }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
      {children}
    </MaterialContext.Provider>
  );
}

export function Canvas({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <LinearGradient
      colors={[theme.color.canvas, theme.color.canvas, theme.color.horizon]}
      locations={[0, 0.42, 1]}
      style={{ flex: 1 }}
    >
      {children}
    </LinearGradient>
  );
}

// Let scrolling text disappear gradually without intercepting taps or gestures.
export function ScrollEdge({ barHeight = 0 }: { barHeight?: number }) {
  const { color } = useTheme();
  const height = barHeight + (barHeight ? 24 : 14);
  const start = (barHeight * 0.6) / height;
  return (
    <LinearGradient
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, height }}
      colors={[color.canvas, color.canvas, color.canvas + 'CC', color.canvas + '00']}
      locations={[0, start, start + (1 - start) * 0.48, 1]}
    />
  );
}

export function Glass({
  children,
  style,
  radius = 32,
  interactive = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  interactive?: boolean;
}) {
  const { color, isDark, opaque } = useTheme();
  const shape = { borderRadius: radius, overflow: 'visible' as const };
  if (nativeGlass && !opaque) {
    return (
      <GlassView glassEffectStyle="regular" isInteractive={interactive} style={[shape, style]}>
        {children}
      </GlassView>
    );
  }
  return (
    <View
      style={[
        shape,
        {
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: isDark ? '#FFFFFF44' : '#FFFFFFED',
          backgroundColor: opaque
            ? color.solid
            : Platform.OS === 'android'
              ? isDark
                ? '#293D52EF'
                : '#FFFFFFE6'
              : 'transparent',
          boxShadow: '0 3px 12px rgba(17,42,70,0.10)',
        },
        style,
      ]}
    >
      {!opaque && Platform.OS === 'ios' && (
        <BlurView
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
          tint="systemMaterial"
          intensity={85}
        />
      )}
      {children}
    </View>
  );
}

const icons = {
  importAudio: { ios: 'square.and.arrow.down', android: 'file_download' },
  menu: { ios: 'line.3.horizontal', android: 'menu' },
  up: { ios: 'chevron.up', android: 'expand_less' },
  down: { ios: 'chevron.down', android: 'expand_more' },
  plus: { ios: 'plus', android: 'add' },
  pin: { ios: 'pin', android: 'push_pin' },
  unpin: { ios: 'pin.slash', android: 'keep_off' },
  audio: { ios: 'waveform', android: 'graphic_eq' },
  trash: { ios: 'trash', android: 'delete' },
  share: { ios: 'square.and.arrow.up', android: 'share' },
  play: { ios: 'play.fill', android: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause' },
  search: { ios: 'magnifyingglass', android: 'search' },
  clear: { ios: 'xmark.circle.fill', android: 'cancel' },
  transcript: { ios: 'text.bubble', android: 'subtitles' },
} as const;

export function Icon({
  name,
  tint,
  size = 20,
}: {
  name: keyof typeof icons;
  tint?: string;
  size?: number;
}) {
  const { color } = useTheme();
  return (
    <SymbolView name={icons[name]} size={size} tintColor={tint ?? color.text} weight="medium" />
  );
}

export function showError(error: unknown) {
  Alert.alert('Sokgi', error instanceof Error ? error.message : String(error));
}

type ActionProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  icon?: keyof typeof icons;
  iconOnly?: boolean;
  plain?: boolean;
};
export function Action({ label, onPress, disabled, danger, icon, iconOnly, plain }: ActionProps) {
  const { color, styles: s } = useTheme();
  const Surface = plain ? View : Glass;
  const tint = danger ? color.red : iconOnly ? color.text : color.ice;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed || disabled ? 0.5 : 1 })}
    >
      <Surface
        {...(plain ? {} : { interactive: true })}
        style={[s.action, iconOnly && { paddingHorizontal: 0 }]}
      >
        {icon && <Icon name={icon} tint={tint} />}
        {!iconOnly && <Text style={[s.link, { color: tint }]}>{label}</Text>}
      </Surface>
    </Pressable>
  );
}

export function Wave({ samples }: { samples: number[] }) {
  const { color, styles: s } = useTheme();
  return (
    <View style={s.wave} accessible={false}>
      {samples.map((value, i) => (
        <View
          key={i}
          style={{
            width: 4,
            height: 4 + 84 * value,
            borderRadius: 2,
            backgroundColor: color.ice,
            opacity: 0.35 + 0.65 * value,
          }}
        />
      ))}
    </View>
  );
}

export function confirmDelete(
  session: Recording,
  onDeleted: () => void,
  beforeDelete?: () => void,
) {
  Alert.alert(
    'Delete session?',
    `“${session.title}” and its audio, transcript and notes will be permanently deleted.`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          try {
            beforeDelete?.();
            deleteRecording(session);
            onDeleted();
          } catch (error) {
            showError(error);
          }
        },
      },
    ],
  );
}

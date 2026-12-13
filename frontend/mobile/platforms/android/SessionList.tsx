import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useEffect, useRef } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { formatTimestamp } from '../../../../core/session';
import type { Recording } from '../../library';
import { Icon, useTheme } from '../../ui';
import { preview, type SessionListProps } from '../listRows';

export function SessionList({ sessions, open, remove }: SessionListProps) {
  const revealed = useRef<SwipeableMethods | null>(null);
  useEffect(() => {
    revealed.current?.close();
    revealed.current = null;
  }, [sessions]);
  return (
    <FlatList
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 106 }}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      onScrollBeginDrag={() => revealed.current?.close()}
      data={sessions}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <SessionRow item={item} open={open} onDelete={remove} revealed={revealed} />
      )}
    />
  );
}

function SessionRow({
  item,
  open,
  onDelete,
  revealed,
}: {
  item: Recording;
  open: (session: Recording) => void;
  onDelete: (session: Recording) => void;
  revealed: React.RefObject<SwipeableMethods | null>;
}) {
  const { color, styles: s } = useTheme();
  const row = useRef<SwipeableMethods>(null);
  useEffect(() => {
    const handle = row.current;
    return () => {
      if (revealed.current === handle) revealed.current = null;
    };
  }, [revealed]);
  function remove() {
    row.current?.close();
    onDelete(item);
  }
  return (
    <Swipeable
      ref={row}
      overshootRight={false}
      rightThreshold={38}
      onSwipeableWillOpen={() => {
        if (revealed.current !== row.current) revealed.current?.close();
        revealed.current = row.current;
      }}
      onSwipeableClose={() => {
        if (revealed.current === row.current) revealed.current = null;
      }}
      renderRightActions={(progress) => <DeleteAction progress={progress} remove={remove} />}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityActions={[{ name: 'delete', label: 'Delete session' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'delete') remove();
        }}
        style={({ pressed }) => [s.listItem, pressed && { opacity: 0.55 }]}
        onPress={() => {
          if (revealed.current) {
            revealed.current.close();
            return;
          }
          open(item);
        }}
      >
        <View style={s.row}>
          <Text style={[s.heading, s.fill]} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={s.time}>{formatTimestamp(item.durationSec)}</Text>
          <Icon name="next" tint={color.muted} size={14} />
        </View>
        <Text style={s.muted} numberOfLines={2}>
          {preview(item)}
        </Text>
      </Pressable>
    </Swipeable>
  );
}

function DeleteAction({ progress, remove }: { progress: SharedValue<number>; remove: () => void }) {
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: 84 * (1 - progress.value) }],
  }));
  return (
    <Animated.View style={slide}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Delete"
        onPress={remove}
        style={{
          backgroundColor: '#C72836',
          width: 84,
          flex: 1,
          borderRadius: 18,
          marginVertical: 5,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="trash" tint="#fff" />
      </Pressable>
    </Animated.View>
  );
}

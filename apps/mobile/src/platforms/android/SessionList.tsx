import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useEffect, useRef } from 'react';
import { FlatList, Pressable, Text } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import type { Recording } from '../../library';
import { Icon, useTheme } from '../../ui';
import { useListRows, type SessionListProps } from '../listRows';

export function SessionList({ sessions, open, remove }: SessionListProps) {
  const { color, styles: s } = useTheme();
  const rows = useListRows(sessions);
  const revealed = useRef<SwipeableMethods | null>(null);
  useEffect(() => {
    revealed.current?.close();
    revealed.current = null;
  }, [rows]);
  return (
    <FlatList
      style={{ flex: 1 }}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      onScrollBeginDrag={() => revealed.current?.close()}
      data={rows}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) =>
        'heading' in item ? (
          item.toggle ? (
            <Pressable
              style={s.row}
              accessibilityRole="button"
              accessibilityState={{ expanded: !item.collapsed }}
              onPress={item.toggle}
            >
              <Text style={s.section}>{item.heading}</Text>
              <Icon name={item.collapsed ? 'down' : 'up'} tint={color.muted} size={18} />
            </Pressable>
          ) : (
            <Text accessibilityRole="header" style={s.section}>
              {item.heading}
            </Text>
          )
        ) : (
          <SessionRow item={item} open={open} onDelete={remove} revealed={revealed} />
        )
      }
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
        <Icon name={item.pinned ? 'pin' : 'audio'} tint={item.pinned ? color.ice : color.muted} />
        <Text style={[s.heading, s.fill, { fontSize: 17 }]} numberOfLines={1}>
          {item.title}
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

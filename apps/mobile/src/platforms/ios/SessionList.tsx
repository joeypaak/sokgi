import { useCallback } from 'react';
import { Button, Host, HStack, Image, List, Spacer, SwipeActions, Text } from '@expo/ui/swift-ui';
import {
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  labelStyle,
  lineLimit,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  listStyle,
  scrollContentBackground,
  scrollDismissesKeyboard,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useTheme } from '../../ui';
import { useListRows, type ListRow, type SessionListProps } from '../listRows';

const keyExtractor = (row: ListRow) => row.id;
const rowStyle = [
  listRowBackground('transparent'),
  listRowSeparator('hidden'),
  listRowInsets({ top: 14, bottom: 14, leading: 24, trailing: 24 }),
];

export function SessionList({ sessions, open, remove }: SessionListProps) {
  const { color } = useTheme();
  const rows = useListRows(sessions);
  const renderRow = useCallback(
    ({ item }: { item: ListRow }) => {
      if ('heading' in item) {
        const label = (
          <Text
            modifiers={[
              font({ textStyle: 'subheadline', weight: 'semibold' }),
              foregroundStyle(color.muted),
            ]}
          >
            {item.heading}
          </Text>
        );
        return item.toggle ? (
          <Button onPress={item.toggle} modifiers={[...rowStyle, buttonStyle('plain')]}>
            <HStack modifiers={[contentShape(shapes.rectangle())]}>
              {label}
              <Spacer />
              <Image
                systemName={item.collapsed ? 'chevron.down' : 'chevron.up'}
                size={13}
                color={color.muted}
              />
            </HStack>
          </Button>
        ) : (
          <HStack modifiers={rowStyle}>
            {label}
            <Spacer />
          </HStack>
        );
      }
      return (
        <SwipeActions modifiers={rowStyle}>
          <Button onPress={() => open(item)} modifiers={[buttonStyle('plain')]}>
            <HStack spacing={14} modifiers={[contentShape(shapes.rectangle())]}>
              <Image
                systemName={item.pinned ? 'pin' : 'waveform'}
                size={20}
                color={item.pinned ? color.ice : color.muted}
              />
              <Text
                modifiers={[
                  font({ textStyle: 'headline' }),
                  foregroundStyle(color.text),
                  lineLimit(1),
                ]}
              >
                {item.title}
              </Text>
              <Spacer minLength={0} />
            </HStack>
          </Button>
          <SwipeActions.Actions edge="trailing" allowsFullSwipe>
            {/* A destructive role makes SwiftUI remove the row before confirmation. */}
            <Button
              label="Delete"
              systemImage="trash"
              modifiers={[labelStyle('iconOnly'), tint('#D32F3C')]}
              onPress={() => remove(item)}
            />
          </SwipeActions.Actions>
        </SwipeActions>
      );
    },
    [color, open, remove],
  );

  return (
    <Host style={{ flex: 1, marginHorizontal: -20 }} ignoreSafeArea="container">
      <List
        modifiers={[
          listStyle('plain'),
          scrollContentBackground('hidden'),
          scrollDismissesKeyboard('interactively'),
        ]}
      >
        <List.ForEach data={rows} keyExtractor={keyExtractor} estimatedItemSize={50}>
          {renderRow}
        </List.ForEach>
      </List>
    </Host>
  );
}

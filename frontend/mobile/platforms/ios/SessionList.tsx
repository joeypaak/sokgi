import { useCallback } from 'react';
import {
  Button,
  Host,
  HStack,
  Image,
  List,
  Spacer,
  SwipeActions,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  labelStyle,
  layoutPriority,
  lineLimit,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  listStyle,
  monospacedDigit,
  scrollContentBackground,
  scrollDismissesKeyboard,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { formatTimestamp } from '../../../../core/session';
import type { Recording } from '../../library';
import { useTheme } from '../../ui';
import { preview, type SessionListProps } from '../listRows';

const keyExtractor = (session: Recording) => session.id;

export function SessionList({ sessions, open, remove }: SessionListProps) {
  const { color } = useTheme();
  const renderRow = useCallback(
    ({ item }: { item: Recording }) => (
      <SwipeActions
        modifiers={[
          listRowBackground('transparent'),
          listRowInsets({ top: 14, bottom: 14, leading: 20, trailing: 20 }),
        ]}
      >
        <Button onPress={() => open(item)} modifiers={[buttonStyle('plain')]}>
          <VStack alignment="leading" spacing={6} modifiers={[contentShape(shapes.rectangle())]}>
            <HStack spacing={10}>
              <Text modifiers={[font({ textStyle: 'headline' }), lineLimit(2)]}>{item.title}</Text>
              <Spacer minLength={0} />
              <Text
                modifiers={[
                  font({ textStyle: 'subheadline' }),
                  monospacedDigit(),
                  foregroundStyle(color.muted),
                  lineLimit(1),
                  layoutPriority(1),
                ]}
              >
                {formatTimestamp(item.durationSec)}
              </Text>
              <Image systemName="chevron.right" size={13} color={color.muted} />
            </HStack>
            <Text
              modifiers={[
                font({ textStyle: 'subheadline' }),
                foregroundStyle(color.muted),
                lineLimit(2),
              ]}
            >
              {preview(item)}
            </Text>
          </VStack>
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
    ),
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
        <List.ForEach data={sessions} keyExtractor={keyExtractor} estimatedItemSize={84}>
          {renderRow}
        </List.ForEach>
        {/* Room to scroll the final row above the floating recorder. */}
        <Spacer
          modifiers={[
            frame({ height: 106 }),
            listRowSeparator('hidden'),
            listRowBackground('transparent'),
          ]}
        />
      </List>
    </Host>
  );
}

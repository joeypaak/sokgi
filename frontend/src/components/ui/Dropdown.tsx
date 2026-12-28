import type { ReactNode } from 'react';
import { Select } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { usePopup } from '../../lib/popups';

export interface DropdownProps<T extends string> {
  value: T;
  /** What the button says, if the value may be missing from the choices. */
  valueText?: string;
  choices: { value: T; text: string; icon?: ReactNode; trailing?: ReactNode; tone?: string }[];
  onChange: (value: T) => void;
  /** In px. Without it, the button is as wide as what it is in. */
  width?: number;
  /** What a screen reader calls it. */
  label?: string;
  /** Shown while the mouse rests on the button. */
  title?: string;
}

/** A button that opens a list to choose from. */
export function Dropdown<T extends string>({ value, valueText, choices, onChange, width, label, title }: DropdownProps<T>) {
  const [open, setOpen] = usePopup({ layer: 'list' });
  const text = valueText ?? choices.find((c) => c.value === value)?.text ?? '';

  return (
    <Select.Root
      open={open}
      onOpenChange={(next) => setOpen(next)}
      modal={false}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next as T);
      }}
    >
      <Select.Trigger
        className="ui-select-trigger"
        style={width ? { width, flexShrink: 0 } : undefined}
        aria-label={label && `${label}: ${text}`}
        title={title}
      >
        <Select.Value>{text}</Select.Value>
        <Select.Icon>
          <ChevronDown size={width ? 14 : 13} strokeWidth={1.7} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={false} sideOffset={4} className="ui-positioner">
          <Select.Popup className="ui-popup ui-select-popup">
            {choices.map((choice) => (
              <Select.Item key={choice.value} value={choice.value} className="ui-menu-item" data-engine={choice.tone}>
                {choice.icon}
                <Select.ItemText>{choice.text}</Select.ItemText>
                <Select.ItemIndicator className="ui-check">
                  <Check size={13} strokeWidth={1.9} />
                </Select.ItemIndicator>
                {choice.trailing}
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

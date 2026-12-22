import { NumberField } from '@base-ui/react/number-field';
import { Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { t } from '../../i18n';

interface NumberInputProps {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  label: string;
}

/**
 * A number you can type, or change with the buttons and the up and down arrow
 * keys. `onChange` runs when you are done: after Enter, on leaving the field,
 * or on letting go of a button. So the 1 of 18 never counts as a size of 1.
 */
export function NumberInput({ value, onChange, min, max, step, label }: NumberInputProps) {
  const [draft, setDraft] = useState<number | null>(value);
  useEffect(() => setDraft(value), [value]);

  return (
    <NumberField.Root
      value={draft}
      onValueChange={setDraft}
      onValueCommitted={(next) => {
        if (next === null) setDraft(value); // left empty: bring the number back
        else onChange(next);
      }}
      min={min}
      max={max}
      step={step}
      snapOnStep
      format={{ maximumFractionDigits: 1 }}
    >
      <NumberField.Group className="number-field">
        <NumberField.Decrement className="number-field-btn" aria-label={t('Decrease')}>
          <Minus size={13} strokeWidth={1.8} />
        </NumberField.Decrement>
        <NumberField.Input
          className="number-field-input"
          aria-label={label}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        <NumberField.Increment className="number-field-btn" aria-label={t('Increase')}>
          <Plus size={13} strokeWidth={1.8} />
        </NumberField.Increment>
      </NumberField.Group>
    </NumberField.Root>
  );
}

import { Switch } from '@base-ui/react/switch';
import { useEffect, useRef } from 'react';
import { draggable } from '../../lib/drag';

const TRAVEL = 16; // px the knob moves between off and on; the same as in app.css

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

/** An on/off switch. Click it, or drag the knob. */
export function Toggle({ checked, onChange, label }: ToggleProps) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current!;
    const knob = root.querySelector<HTMLElement>('.toggle-knob')!;
    return draggable(root, () => {
      const isOn = root.hasAttribute('data-checked');
      const start = isOn ? TRAVEL : 0;
      const at = (dx: number) => Math.min(TRAVEL, Math.max(0, start + dx));
      return {
        move: (dx) => {
          knob.style.transition = 'none'; // follow the pointer, don't trail it
          knob.style.transform = `translateX(${at(dx)}px)`;
        },
        end: (dx) => {
          const turnOn = dx === null ? isOn : at(dx) > TRAVEL / 2;
          if (turnOn !== isOn) root.click();
          // Once React has updated the switch, give the knob back to the
          // stylesheet. It moves on from where it was let go.
          requestAnimationFrame(() => {
            knob.style.transition = '';
            knob.style.transform = '';
          });
        },
      };
    });
  }, []);

  return (
    <Switch.Root
      ref={ref}
      checked={checked}
      onCheckedChange={(next) => onChange(next)}
      className="toggle-switch"
      aria-label={label}
    >
      <Switch.Thumb className="toggle-knob" />
    </Switch.Root>
  );
}

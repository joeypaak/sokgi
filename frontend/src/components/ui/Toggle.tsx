import { Switch } from '@base-ui/react/switch';
import { useEffect, useRef } from 'react';
import { draggable } from '../../lib/drag';
import { Jelly, jellyShape } from '../../lib/jelly';
import { reducedMotion } from '../../lib/motion';

// In px. The first two are the same as in app.css.
const TRAVEL = 16; // how far the knob moves between off and on
const SIZE = 14; // the knob's width
const STRETCH = 6; // how far it may stretch while dragged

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

    const draw = (x: number, stretch: number) => {
      const walls = { min: 0, max: TRAVEL + SIZE };
      const inside = Math.min(TRAVEL, Math.max(0, x));
      const shape = jellyShape(inside, SIZE, stretch, walls);
      knob.style.transition = 'none'; // follow the pointer, don't trail it
      knob.style.width = `${shape.width}px`;
      knob.style.transform = `translateX(${shape.left}px) scaleY(${shape.height})`;
    };
    // Give the knob back to the stylesheet.
    const release = () => {
      knob.style.transition = knob.style.width = knob.style.transform = '';
    };
    const jelly = new Jelly(draw, release);

    const stopDragging = draggable(root, () => {
      const isOn = root.hasAttribute('data-checked');
      const start = isOn ? TRAVEL : 0;
      const at = (dx: number) => Math.min(TRAVEL, Math.max(0, start + dx));
      jelly.reset(start);
      return {
        move: (dx) => (reducedMotion() ? draw(at(dx), 0) : jelly.hold(at(dx), STRETCH)),
        end: (dx) => {
          const turnOn = dx === null ? isOn : at(dx) > TRAVEL / 2;
          if (turnOn !== isOn) root.click();
          if (reducedMotion()) requestAnimationFrame(release);
          else jelly.glideTo(turnOn ? TRAVEL : 0, STRETCH);
        },
      };
    });
    return () => {
      stopDragging();
      jelly.stop();
    };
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

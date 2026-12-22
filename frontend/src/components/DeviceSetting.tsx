import { useEffect, useState } from 'react';
import type { Graphics } from '../domain/session';
import { t } from '../i18n';
import { backend, isNative } from '../lib/backend';
import { Dropdown } from './ui/Dropdown';

interface DeviceSettingProps {
  device: string;
  onChange: (device: string) => void;
}

/** The choice between the processor and the graphics chips. It only shows when
 *  there is something to choose, so never on a Mac. */
export function DeviceSetting({ device, onChange }: DeviceSettingProps) {
  const [graphics, setGraphics] = useState<Graphics | null>(null);

  // Again after each choice, since that can solve a problem.
  useEffect(() => {
    if (!isNative()) return;
    let closed = false;
    backend.getGraphics().then((next) => !closed && setGraphics(next), console.error);
    return () => {
      closed = true;
    };
  }, [device]);

  if (!graphics || (graphics.started && graphics.devices.length === 0)) return null;

  const choices = [
    { value: '', text: t('Automatic') },
    ...graphics.devices.map((d) => ({ value: d.id, text: d.name })),
    { value: 'processor', text: t('Processor') },
  ];
  // A graphics card that was taken out counts as Automatic.
  const value =
    device === 'after-crash' ? 'processor' : choices.some((c) => c.value === device) ? device : '';

  const hint = () => {
    if (device === 'after-crash') return t('Sokgi closed while using the graphics card, so the processor is used now');
    if (value !== 'processor' && !graphics.started) return t('This works after you restart Sokgi');
    if (graphics.failed) return t('The graphics card had a problem, so the processor is used for now');
    return t('Automatic uses a dedicated graphics card if this PC has one');
  };

  return (
    <div className="setting-row">
      <div>
        <div className="setting-label">{t('Run models on')}</div>
        <div className="setting-hint">{hint()}</div>
      </div>
      <Dropdown
        label={t('Run models on')}
        width={252}
        value={value}
        valueText={choices.find((c) => c.value === value)?.text ?? ''}
        choices={choices}
        onChange={onChange}
      />
    </div>
  );
}

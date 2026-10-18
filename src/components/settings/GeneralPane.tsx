import { useState } from 'react';
import { cardSound, getCardSounds, setCardSounds } from '../../lib/chime';
import Icon from '../Icons';
import Switch from '../Switch';
import VolumeSlider from '../VolumeSlider';
import { SettingGroup, SettingRow } from './SettingRow';
import type { SettingsProps } from './props';

/** The pause between the pick-up and the drop sound of the preview. */
const DROP_PREVIEW_DELAY_MS = 400;

function CardSoundsSwitch() {
  const [on, set] = useState(getCardSounds);
  return (
    <Switch
      checked={on}
      label="Card sounds"
      onChange={(next) => {
        set(next);
        setCardSounds(next);
        if (!next) return;
        // Turning them on plays what they sound like: a pick-up, then the drop.
        cardSound('pick', true);
        setTimeout(() => cardSound('drop', true), DROP_PREVIEW_DELAY_MS);
      }}
    />
  );
}

export default function GeneralPane({ theme, onToggleTheme, onLock }: SettingsProps) {
  return (
    <>
      <SettingGroup title="Appearance">
        <SettingRow title="Theme">
          <button type="button" className="btn btn--medium" onClick={onToggleTheme}>
            <Icon name={theme === 'dark' ? 'moon' : 'sun'} size={13} />
            {theme === 'dark' ? 'Dark' : 'Light'}
          </button>
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="Sound">
        <SettingRow title="Volume" hint="Chimes and card sounds, on this device">
          <VolumeSlider />
        </SettingRow>
        <SettingRow title="Card sounds" hint="A low tap as you pick up and drop a card">
          <CardSoundsSwitch />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="Security">
        <SettingRow title="Lock" hint="Clear the vault key from this device; your password is needed next time">
          <button type="button" className="btn btn--medium" onClick={onLock}>
            <Icon name="lock" size={13} />
            Lock now
          </button>
        </SettingRow>
      </SettingGroup>
    </>
  );
}

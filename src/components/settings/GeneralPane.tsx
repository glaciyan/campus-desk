import { useState } from 'react';
import { LANGS, getLang, setLang, t, type Lang } from '../../i18n';
import { cardSound, getCardSounds, setCardSounds } from '../../lib/chime';
import { PALETTES, setPalette, usePalette, type Palette } from '../../lib/useTheme';
import Icon from '../Icons';
import Select from '../Select';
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
      label={t('settings.cardSounds')}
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

/** Cool or warm, each palette shown by its logo color. */
function PaletteSelect() {
  const palette = usePalette();
  return (
    <Select
      compact
      value={palette}
      options={PALETTES.map((p) => ({ value: p, label: t(`settings.${p}`), color: `var(--logo-${p})` }))}
      onChange={(p) => setPalette(p as Palette)}
    />
  );
}

export default function GeneralPane({ theme, onToggleTheme, onLock }: SettingsProps) {
  return (
    <>
      <SettingGroup title={t('settings.appearance')}>
        <SettingRow title={t('settings.theme')}>
          <button type="button" className="btn btn--medium" onClick={onToggleTheme}>
            <Icon name={theme === 'dark' ? 'moon' : 'sun'} size={13} />
            {theme === 'dark' ? t('settings.dark') : t('settings.light')}
          </button>
        </SettingRow>
        <SettingRow title={t('settings.palette')} hint={t('settings.paletteHint')}>
          <PaletteSelect />
        </SettingRow>
        <SettingRow title={t('settings.language')} hint={t('settings.languageHint')}>
          <Select compact value={getLang()} options={LANGS.map((l) => ({ value: l.id, label: l.label }))} onChange={(lang) => setLang(lang as Lang)} />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t('settings.sound')}>
        <SettingRow title={t('settings.volume')} hint={t('settings.volumeHint')}>
          <VolumeSlider />
        </SettingRow>
        <SettingRow title={t('settings.cardSounds')} hint={t('settings.cardSoundsHint')}>
          <CardSoundsSwitch />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t('settings.security')}>
        <SettingRow title={t('settings.lock')} hint={t('settings.lockHint')}>
          <button type="button" className="btn btn--medium" onClick={onLock}>
            <Icon name="lock" size={13} />
            {t('settings.lockNow')}
          </button>
        </SettingRow>
      </SettingGroup>
    </>
  );
}

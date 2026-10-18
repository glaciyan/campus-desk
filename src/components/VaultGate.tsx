import { useState, type FormEvent } from 'react';
import { getLang, setLang, t } from '../i18n';
import Logo from './Logo';
import Field from './Field';
import Switch from './Switch';
import IconButton from './IconButton';

export type GateMode = 'signin' | 'signup';

interface Props {
  mode: GateMode;
  onModeChange: (mode: GateMode) => void;
  busy: boolean;
  error: string | null;
  notice: string | null;
  initialUsername: string;
  /** False for local-only builds: accounts are device profiles. */
  remoteEnabled: boolean;
  initialKeepSignedIn: boolean;
  onSignIn: (username: string, password: string, keepSignedIn: boolean) => void;
  onSignUp: (username: string, password: string, inviteCode: string, keepSignedIn: boolean) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const MIN_PASSWORD = 10;

export default function VaultGate({
  mode,
  onModeChange,
  busy,
  error,
  notice,
  initialUsername,
  remoteEnabled,
  initialKeepSignedIn,
  onSignIn,
  onSignUp,
  theme,
  onToggleTheme,
}: Props) {
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [invite, setInvite] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(initialKeepSignedIn);

  const signup = mode === 'signup';
  const tooShort = signup && password.length > 0 && password.length < MIN_PASSWORD;
  const mismatch = signup && confirm.length > 0 && password !== confirm;
  const canSubmit =
    !busy &&
    username.trim().length > 0 &&
    password.length > 0 &&
    (!signup ||
      (password.length >= MIN_PASSWORD &&
        confirm.length > 0 &&
        !mismatch &&
        (!remoteEnabled || invite.trim().length > 0)));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (signup) onSignUp(username, password, invite, keepSignedIn);
    else onSignIn(username, password, keepSignedIn);
  };

  const switchMode = () => {
    setPassword('');
    setConfirm('');
    onModeChange(signup ? 'signin' : 'signup');
  };

  return (
    <div className="gate">
      <IconButton
        look="box"
        className="gate__lang"
        icon="globe"
        label={t('lang.label')}
        title={`${t('lang.label')}: ${getLang() === 'de' ? 'English' : 'Deutsch'}`}
        onClick={() => setLang(getLang() === 'de' ? 'en' : 'de')}
      />
      <IconButton
        look="box"
        className="gate__theme"
        icon={theme === 'dark' ? 'sun' : 'moon'}
        label={t('gate.toggleTheme')}
        title={theme === 'dark' ? t('gate.toLight') : t('gate.toDark')}
        onClick={onToggleTheme}
      />

      <form className="gate__card" onSubmit={submit}>
        <Logo size={44} className="gate__logo" />
        <h1>{signup ? t('gate.createTitle') : 'Campus Desk'}</h1>
        <p className="gate__hint">
          {signup
            ? remoteEnabled
              ? t('gate.hintRemote')
              : t('gate.hintLocal')
            : t('gate.hintSignin')}
        </p>
        {notice && <p className="gate__notice">{notice}</p>}
        {signup && (
          <p className="gate__warning">{t('gate.noRecovery')}</p>
        )}

        <Field
          label={t('gate.username')}
          autoFocus={!initialUsername || signup}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={username}
          onChange={setUsername}
        />
        <Field
          label={t('gate.password')}
          type="password"
          autoFocus={Boolean(initialUsername) && !signup}
          autoComplete={signup ? 'new-password' : 'current-password'}
          value={password}
          onChange={setPassword}
        />
        {signup && (
          <Field
            label={t('gate.confirm')}
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={setConfirm}
          />
        )}
        {signup && remoteEnabled && (
          <Field
            label={t('gate.invite')}
            autoComplete="off"
            spellCheck={false}
            value={invite}
            onChange={setInvite}
          />
        )}

        <label className="gate__keep">
          <Switch checked={keepSignedIn} onChange={setKeepSignedIn} label={t('gate.keep')} />
          <span>{t('gate.keep')}</span>
        </label>
        {keepSignedIn && (
          <p className="gate__keep-hint">{t('gate.keepHint')}</p>
        )}

        {tooShort && <p className="gate__error">{t('gate.tooShort', { min: MIN_PASSWORD })}</p>}
        {mismatch && <p className="gate__error">{t('gate.mismatch')}</p>}
        {error && <p className="gate__error">{error}</p>}

        <button type="submit" className="btn btn--primary gate__submit" disabled={!canSubmit}>
          {busy ? t('gate.working') : signup ? t('gate.create') : t('gate.signIn')}
        </button>
        <button type="button" className="gate__switch" onClick={switchMode} disabled={busy}>
          {signup ? t('gate.haveAccount') : t('gate.newHere')}
        </button>
      </form>
    </div>
  );
}

import { useState } from 'react';
import { t } from '../../i18n';
import { buildImportPrompt } from '../../lib/importPrompt';
import { useTimeout } from '../../lib/useTimeout';
import ImportDialog from '../ImportDialog';
import { SettingGroup, SettingRow } from './SettingRow';
import type { SettingsProps } from './props';

/** How long the button says "Copied". */
const COPIED_MS = 1500;

function CopyPromptButton({ semesters, activeSemesterId }: Pick<SettingsProps, 'semesters' | 'activeSemesterId'>) {
  const [copied, setCopied] = useState(false);
  useTimeout(copied, COPIED_MS, () => setCopied(false));
  const copy = () => {
    void navigator.clipboard
      ?.writeText(buildImportPrompt(semesters, activeSemesterId))
      .then(() => setCopied(true))
      .catch(() => {});
  };
  return (
    <button type="button" className="btn btn--medium" onClick={copy}>
      {copied ? t('tasks.copied') : t('tasks.copyPrompt')}
    </button>
  );
}

export default function TasksPane({ semesters, activeSemesterId, courses, onImportTasks, onExport }: SettingsProps) {
  return (
    <>
      <SettingGroup title={t('tasks.import')} spaced>
        <SettingRow title={t('tasks.promptTitle')} hint={t('tasks.promptHint')}>
          <CopyPromptButton semesters={semesters} activeSemesterId={activeSemesterId} />
        </SettingRow>
      </SettingGroup>
      <ImportDialog courses={courses} onImport={onImportTasks} />
      <SettingGroup title={t('tasks.export')}>
        <SettingRow title={t('tasks.exportAll')} hint={t('tasks.exportHint')}>
          <button type="button" className="btn btn--medium" onClick={onExport}>
            {t('tasks.exportButton')}
          </button>
        </SettingRow>
      </SettingGroup>
    </>
  );
}

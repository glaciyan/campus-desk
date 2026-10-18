import { useState } from 'react';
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
      {copied ? 'Copied' : 'Copy prompt'}
    </button>
  );
}

export default function TasksPane({ semesters, activeSemesterId, courses, onImportTasks, onExport }: SettingsProps) {
  return (
    <>
      <SettingGroup title="Import tasks" spaced>
        <SettingRow title="Prompt for an AI agent" hint="Explains the format and lists your current semester and courses">
          <CopyPromptButton semesters={semesters} activeSemesterId={activeSemesterId} />
        </SettingRow>
      </SettingGroup>
      <ImportDialog courses={courses} onImport={onImportTasks} />
      <SettingGroup title="Export tasks">
        <SettingRow title="Export all tasks" hint="Download every task as text you can import again">
          <button type="button" className="btn btn--medium" onClick={onExport}>
            Export
          </button>
        </SettingRow>
      </SettingGroup>
    </>
  );
}

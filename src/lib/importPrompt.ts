import { getLang, t } from '../i18n';
import type { Semester } from '../types';

/**
 * Instructions for an AI agent that turns arbitrary text into lines for the
 * task import (see importParse.ts). Keep in sync with the import format.
 */
export function buildImportPrompt(semesters: Semester[], activeSemesterId: string, today = new Date()): string {
  const active = semesters.find((s) => s.id === activeSemesterId);
  const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map((n, i) => String(n).padStart(i ? 2 : 4, '0'))
    .join('-');
  const weekday = today.toLocaleDateString(getLang() === 'de' ? 'de-DE' : 'en-US', { weekday: 'long' });
  const courses = active?.courses ?? [];
  const courseList = courses.length
    ? courses.map((c) => `- ${c.name}${c.tags?.trim() ? t('prompt.alias', { tags: c.tags.trim().split(/[\s,]+/).join(', ') }) : ''}`).join('\n')
    : `- ${t('prompt.none')}`;

  return t('prompt.body', { weekday, date, semester: active?.name ?? t('prompt.noSemester'), courses: courseList });
}

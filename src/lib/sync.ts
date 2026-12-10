import type { AppData, Link, Note, Semester, Task } from '../types';
import { t } from '../i18n';
import { noteLabel } from './notes';

/**
 * Delta sync between the last-synced state (base) and the current state.
 * Deltas are id-keyed per entity so two devices can merge automatically
 * whenever their edits touch different tasks/semesters.
 */

interface EntityChanges<T> {
  added?: T[];
  updated?: T[];
  removed?: string[];
}

export interface VaultDelta {
  /** Full replacement; when present all other fields are ignored. */
  snapshot?: AppData;
  tasks?: EntityChanges<Task>;
  /** New task order (ids) whenever the sequence changed. */
  taskOrder?: string[];
  semesters?: EntityChanges<Semester>;
  semesterOrder?: string[];
  links?: EntityChanges<Link>;
  linkOrder?: string[];
  /** No order: notes are always shown sorted, and two devices adding one each must merge. */
  notes?: EntityChanges<Note>;
  activeSemesterId?: string;
}

function equalJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function diffEntities<T extends { id: string }>(
  base: T[],
  next: T[]
): { changes: EntityChanges<T>; orderChanged: boolean } {
  const changes: EntityChanges<T> = {};
  const baseById = new Map(base.map((item) => [item.id, item]));

  const added: T[] = [];
  const updated: T[] = [];
  for (const item of next) {
    const old = baseById.get(item.id);
    if (!old) added.push(item);
    else if (!equalJson(old, item)) updated.push(item);
  }
  const nextIds = new Set(next.map((item) => item.id));
  const removed = base.filter((item) => !nextIds.has(item.id)).map((item) => item.id);

  if (added.length) changes.added = added;
  if (updated.length) changes.updated = updated;
  if (removed.length) changes.removed = removed;

  const orderChanged =
    base.length !== next.length || base.some((item, i) => next[i].id !== item.id);
  return { changes, orderChanged };
}

/** Computes what changed between two states, or null when identical. */
export function diffAppData(base: AppData, next: AppData): VaultDelta | null {
  if (equalJson(base, next)) return null;

  const delta: VaultDelta = {};
  const tasks = diffEntities(base.tasks, next.tasks);
  if (tasks.changes.added || tasks.changes.updated || tasks.changes.removed) {
    delta.tasks = tasks.changes;
  }
  if (tasks.orderChanged) delta.taskOrder = next.tasks.map((t) => t.id);

  const semesters = diffEntities(base.semesters, next.semesters);
  if (semesters.changes.added || semesters.changes.updated || semesters.changes.removed) {
    delta.semesters = semesters.changes;
  }
  if (semesters.orderChanged) delta.semesterOrder = next.semesters.map((s) => s.id);

  const links = diffEntities(base.links ?? [], next.links ?? []);
  if (links.changes.added || links.changes.updated || links.changes.removed) {
    delta.links = links.changes;
  }
  if (links.orderChanged) delta.linkOrder = (next.links ?? []).map((l) => l.id);

  const notes = diffEntities(base.notes ?? [], next.notes ?? []).changes;
  if (notes.added || notes.updated || notes.removed) delta.notes = notes;

  if (base.activeSemesterId !== next.activeSemesterId) {
    delta.activeSemesterId = next.activeSemesterId;
  }
  // `links: []` (or `notes: []`) vs. absent is not a change worth a history entry.
  return Object.keys(delta).length > 0 ? delta : null;
}

function applyEntities<T extends { id: string }>(
  list: T[],
  changes: EntityChanges<T> | undefined,
  order: string[] | undefined
): T[] {
  if (!changes && !order) return list;
  const byId = new Map(list.map((item) => [item.id, item]));
  for (const id of changes?.removed ?? []) byId.delete(id);
  for (const item of changes?.updated ?? []) byId.set(item.id, item);
  for (const item of changes?.added ?? []) byId.set(item.id, item);

  let out = [...byId.values()];
  if (order) {
    const position = new Map(order.map((id, i) => [id, i]));
    out = [...out].sort(
      (a, b) => (position.get(a.id) ?? order.length) - (position.get(b.id) ?? order.length)
    );
  }
  return out;
}

/** Applies one delta to a state, returning the new state (input untouched). */
export function applyDelta(data: AppData, delta: VaultDelta): AppData {
  if (delta.snapshot) return delta.snapshot;
  const next: AppData = {
    ...data,
    tasks: applyEntities(data.tasks, delta.tasks, delta.taskOrder),
    semesters: applyEntities(data.semesters, delta.semesters, delta.semesterOrder),
    activeSemesterId: delta.activeSemesterId ?? data.activeSemesterId,
  };
  if (data.links || delta.links || delta.linkOrder) {
    next.links = applyEntities(data.links ?? [], delta.links, delta.linkOrder);
  }
  if (data.notes || delta.notes) next.notes = applyEntities(data.notes ?? [], delta.notes, undefined);
  return next;
}

/**
 * Takes the change `before` -> `after` back out of `data`. Notes are reverted
 * field by field, so text written since (e.g. in a note whose course was
 * deleted) survives the undo, and one deleted since stays deleted.
 */
export function applyUndo(data: AppData, before: AppData, after: AppData): AppData {
  const revert = diffAppData(after, before);
  if (!revert) return data;
  const current = new Map((data.notes ?? []).map((n) => [n.id, n]));
  const changed = new Map((after.notes ?? []).map((n) => [n.id, n]));
  const updated = revert.notes?.updated?.flatMap((old) => {
    const now = current.get(old.id);
    const was = changed.get(old.id);
    if (!now || !was) return []; // deleted for good since: stays deleted
    const fields: Note = { ...now };
    const untouched = (key: keyof Note) => old[key] === was[key];
    if (!untouched('courseId')) fields.courseId = old.courseId;
    if (!untouched('title')) fields.title = old.title;
    if (!untouched('body')) fields.body = old.body;
    if (!untouched('updatedAt')) fields.updatedAt = old.updatedAt;
    if (!untouched('trashedAt')) {
      if (old.trashedAt === undefined) delete fields.trashedAt;
      else fields.trashedAt = old.trashedAt;
    }
    return fields;
  });
  return applyDelta(data, updated ? { ...revert, notes: { ...revert.notes, updated } } : revert);
}

/** Whether the change is only typing in note bodies (saved on the slow beat). */
export function isNoteTyping(base: AppData, delta: VaultDelta): boolean {
  if (Object.keys(delta).some((key) => key !== 'notes')) return false;
  const { added, updated, removed } = delta.notes ?? {};
  if (added || removed || !updated) return false;
  const before = new Map((base.notes ?? []).map((n) => [n.id, n]));
  return updated.every((note) => {
    const old = before.get(note.id);
    return old !== undefined && equalJson({ ...old, body: '', updatedAt: 0 }, { ...note, body: '', updatedAt: 0 });
  });
}

export function applyDeltas(data: AppData, deltas: VaultDelta[]): AppData {
  return deltas.reduce(applyDelta, data);
}

/** Entity ids and structural fields a delta touches, for overlap detection. */
function touchedKeys(delta: VaultDelta): Set<string> {
  const keys = new Set<string>();
  if (delta.snapshot) {
    keys.add('snapshot');
    return keys;
  }
  for (const task of delta.tasks?.added ?? []) keys.add(`task:${task.id}`);
  for (const task of delta.tasks?.updated ?? []) keys.add(`task:${task.id}`);
  for (const id of delta.tasks?.removed ?? []) keys.add(`task:${id}`);
  for (const semester of delta.semesters?.added ?? []) keys.add(`semester:${semester.id}`);
  for (const semester of delta.semesters?.updated ?? []) keys.add(`semester:${semester.id}`);
  for (const id of delta.semesters?.removed ?? []) keys.add(`semester:${id}`);
  for (const link of delta.links?.added ?? []) keys.add(`link:${link.id}`);
  for (const link of delta.links?.updated ?? []) keys.add(`link:${link.id}`);
  for (const id of delta.links?.removed ?? []) keys.add(`link:${id}`);
  for (const note of delta.notes?.added ?? []) keys.add(`note:${note.id}`);
  for (const note of delta.notes?.updated ?? []) keys.add(`note:${note.id}`);
  for (const id of delta.notes?.removed ?? []) keys.add(`note:${id}`);
  if (delta.linkOrder) keys.add('linkOrder');
  if (delta.taskOrder) keys.add('taskOrder');
  if (delta.semesterOrder) keys.add('semesterOrder');
  if (delta.activeSemesterId !== undefined) keys.add('activeSemesterId');
  return keys;
}

/** True when two deltas cannot be merged without losing an edit. */
export function overlaps(a: VaultDelta | null, b: VaultDelta[]): boolean {
  if (!a) return false;
  // A snapshot replaces everything: assume it conflicts with any local edit.
  if (a.snapshot || b.some((delta) => delta.snapshot)) return true;
  const mine = touchedKeys(a);
  for (const delta of b) {
    for (const key of touchedKeys(delta)) {
      if (mine.has(key)) return true;
    }
  }
  return false;
}

/** Titles of the tasks, semesters, links and notes both deltas touch, as found in `states` (first wins). */
export function clashingNames(a: VaultDelta | null, b: VaultDelta | null, ...states: AppData[]): string[] {
  if (!a || !b) return [];
  const names = new Map<string, string>();
  for (const s of states) {
    const add = (key: string, name: string) => !names.has(key) && names.set(key, name);
    for (const x of s.tasks) add(`task:${x.id}`, x.title);
    for (const x of s.semesters) add(`semester:${x.id}`, x.name);
    for (const x of s.links ?? []) add(`link:${x.id}`, x.title || x.url);
    for (const x of s.notes ?? []) add(`note:${x.id}`, noteLabel(x));
  }
  const theirs = touchedKeys(b);
  return [...touchedKeys(a)].flatMap((key) => (theirs.has(key) ? (names.get(key) ?? []) : []));
}

/** How many entities a delta adds, edits or removes (what "N changes waiting" counts). */
export function changeCount(delta: VaultDelta): number {
  if (delta.snapshot) return 0;
  const count = (c?: EntityChanges<{ id: string }>) => (c?.added?.length ?? 0) + (c?.updated?.length ?? 0) + (c?.removed?.length ?? 0);
  return count(delta.tasks) + count(delta.semesters) + count(delta.links) + count(delta.notes);
}

/** Short human-readable summary of a delta, for debug logging. */
export function summarizeDelta(delta: VaultDelta): string {
  if (delta.snapshot) {
    const s = delta.snapshot;
    return `snapshot(${s.tasks.length} tasks, ${s.semesters.length} semesters, ${s.notes?.length ?? 0} notes)`;
  }
  const parts: string[] = [];
  if (delta.tasks) {
    const bits: string[] = [];
    if (delta.tasks.added?.length) {
      bits.push(`+(${delta.tasks.added.map((t) => t.id).join(' ')})`);
    }
    if (delta.tasks.updated?.length) {
      bits.push(`~(${delta.tasks.updated.map((t) => t.id).join(' ')})`);
    }
    if (delta.tasks.removed?.length) bits.push(`-(${delta.tasks.removed.join(' ')})`);
    parts.push(`tasks ${bits.join(' ') || '(none)'}`);
  }
  if (delta.taskOrder) parts.push('taskOrder');
  if (delta.semesters) {
    const bits: string[] = [];
    if (delta.semesters.added?.length) {
      bits.push(`+(${delta.semesters.added.map((s) => s.id).join(' ')})`);
    }
    if (delta.semesters.updated?.length) {
      bits.push(`~(${delta.semesters.updated.map((s) => s.id).join(' ')})`);
    }
    if (delta.semesters.removed?.length) bits.push(`-(${delta.semesters.removed.join(' ')})`);
    parts.push(`semesters ${bits.join(' ') || '(none)'}`);
  }
  if (delta.semesterOrder) parts.push('semesterOrder');
  if (delta.links || delta.linkOrder) parts.push('links');
  if (delta.notes) {
    const bits: string[] = [];
    if (delta.notes.added?.length) bits.push(`+(${delta.notes.added.map((n) => n.id).join(' ')})`);
    if (delta.notes.updated?.length) bits.push(`~(${delta.notes.updated.map((n) => n.id).join(' ')})`);
    if (delta.notes.removed?.length) bits.push(`-(${delta.notes.removed.join(' ')})`);
    parts.push(`notes ${bits.join(' ') || '(none)'}`);
  }
  if (delta.activeSemesterId !== undefined) parts.push(`active=${delta.activeSemesterId}`);
  return `delta{${parts.join(', ')}}`;
}

/** User-facing one-line description of a change, for the version history (never a note's text). */
export function describeDelta(delta: VaultDelta): string {
  if (delta.snapshot) return describeSnapshot(delta.snapshot);
  const parts: string[] = [];
  const tasks = delta.tasks;
  const named = (one: 'history.addedOne' | 'history.editedOne', many: 'history.addedMany' | 'history.editedMany', list: Task[]) =>
    list.length === 1 ? t(one, { title: list[0].title }) : t(many, { count: list.length });
  if (tasks?.added?.length) parts.push(named('history.addedOne', 'history.addedMany', tasks.added));
  if (tasks?.updated?.length) parts.push(named('history.editedOne', 'history.editedMany', tasks.updated));
  if (tasks?.removed?.length) parts.push(t('history.deleted', { count: tasks.removed.length }));
  const notes = delta.notes;
  if (notes?.added?.length) {
    parts.push(notes.added.length === 1 ? t('history.noteAdded', { title: noteLabel(notes.added[0]) }) : t('history.notesAdded', { count: notes.added.length }));
  }
  if (notes?.updated?.length) {
    parts.push(notes.updated.length === 1 ? t('history.noteEdited', { title: noteLabel(notes.updated[0]) }) : t('history.notesEdited', { count: notes.updated.length }));
  }
  if (notes?.removed?.length) parts.push(t('history.notesDeleted', { count: notes.removed.length }));
  if (delta.semesters || delta.semesterOrder) parts.push(t('history.semesters'));
  if (delta.links || delta.linkOrder) parts.push(t('history.linksChanged'));
  if (delta.activeSemesterId !== undefined) parts.push(t('history.switched'));
  if (parts.length === 0 && delta.taskOrder) parts.push(t('history.reordered'));
  return parts.join(' · ') || t('history.noChanges');
}

export function describeSnapshot(state: AppData): string {
  const tasks = t('count.tasks', { count: state.tasks.length });
  const notes = state.notes?.length ?? 0;
  return notes ? t('history.fullSaveNotes', { tasks, notes: t('count.notes', { count: notes }) }) : t('history.fullSave', { tasks });
}

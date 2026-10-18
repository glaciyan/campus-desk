import type { AppData, Lecture, LectureChange, Link, Semester, Task } from '../types';

/**
 * Delta sync between the last-synced state (base) and the current state.
 * Deltas are id-keyed per entity so two devices can merge automatically
 * whenever their edits touch different tasks/semesters.
 */

export interface EntityChanges<T> {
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
  lectures?: EntityChanges<Lecture>;
  lectureOrder?: string[];
  /** Unordered: no order field, so two devices changing different sessions never clash. */
  lectureChanges?: EntityChanges<LectureChange>;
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

  const lectures = diffEntities(base.lectures ?? [], next.lectures ?? []);
  if (lectures.changes.added || lectures.changes.updated || lectures.changes.removed) {
    delta.lectures = lectures.changes;
  }
  if (lectures.orderChanged) delta.lectureOrder = (next.lectures ?? []).map((l) => l.id);

  const changes = diffEntities(base.lectureChanges ?? [], next.lectureChanges ?? []);
  if (changes.changes.added || changes.changes.updated || changes.changes.removed) {
    delta.lectureChanges = changes.changes;
  }

  if (base.activeSemesterId !== next.activeSemesterId) {
    delta.activeSemesterId = next.activeSemesterId;
  }
  // `links: []` (or `lectures: []`) vs. absent is not a change worth a history entry.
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
    tasks: applyEntities(data.tasks, delta.tasks, delta.taskOrder),
    semesters: applyEntities(data.semesters, delta.semesters, delta.semesterOrder),
    activeSemesterId: delta.activeSemesterId ?? data.activeSemesterId,
  };
  if (data.links || delta.links || delta.linkOrder) {
    next.links = applyEntities(data.links ?? [], delta.links, delta.linkOrder);
  }
  if (data.lectures || delta.lectures || delta.lectureOrder) {
    next.lectures = applyEntities(data.lectures ?? [], delta.lectures, delta.lectureOrder);
  }
  if (data.lectureChanges || delta.lectureChanges) {
    next.lectureChanges = applyEntities(data.lectureChanges ?? [], delta.lectureChanges, undefined);
  }
  return next;
}

export function applyDeltas(data: AppData, deltas: VaultDelta[]): AppData {
  return deltas.reduce(applyDelta, data);
}

/** Entity ids and structural fields a delta touches, for overlap detection. */
export function touchedKeys(delta: VaultDelta): Set<string> {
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
  if (delta.linkOrder) keys.add('linkOrder');
  for (const lecture of delta.lectures?.added ?? []) keys.add(`lecture:${lecture.id}`);
  for (const lecture of delta.lectures?.updated ?? []) keys.add(`lecture:${lecture.id}`);
  for (const id of delta.lectures?.removed ?? []) keys.add(`lecture:${id}`);
  for (const change of delta.lectureChanges?.added ?? []) keys.add(`lectureChange:${change.id}`);
  for (const change of delta.lectureChanges?.updated ?? []) keys.add(`lectureChange:${change.id}`);
  for (const id of delta.lectureChanges?.removed ?? []) keys.add(`lectureChange:${id}`);
  if (delta.lectureOrder) keys.add('lectureOrder');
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

/** How many entities a delta adds, edits or removes (what "N changes waiting" counts). */
export function changeCount(delta: VaultDelta): number {
  if (delta.snapshot) return 0;
  const count = (c?: EntityChanges<{ id: string }>) => (c?.added?.length ?? 0) + (c?.updated?.length ?? 0) + (c?.removed?.length ?? 0);
  return count(delta.tasks) + count(delta.semesters) + count(delta.links) + count(delta.lectures) + count(delta.lectureChanges);
}

/** Short human-readable summary of a delta, for debug logging. */
export function summarizeDelta(delta: VaultDelta): string {
  if (delta.snapshot) {
    const s = delta.snapshot;
    return `snapshot(${s.tasks.length} tasks, ${s.semesters.length} semesters)`;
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
  if (delta.lectures || delta.lectureOrder) parts.push('lectures');
  if (delta.lectureChanges) parts.push('lectureChanges');
  if (delta.activeSemesterId !== undefined) parts.push(`active=${delta.activeSemesterId}`);
  return `delta{${parts.join(', ')}}`;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** User-facing one-line description of a change, for the version history. */
export function describeDelta(delta: VaultDelta): string {
  if (delta.snapshot) return describeSnapshot(delta.snapshot);
  const parts: string[] = [];
  const tasks = delta.tasks;
  const named = (verb: string, list: Task[]) =>
    list.length === 1 ? `${verb} “${list[0].title}”` : `${verb} ${plural(list.length, 'task')}`;
  if (tasks?.added?.length) parts.push(named('Added', tasks.added));
  if (tasks?.updated?.length) parts.push(named('Edited', tasks.updated));
  if (tasks?.removed?.length) parts.push(`Deleted ${plural(tasks.removed.length, 'task')}`);
  if (delta.semesters || delta.semesterOrder) parts.push('Changed semesters or courses');
  if (delta.links || delta.linkOrder) parts.push('Changed links');
  if (delta.lectures || delta.lectureOrder) parts.push('Changed timetable');
  if (delta.lectureChanges) {
    const cancelled = (delta.lectureChanges?.added ?? []).concat(delta.lectureChanges?.updated ?? []).some((c) => c.cancelled);
    parts.push(cancelled ? 'Cancelled a session' : 'Changed sessions');
  }
  if (delta.activeSemesterId !== undefined) parts.push('Switched semester');
  if (parts.length === 0 && delta.taskOrder) parts.push('Reordered tasks');
  return parts.join(' · ') || 'No visible changes';
}

export function describeSnapshot(state: AppData): string {
  return `Full save · ${plural(state.tasks.length, 'task')}`;
}

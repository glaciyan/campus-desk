import Icon from '../../components/Icons';
import Dot from '../../components/Dot';
import { inText, t } from '../../i18n';
import { splitCourse } from '../args';
import { coursePill, input, normalize, pill, type Token } from '../tokens';
import type { Command, Param, SearchContext } from '../types';
import { makeParam, readSlots, runSlots } from './slots';

/**
 * `[note] [course] ⇥ [title]` (also notiz)
 *
 * Both slots are optional and the course comes first (a pinned course fills
 * it). Text in the course slot that names no course is the title instead, so
 * `note Lecture 3` and `note @databases Lecture 3` work without Tab; see
 * `splitCourse`. Enter creates the note with what the preview shows and opens
 * it; nothing typed makes a blank note.
 */

const COURSE = makeParam('course', 'course', 'param.course', true);
const TITLE = makeParam('title', 'text', 'param.title', true);
const PARAMS: Param[] = [COURSE, TITLE];

/** The open course slot as what its text means: a course, a title or both. `unknown`: an `@` that names no course. */
function readCourseSlot(ctx: SearchContext, at: number): { tokens: Token[]; unknown: string } {
  const { pills, input: open } = readSlots(ctx.tokens, at, PARAMS);
  if (open?.param !== COURSE || !open.text.trim()) return { tokens: ctx.tokens, unknown: '' };
  const replaced = (...next: Token[]) => normalize([...ctx.tokens.slice(0, open.index), ...next, ...ctx.tokens.slice(open.index + 1)]);
  const courseSlot = (value: string) => replaced(input(COURSE.name, COURSE.placeholder, value));
  // The title is already there: the slot is only a course.
  if (pills.title) return { tokens: courseSlot(open.text.trim().replace(/^@\s*/, '')), unknown: '' };
  const { course, fragment, title, unknown } = splitCourse(ctx.courses, open.text);
  if (!title) return { tokens: courseSlot(fragment), unknown: unknown ? fragment : '' };
  const titleSlot = input(TITLE.name, TITLE.placeholder, title);
  return { tokens: course ? replaced(pill(coursePill(course)), titleSlot) : replaced(titleSlot), unknown: '' };
}

const runNote = (ctx: SearchContext, at: number) =>
  runSlots(ctx, at, {
    params: PARAMS,
    title: t('cmd.note.group'),
    preview(get, problem) {
      const picked = get('course');
      const course = picked ? ctx.courseById.get(picked.id) ?? null : null;
      const title = (get('title')?.label ?? '').replace(/\s+/g, ' ').trim();
      return {
        key: 'create',
        score: 1,
        icon: <Icon name="note" size={15} />,
        title: title ? t('cmd.note.create', { title }) : t('cmd.note.blank'),
        subtitle: problem || (course ? t('cmd.note.inCourse', { course: course.name }) : t('cmd.note.general')),
        chip: t('chip.create'),
        onSelect: () => ctx.actions.createNote({ title, courseId: course?.id ?? '' }),
      };
    },
    suggestion: (c) => ({ icon: <Dot size="lg" color={c.pill.color} />, title: c.pill.label, subtitle: t('cmd.task.course') }),
  });

export const noteCommand: Command = {
  id: 'note',
  aliases: ['note', 'notiz'],
  get title() {
    return t('cmd.note.title');
  },
  get usage() {
    return t('cmd.note.usage');
  },
  icon: 'note',
  params: PARAMS,
  runsBare: true,
  run(ctx, at) {
    const { tokens, unknown } = readCourseSlot(ctx, at);
    const result = runNote({ ...ctx, tokens }, at);
    if (unknown) {
      const subtitle = t('param.noMatch', { param: inText(COURSE.placeholder), text: unknown });
      return { ...result, groups: result.groups.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, subtitle })) })) };
    }
    // A title typed in the course slot: the courses it loosely matches can still be chosen.
    const open = readSlots(tokens, at, PARAMS).input;
    const asCourse = open?.param === TITLE && readSlots(ctx.tokens, at, PARAMS).input?.param === COURSE;
    if (!asCourse || ctx.tokens.some((token) => token.type === 'input' && token.text.trim().startsWith('@'))) return result;
    return { ...result, groups: [...result.groups, ...runNote(ctx, at).groups.filter((g) => g.id !== 'run')] };
  },
};

import { useMemo, useState } from "react";
import { getLang, rich, t } from "../i18n";
import { parseImport } from "../lib/importParse";
import { PHONE_QUERY } from "../lib/phone";
import type { Course } from "../types";

interface Props {
  courses: Course[];
  onImport: (tasks: ReturnType<typeof parseImport>["tasks"]) => void;
}

/** Bulk task import form, embedded in the settings Import / Export pane. */
export default function ImportDialog({ courses, onImport }: Props) {
  const [text, setText] = useState("");

  // Error messages are in the UI language, so a language switch parses again.
  const lang = getLang();
  const result = useMemo(() => parseImport(text), [text, lang]);

  const newCourses = useMemo(() => {
    const existing = new Set(courses.map((c) => c.name.toLowerCase()));
    const names: string[] = [];
    for (const task of result.tasks) {
      if (
        task.course &&
        !existing.has(task.course.toLowerCase()) &&
        !names.some((n) => n.toLowerCase() === task.course.toLowerCase())
      ) {
        names.push(task.course);
      }
    }
    return names;
  }, [result.tasks, courses]);

  const canImport = result.tasks.length > 0 && result.errors.length === 0;

  return (
    <>
      <p className="import-format">{rich("import.format")}</p>

      <textarea
        className="import-textarea"
        rows={9}
        autoFocus={typeof matchMedia !== 'function' || !matchMedia(PHONE_QUERY).matches}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t("import.example")}
        spellCheck={false}
      />

      {result.tasks.length > 0 && result.errors.length === 0 && (
        <p className="import-summary">
          {t("import.ready", { count: result.tasks.length })}
          {newCourses.length > 0 && (
            <>
              {" "}
              &middot;{" "}
              {t("import.newCourses", { count: newCourses.length, names: newCourses.join(", ") })}
            </>
          )}
        </p>
      )}

      {result.errors.length > 0 && (
        <ul className="import-errors">
          {result.errors.map((e) => (
            <li key={e.line}>
              {t("import.line", { line: e.line, reason: e.reason })}
            </li>
          ))}
        </ul>
      )}

      <div className="linkman__import-foot">
        <span />
        <button
          type="button"
          className="btn btn--primary"
          disabled={!canImport}
          onClick={() => onImport(result.tasks)}
        >
          {result.tasks.length > 0 ? t("import.buttonCount", { count: result.tasks.length }) : t("import.button")}
        </button>
      </div>
    </>
  );
}

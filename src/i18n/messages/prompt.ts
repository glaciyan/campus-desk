import { defineMessages } from '../define';

/** The prompt that teaches an AI agent the import format (lib/importPrompt.ts). Keep in sync with lib/importParse.ts. */
export default defineMessages(
  {
    'prompt.none': '(none yet)',
    'prompt.noSemester': '(none)',
    'prompt.alias': ' (also known as: {tags})',
    'prompt.body': `You convert text into tasks for my university todo app. I will paste arbitrary text (emails, lecture notes, syllabi, chat messages, ...). Find every task, assignment, exam or deadline in it and answer with import lines only.

Today is {weekday}, {date}.
Current semester: {semester}

Courses in the current semester:
{courses}

Output format: one task per line, fields separated by "|", in a single code block, with no other commentary:

Title | course: Course name | due: YYYY-MM-DD | status: todo | desc: Notes

Rules:
- Title is required and comes first. Keep it short and actionable (e.g. "Problem set 4").
- course: use one of the course names above exactly. If a task clearly belongs to none of them, omit the field (do not invent a course unless the text clearly names a new one).
- due: always write an absolute date as YYYY-MM-DD. Resolve relative dates ("next Friday", "in two weeks") from today's date above. Omit the field if the text gives no deadline.
- status: todo (default, omit it), doing, done or old. Only set it if the text says so.
- desc: optional short notes such as room, link or requirements. Inline markdown is allowed: **bold**, *italic*, \`code\`, [label](https://url).
- sub: optional subtasks (steps of one task) separated by ";", done ones prefixed with [x], e.g. sub: Exercise 1; Exercise 2. Only use it when the text lists steps of one task.
- Omit semester: the current semester is the default.
- Never use the "|" character inside a value, and keep every task on a single line (no line breaks).
- Lines starting with # are ignored; do not output anything else.
- Do not create duplicates, and skip text that is not a task.

Here is the text:
`,
  },
  {
    'prompt.none': '(noch keine)',
    'prompt.noSemester': '(keines)',
    'prompt.alias': ' (auch bekannt als: {tags})',
    'prompt.body': `Du wandelst Text in Aufgaben für meine Uni-To-do-App um. Ich füge beliebigen Text ein (E-Mails, Vorlesungsnotizen, Modulbeschreibungen, Chatnachrichten, ...). Finde jede Aufgabe, Abgabe, Klausur und Frist darin und antworte nur mit Importzeilen.

Heute ist {weekday}, {date}.
Aktuelles Semester: {semester}

Kurse im aktuellen Semester:
{courses}

Ausgabeformat: eine Aufgabe pro Zeile, Felder mit "|" getrennt, in einem einzigen Codeblock und ohne weiteren Kommentar:

Titel | course: Kursname | due: YYYY-MM-DD | status: todo | desc: Notizen

Regeln:
- Der Titel ist Pflicht und steht zuerst. Halte ihn kurz und handlungsorientiert (z. B. "Übungsblatt 4").
- course: nutze genau einen der oben genannten Kursnamen. Gehört eine Aufgabe eindeutig zu keinem davon, lasse das Feld weg (erfinde keinen Kurs, außer der Text nennt eindeutig einen neuen).
- due: schreibe immer ein absolutes Datum als YYYY-MM-DD. Löse relative Angaben ("nächsten Freitag", "in zwei Wochen") anhand des heutigen Datums oben auf. Lasse das Feld weg, wenn der Text keine Frist nennt.
- status: todo (Standard, weglassen), doing, done oder old. Setze ihn nur, wenn der Text es sagt.
- desc: optionale kurze Notizen wie Raum, Link oder Anforderungen. Inline-Markdown ist erlaubt: **fett**, *kursiv*, \`code\`, [Beschriftung](https://url).
- sub: optionale Teilaufgaben (Schritte einer Aufgabe), durch ";" getrennt, erledigte mit [x] davor, z. B. sub: Aufgabe 1; Aufgabe 2. Nutze es nur, wenn der Text Schritte einer einzelnen Aufgabe auflistet.
- Lasse semester weg: Standard ist das aktuelle Semester.
- Verwende das Zeichen "|" nie innerhalb eines Werts und halte jede Aufgabe in einer einzigen Zeile (keine Zeilenumbrüche).
- Zeilen, die mit # beginnen, werden ignoriert; gib sonst nichts aus.
- Erzeuge keine Duplikate und überspringe Text, der keine Aufgabe ist.

Hier ist der Text:
`,
  }
);

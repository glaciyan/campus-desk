import { useEffect, useState } from 'react';
import { parseTime } from '../lib/timetable';

interface Props {
  /** 'HH:MM' */
  value: string;
  onChange: (value: string) => void;
  label: string;
}

/**
 * A time as text ("9", "915", "9:15", "14.15"), normalized to HH:MM on blur
 * or Enter; invalid input is marked and reverts on blur. No native time input,
 * like the other custom controls.
 */
export default function TimeField({ value, onChange, label }: Props) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const parsed = parseTime(text);

  const commit = () => {
    if (parsed && parsed !== value) onChange(parsed);
    setText(parsed ?? value);
  };

  return (
    <input
      className={`linkman__input timefield${parsed ? '' : ' linkman__input--invalid'}`}
      value={text}
      inputMode="numeric"
      placeholder="HH:MM"
      aria-label={label}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        }
      }}
    />
  );
}

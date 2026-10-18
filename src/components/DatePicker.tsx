import { useCallback, useMemo, useState, type ButtonHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icons';
import { usePopoverAnchor } from '../lib/usePopover';
import { formatDeadlineLong } from '../lib/dates';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const POPOVER_WIDTH = 264;

interface Props {
  value: string; // '' or yyyy-mm-dd
  onChange: (value: string) => void;
  /** Draws the trigger as something else (a card's deadline footer): props for its button. */
  trigger?: ButtonHTMLAttributes<HTMLButtonElement>;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fromISO(value: string): Date | null {
  if (!value) return null;
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export default function DatePicker({ value, onChange, trigger }: Props) {
  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState<Date>(() => {
    const base = fromISO(value) ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const close = useCallback(() => setOpen(false), []);
  const { triggerRef, popoverRef, position } = usePopoverAnchor(open, close, POPOVER_WIDTH);

  const cells = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const startOffset = (new Date(year, month, 1).getDay() + 6) % 7; // Monday-based
    const list: (Date | null)[] = [];
    for (let i = 0; i < startOffset; i++) list.push(null);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) list.push(new Date(year, month, d));
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [viewDate]);

  const todayISO = toISO(new Date());
  const selectedISO = value;
  const monthLabel = viewDate.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const stepMonth = (delta: number) =>
    setViewDate((d) => new Date(d.getFullYear(), d.getMonth() + delta, 1));

  const pick = (date: Date) => {
    onChange(toISO(date));
    setOpen(false);
  };

  // Opens on the month of the current value (a card's picker outlives its first value).
  const toggle = () => {
    if (!open) {
      const base = fromISO(value) ?? new Date();
      setViewDate(new Date(base.getFullYear(), base.getMonth(), 1));
    }
    setOpen((o) => !o);
  };

  const goToday = () => {
    const now = new Date();
    setViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
  };

  return (
    <div className={`datepicker${trigger ? ' datepicker--custom' : ''}`}>
      {trigger ? (
        <button
          {...trigger}
          type="button"
          ref={triggerRef}
          aria-expanded={open}
          onClick={toggle}
        />
      ) : (
        <div className="datepicker__field">
          <button
            type="button"
            ref={triggerRef}
            className={`datepicker__trigger${value ? '' : ' datepicker__trigger--empty'}`}
            onClick={toggle}
          >
            <Icon name="calendar" size={15} />
            <span>{value ? formatDeadlineLong(value) : 'Pick a date'}</span>
          </button>
          {value && (
            <button
              type="button"
              className="datepicker__clear"
              onClick={() => onChange('')}
              aria-label="Clear date"
            >
              <Icon name="x" size={13} />
            </button>
          )}
        </div>
      )}

      {open &&
        createPortal(
          <div
            className="datepicker__popover"
            ref={popoverRef}
            style={position ?? { visibility: 'hidden' }}
          >
            <header className="datepicker__head">
              <button
                type="button"
                className="datepicker__nav"
                onClick={() => stepMonth(-1)}
                aria-label="Previous month"
              >
                <Icon name="chevron-left" size={16} />
              </button>
              <strong>{monthLabel}</strong>
              <button
                type="button"
                className="datepicker__nav"
                onClick={() => stepMonth(1)}
                aria-label="Next month"
              >
                <Icon name="chevron-right" size={16} />
              </button>
            </header>

            <div className="datepicker__grid datepicker__grid--head">
              {WEEKDAYS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="datepicker__grid">
              {cells.map((date, i) =>
                date ? (
                  <button
                    type="button"
                    key={i}
                    className={`datepicker__day${
                      toISO(date) === todayISO ? ' datepicker__day--today' : ''
                    }${toISO(date) === selectedISO ? ' datepicker__day--selected' : ''}`}
                    onClick={() => pick(date)}
                  >
                    {date.getDate()}
                  </button>
                ) : (
                  <span key={i} />
                )
              )}
            </div>

            <footer className="datepicker__foot">
              <button type="button" className="btn btn--small" onClick={goToday}>
                Today
              </button>
              <button
                type="button"
                className="btn btn--small"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
              >
                Clear
              </button>
            </footer>
          </div>,
          document.body
        )}
    </div>
  );
}

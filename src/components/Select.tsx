import { useCallback, useState, type ButtonHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icons';
import { usePopoverAnchor } from '../lib/usePopover';

export interface SelectOption {
  value: string;
  label: string;
  color?: string;
}

interface Props {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  compact?: boolean;
  /** Draws the trigger as something else (a card's course pill): props for its button. */
  trigger?: ButtonHTMLAttributes<HTMLButtonElement>;
}

const POPOVER_WIDTH = 244;

export default function Select({ value, options, onChange, compact = false, trigger }: Props) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { triggerRef, popoverRef, position } = usePopoverAnchor(open, close, POPOVER_WIDTH);
  const selected = options.find((o) => o.value === value);

  return (
    <div className={`select${compact ? ' select--compact' : ''}${trigger ? ' select--custom' : ''}`}>
      {trigger ? (
        <button
          {...trigger}
          type="button"
          ref={triggerRef}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        />
      ) : (
        <button
          type="button"
          ref={triggerRef}
          className={`select__trigger${selected ? '' : ' select__trigger--empty'}`}
          onClick={() => setOpen((o) => !o)}
        >
          {selected?.color !== undefined && (
            <span className="select__dot" style={{ background: selected.color }} />
          )}
          <span className="select__label">{selected ? selected.label : 'Select'}</span>
          <Icon name="chevron-down" size={15} />
        </button>
      )}

      {open &&
        createPortal(
          <div
            className="select__popover"
            ref={popoverRef}
            style={position ?? { visibility: 'hidden' }}
          >
            {options.map((o) => (
              <button
                type="button"
                key={o.value}
                className={`select__option${o.value === value ? ' select__option--selected' : ''}`}
                onClick={() => {
                  onChange(o.value);
                  close();
                }}
              >
                {o.color !== undefined ? (
                  <span className="select__dot" style={{ background: o.color }} />
                ) : (
                  <span className="select__dot select__dot--none" />
                )}
                <span className="select__label">{o.label}</span>
                {o.value === value && <Icon name="check" size={15} />}
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}

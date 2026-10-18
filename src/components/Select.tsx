import { useCallback, useState, type ButtonHTMLAttributes } from 'react';
import { t } from '../i18n';
import Icon from './Icons';
import { usePopoverAnchor } from '../lib/usePopover';
import Dot from './Dot';
import Popover from './Popover';

interface SelectOption {
  value: string;
  label: string;
  color?: string;
}

interface Props {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  compact?: boolean;
  /** Draws the trigger as something else (the task sheet's pills): props for its button. */
  trigger?: ButtonHTMLAttributes<HTMLButtonElement>;
}

const POPOVER_WIDTH = 244;

export default function Select({ value, options, onChange, compact = false, trigger }: Props) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const anchor = usePopoverAnchor(open, close, POPOVER_WIDTH);
  const selected = options.find((o) => o.value === value);

  return (
    <div className={`select${compact ? ' select--compact' : ''}${trigger ? ' select--custom' : ''}`}>
      <button
        type="button"
        ref={anchor.triggerRef}
        className={`select__trigger${selected ? '' : ' select__trigger--empty'}`}
        onClick={() => setOpen((o) => !o)}
        {...trigger}
      >
        {trigger?.children ?? (
          <>
            {selected?.color !== undefined && <Dot color={selected.color} />}
            <span className="select__label truncate">{selected ? selected.label : t('common.select')}</span>
            <Icon name="chevron-down" size={15} />
          </>
        )}
      </button>

      {open && (
        <Popover anchor={anchor} className="select__popover">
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
              <Dot color={o.color} />
              <span className="select__label truncate">{o.label}</span>
              {o.value === value && <Icon name="check" size={15} />}
            </button>
          ))}
        </Popover>
      )}
    </div>
  );
}

import { useCallback, useState } from 'react';
import { t } from '../i18n';
import { usePopoverAnchor } from '../lib/usePopover';
import { COURSE_COLORS } from '../seed';
import { courseStyle } from './CoursePill';
import Popover from './Popover';

interface Props {
  color: string;
  onChange: (color: string) => void;
}

const POPOVER_WIDTH = 200;

export default function ColorPicker({ color, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const anchor = usePopoverAnchor(open, close, POPOVER_WIDTH);

  return (
    <div className="colorpicker">
      <button
        type="button"
        ref={anchor.triggerRef}
        className="colorpicker__trigger"
        style={courseStyle(color)}
        onClick={() => setOpen((o) => !o)}
        aria-label={t('color.change')}
        title={t('color.change')}
      />

      {open && (
        <Popover anchor={anchor} className="colorpicker__popover">
          {COURSE_COLORS.map((c) => (
            <button
              type="button"
              key={c}
              className={`colorpicker__swatch${c === color ? ' colorpicker__swatch--selected' : ''}`}
              style={courseStyle(c)}
              onClick={() => {
                onChange(c);
                close();
              }}
              aria-label={t('color.choose', { color: c })}
            />
          ))}
        </Popover>
      )}
    </div>
  );
}

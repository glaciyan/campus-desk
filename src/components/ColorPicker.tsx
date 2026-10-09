import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePopoverAnchor } from '../lib/usePopover';
import { COURSE_COLORS } from '../seed';

interface Props {
  color: string;
  onChange: (color: string) => void;
}

const POPOVER_WIDTH = 200;

export default function ColorPicker({ color, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { triggerRef, popoverRef, position } = usePopoverAnchor(open, close, POPOVER_WIDTH);

  return (
    <div className="colorpicker">
      <button
        type="button"
        ref={triggerRef}
        className="colorpicker__trigger"
        style={{ background: color }}
        onClick={() => setOpen((o) => !o)}
        aria-label="Change course color"
        title="Change course color"
      />

      {open &&
        createPortal(
          <div
            className="colorpicker__popover"
            ref={popoverRef}
            style={position ?? { visibility: 'hidden' }}
          >
            {COURSE_COLORS.map((c) => (
              <button
                type="button"
                key={c}
                className={`colorpicker__swatch${c === color ? ' colorpicker__swatch--selected' : ''}`}
                style={{ background: c }}
                onClick={() => {
                  onChange(c);
                  close();
                }}
                aria-label={`Choose color ${c}`}
              />
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}

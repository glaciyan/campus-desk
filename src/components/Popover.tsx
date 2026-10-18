import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../lib/cx';
import type { PopoverAnchor } from '../lib/usePopover';

/** The floating panel of Select, DatePicker and ColorPicker: portalled to <body>, placed by `usePopoverAnchor`. */
export default function Popover({ anchor, className, children }: { anchor: PopoverAnchor; className: string; children: ReactNode }) {
  return createPortal(
    <div className={cx('popover', className)} ref={anchor.popoverRef} style={anchor.position ?? { visibility: 'hidden' }}>
      {children}
    </div>,
    document.body
  );
}

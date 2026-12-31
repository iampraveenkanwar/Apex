import React, { useEffect } from 'react';
import { ApexIcon } from '../icons/Icons';

export interface SheetModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly subtitle?: string;
  readonly headerRight?: React.ReactNode;
  readonly footer?: React.ReactNode;
  readonly children: React.ReactNode;
  readonly ariaLabel?: string;
}

export function SheetModal({
  open,
  onClose,
  title,
  subtitle,
  headerRight,
  footer,
  children,
  ariaLabel,
}: SheetModalProps): React.ReactElement | null {
  useEffect(() => {
    if (!open || typeof document === 'undefined') {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="apex-sheet-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="apex-sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title}
      >
        <div className="apex-sheet-handle" aria-hidden="true" />
        <div className="apex-sheet-header">
          <div className="apex-flex-1">
            <h2 className="apex-sheet-title">{title}</h2>
            {subtitle ? <p className="apex-sheet-subtitle">{subtitle}</p> : null}
          </div>
          <div className="apex-row-start">
            {headerRight}
            <button
              type="button"
              className="apex-icon-btn"
              onClick={onClose}
              aria-label={`Close ${title}`}
            >
              <ApexIcon name="close" size={20} />
            </button>
          </div>
        </div>

        <div className="apex-sheet-body">{children}</div>

        {footer ? <div className="apex-sheet-footer">{footer}</div> : null}
      </div>
    </div>
  );
}

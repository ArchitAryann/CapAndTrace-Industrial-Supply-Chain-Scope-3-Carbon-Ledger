import React, { useEffect, useRef } from 'react';
import {
  BookOpen,
  CheckSquare,
  HelpCircle,
  Info,
  LayoutGrid,
  ListOrdered,
  Shield,
  X,
} from 'lucide-react';
import { PAGE_INFO_GUIDES, type PageGuideKey } from '../data/pageInfoGuides';
import type { Role } from '../types/domain';

export interface PageInfoPanelProps {
  isOpen: boolean;
  onClose: () => void;
  guideKey: PageGuideKey;
  userRole?: Role;
}

export const PageInfoPanel: React.FC<PageInfoPanelProps> = ({
  isOpen,
  onClose,
  guideKey,
  userRole,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const guide = PAGE_INFO_GUIDES[guideKey] ?? PAGE_INFO_GUIDES['business-home'];
  const roleNote = userRole ? guide.roleNotes?.[userRole] : undefined;

  // Keep closed drawer out of keyboard tab order while allowing smooth slide-out.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.inert = !isOpen;
  }, [isOpen]);

  // Move focus into the dialog on open and return it to the trigger on close.
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const frame = window.requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });
      wasOpenRef.current = true;
      return () => window.cancelAnimationFrame(frame);
    }

    if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    }
  }, [isOpen]);

  // Close when pressing Escape.
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Reset scroll to the top whenever opening or switching to another page guide.
  useEffect(() => {
    if (isOpen && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [isOpen, guideKey]);

  return (
    <div
      ref={containerRef}
      className={`no-print fixed inset-0 z-[60] ${isOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
      aria-hidden={!isOpen}
    >
      {/* Dimmed backdrop — keeps the underlying page visible and dismisses on click */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`absolute inset-0 bg-slate-950/35 backdrop-blur-[1px] transition-opacity duration-200 ease-out motion-reduce:transition-none ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Right-side slide-in drawer */}
      <aside
        id="page-info-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="page-info-panel-title"
        className={`absolute top-0 right-0 bottom-0 w-full sm:w-[440px] lg:w-[480px] max-w-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col transform transition-transform duration-200 ease-out motion-reduce:transition-none ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Fixed Header */}
        <header className="shrink-0 px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Page guide · {guide.sectionLabel}</span>
            </p>
            <h2
              id="page-info-panel-title"
              className="text-lg font-bold tracking-tight text-slate-900 dark:text-white mt-0.5 leading-snug"
            >
              {guide.title}
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            tabIndex={isOpen ? 0 : -1}
            aria-label="Close page guide"
            className="w-10 h-10 -mr-2 -mt-1 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        {/* Optional Role-Specific Note */}
        {roleNote && (
          <div className="shrink-0 px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <Shield
              className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p>{roleNote}</p>
          </div>
        )}

        {/* Independently Scrollable Body */}
        <div
          ref={bodyRef}
          className="flex-1 overflow-y-auto overscroll-contain px-6 py-5 divide-y divide-slate-200/80 dark:divide-slate-800"
        >
          {/* What is this page? */}
          <section className="pb-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-2">
              <HelpCircle
                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <span>What is this page?</span>
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {guide.summary}
            </p>
          </section>

          {/* What can you do here? */}
          <section className="py-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-2.5">
              <CheckSquare
                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <span>What can you do here?</span>
            </h3>
            <ul className="space-y-2 text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {guide.whatYouCanDo.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 mt-2 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* What information will you find? */}
          <section className="py-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-2.5">
              <LayoutGrid
                className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0"
                aria-hidden="true"
              />
              <span>What information will you find?</span>
            </h3>
            <ul className="space-y-2 text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {guide.whatYouWillFind.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 mt-2 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* How does it work? */}
          {guide.howItWorks.length > 0 && (
            <section className="py-5">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-3">
                <ListOrdered
                  className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0"
                  aria-hidden="true"
                />
                <span>How does it work?</span>
              </h3>
              <ol className="space-y-2.5 text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {guide.howItWorks.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <span className="text-xs font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 w-5 pt-0.5 shrink-0">
                      {idx + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Important terms */}
          {guide.importantTerms.length > 0 && (
            <section className="pt-5 pb-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-3">
                <BookOpen
                  className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0"
                  aria-hidden="true"
                />
                <span>Important terms</span>
              </h3>
              <dl className="space-y-3">
                {guide.importantTerms.map((entry) => (
                  <div key={entry.term}>
                    <dt className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                      {entry.term}
                    </dt>
                    <dd className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5">
                      {entry.meaning}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>

        {/* Quiet Footer */}
        <footer className="shrink-0 px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span>Your filters and entries stay untouched while reading.</span>
          <span className="hidden sm:inline shrink-0 font-mono">Esc</span>
        </footer>
      </aside>
    </div>
  );
};

export interface PageInfoButtonProps {
  onClick: () => void;
  isOpen?: boolean;
  label?: string;
  className?: string;
  variant?: 'toolbar' | 'compact';
  onMouseDown?: React.MouseEventHandler<HTMLButtonElement>;
}

export const PageInfoButton: React.FC<PageInfoButtonProps> = ({
  onClick,
  isOpen = false,
  label = 'Open page guide',
  className = '',
  variant = 'toolbar',
  onMouseDown,
}) => {
  const baseClass =
    variant === 'compact'
      ? 'inline-flex items-center justify-center p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 shrink-0'
      : `inline-flex items-center justify-center p-2 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 shrink-0 ${
          isOpen
            ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`;

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseDown={onMouseDown}
      aria-label={label}
      aria-expanded={isOpen}
      aria-controls="page-info-panel"
      title="Page guide"
      className={`${baseClass} ${className}`.trim()}
    >
      <Info className={variant === 'compact' ? 'w-3.5 h-3.5' : 'w-4 h-4'} aria-hidden="true" />
    </button>
  );
};

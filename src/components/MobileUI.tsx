import React, { useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, Share, Smartphone, X } from 'lucide-react';
import { useFeedback } from '../context/FeedbackContext';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  fullScreenMobile?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  fullScreenMobile = false,
  footer,
  children,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4 bg-black/55 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative z-10 w-full bg-white dark:bg-slate-900 border-t md:border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-sheet-up ${
          fullScreenMobile
            ? 'h-[100dvh] md:h-auto md:max-h-[90vh] md:max-w-2xl md:rounded-2xl pt-safe'
            : 'max-h-[88dvh] md:max-w-lg rounded-t-3xl md:rounded-2xl'
        }`}
      >
        {/* Drag handle pill on mobile bottom sheets */}
        {!fullScreenMobile && (
          <div className="flex justify-center pt-2.5 pb-1 md:hidden shrink-0">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
          </div>
        )}

        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="touch-target flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {footer && (
          <div className="px-5 py-3.5 pb-safe border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function CardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse space-y-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-5 w-16 rounded-full bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="h-3 w-52 rounded bg-slate-100 dark:bg-slate-800/70" />
          <div className="flex gap-2 pt-1">
            <div className="h-8 w-20 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-8 w-24 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PullToRefresh({
  onRefresh,
  children,
}: {
  onRefresh: () => Promise<void> | void;
  children: React.ReactNode;
}) {
  const { vibrate } = useFeedback();
  const startY = useRef<number | null>(null);
  const [pullDist, setPullDist] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const onTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY <= 4 && !refreshing) {
      startY.current = e.touches[0].clientY;
    } else {
      startY.current = null;
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (startY.current === null || refreshing) return;
    const diff = e.touches[0].clientY - startY.current;
    if (diff > 10 && window.scrollY <= 4) {
      setPullDist(Math.min(80, Math.round(diff * 0.45)));
    }
  };

  const onTouchEnd = async () => {
    if (pullDist >= 56 && !refreshing) {
      setRefreshing(true);
      vibrate(14);
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
      }
    }
    startY.current = null;
    setPullDist(0);
  };

  return (
    <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      {(pullDist > 12 || refreshing) && (
        <div
          className="flex items-center justify-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 transition-all overflow-hidden"
          style={{ height: refreshing ? 36 : Math.min(40, pullDist) }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : pullDist >= 56 ? 'Release to refresh' : 'Pull to refresh'}</span>
        </div>
      )}
      {children}
    </div>
  );
}

export function PwaInstallBanner({ compact = false }: { compact?: boolean }) {
  const { canInstall, promptInstall, isStandalone, isIosSafari } = useFeedback();
  const [dismissed, setDismissed] = useState(false);

  if (isStandalone || dismissed) return null;
  if (!canInstall && !isIosSafari) return null;

  return (
    <div
      className={`rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-gradient-to-r from-indigo-50 to-violet-50 dark:from-indigo-950/50 dark:to-violet-950/40 ${
        compact ? 'p-3' : 'p-4'
      } flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
    >
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
          <Smartphone className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-bold text-slate-900 dark:text-white">Install ClientKhata App</div>
          {canInstall ? (
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Add ClientKhata to your home screen for full-screen mobile access and instant launch.
            </p>
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 flex flex-wrap items-center gap-1">
              On iPhone/iPad: tap <Share className="w-3.5 h-3.5 inline text-indigo-600" /> <strong>Share</strong> and choose{' '}
              <strong>Add to Home Screen</strong>.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
        {canInstall && (
          <button
            type="button"
            onClick={promptInstall}
            className="touch-target inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Download className="w-4 h-4" /> Install App
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="touch-target px-2.5 py-2 rounded-xl text-xs text-slate-500 hover:bg-white/60 dark:hover:bg-slate-800 cursor-pointer"
        >
          Later
        </button>
      </div>
    </div>
  );
}

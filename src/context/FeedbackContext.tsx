import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface FeedbackContextValue {
  toast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  vibrate: (pattern?: number | number[]) => void;
  isOffline: boolean;
  isReadOnlyCache: boolean;
  canInstall: boolean;
  isStandalone: boolean;
  isIosSafari: boolean;
  promptInstall: () => Promise<void>;
  swUpdateReady: boolean;
  applySwUpdate: () => void;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [isReadOnlyCache, setIsReadOnlyCache] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches || (window.navigator as any).standalone === true);

  const isIosSafari =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(window as any).MSStream;

  const vibrate = useCallback((pattern: number | number[] = 14) => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // unsupported
    }
  }, []);

  const toast = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'success') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      if (tone === 'success') vibrate(12);
      else if (tone === 'error') vibrate([20, 40, 20]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    [vibrate]
  );

  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      setIsReadOnlyCache(false);
    };
    const onOffline = () => setIsOffline(true);
    const onReadOnly = (e: Event) => {
      const val = Boolean((e as CustomEvent).detail);
      setIsReadOnlyCache(val);
    };
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      toast('ClientKhata installed on your device!');
    };
    const onSwUpdate = (e: Event) => {
      const worker = (e as CustomEvent<ServiceWorker>).detail;
      if (worker) {
        setWaitingWorker(worker);
        setSwUpdateReady(true);
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('clientkhata:offline-readonly', onReadOnly);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener('clientkhata:sw-update', onSwUpdate);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('clientkhata:offline-readonly', onReadOnly);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener('clientkhata:sw-update', onSwUpdate);
    };
  }, [toast]);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  }, [deferredPrompt]);

  const applySwUpdate = useCallback(() => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  }, [waitingWorker]);

  return (
    <FeedbackContext.Provider
      value={{
        toast,
        vibrate,
        isOffline,
        isReadOnlyCache,
        canInstall: Boolean(deferredPrompt) && !isStandalone,
        isStandalone,
        isIosSafari,
        promptInstall,
        swUpdateReady,
        applySwUpdate,
      }}
    >
      {children}

      {/* Floating Toasts (positioned safely above mobile bottom tab bar) */}
      <div className="fixed bottom-20 md:bottom-5 right-4 left-4 md:left-auto md:w-96 z-50 flex flex-col gap-2 pointer-events-none pb-safe">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl border text-xs font-medium animate-sheet-up ${
              t.tone === 'error'
                ? 'bg-rose-600 text-white border-rose-500'
                : t.tone === 'info'
                  ? 'bg-slate-900 text-white border-slate-700'
                  : 'bg-emerald-600 text-white border-emerald-500'
            }`}
          >
            {t.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : t.tone === 'info' ? (
              <Info className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span className="flex-1">{t.message}</span>
            <button
              type="button"
              aria-label="Close notification"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback must be used inside FeedbackProvider');
  return ctx;
}

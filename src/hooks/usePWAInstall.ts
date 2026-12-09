import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Module-level singleton store so lazily mounted components (e.g. mobile bottom sheets)
// never miss the early browser `beforeinstallprompt` event.
let capturedPrompt: BeforeInstallPromptEvent | null = null;
let capturedInstalled = false;
let initialized = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const fn of listeners) {
    fn();
  }
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isAppleTouch =
    /iphone|ipad|ipod/.test(ua) ||
    (ua.includes('macintosh') && navigator.maxTouchPoints > 1);
  return isAppleTouch;
}

function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function ensureGlobalListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  capturedInstalled = detectStandalone();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    capturedPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    capturedInstalled = true;
    capturedPrompt = null;
    notifyListeners();
  });
}

// Start listening immediately when module is imported
ensureGlobalListeners();

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [isIOS] = useState(() => detectIOS());
  const [isInIframe] = useState(() => detectInIframe());

  useEffect(() => {
    ensureGlobalListeners();
    const onChange = () => setTick((t) => t + 1);
    listeners.add(onChange);
    // Sync standalone status in case display-mode changed
    const nextStandalone = detectStandalone();
    if (nextStandalone !== capturedInstalled) {
      capturedInstalled = nextStandalone;
      onChange();
    }
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  const install = async () => {
    if (!capturedPrompt) return false;
    await capturedPrompt.prompt();
    const { outcome } = await capturedPrompt.userChoice;
    if (outcome === 'accepted') {
      capturedInstalled = true;
      capturedPrompt = null;
      notifyListeners();
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!capturedPrompt,
    isInstalled: capturedInstalled,
    isIOS,
    isInIframe,
    install,
  };
}

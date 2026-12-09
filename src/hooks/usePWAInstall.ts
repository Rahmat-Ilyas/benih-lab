import { useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWANavigator extends Navigator {
  standalone?: boolean;
  getInstalledRelatedApps?: () => Promise<{ platform: string }[]>;
}

// Module-level singleton store so lazily mounted components (e.g. mobile bottom sheets)
// never miss the early browser `beforeinstallprompt` event.
let capturedPrompt: BeforeInstallPromptEvent | null = null;
let capturedInstalled = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyListeners() {
  for (const fn of listeners) {
    fn();
  }
}

function markInstalled() {
  if (capturedInstalled) return;
  capturedInstalled = true;
  capturedPrompt = null;
  notifyListeners();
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

async function checkInstalledRelatedApps(navigator: PWANavigator) {
  try {
    const apps = await navigator.getInstalledRelatedApps?.();
    if (apps?.some((app) => app.platform === 'webapp')) {
      markInstalled();
    }
  } catch {
    // The browser may restrict this check. The install events still work independently.
  }
}

if (typeof window !== 'undefined') {
  const navigator = window.navigator as PWANavigator;
  const standalone = window.matchMedia('(display-mode: standalone)');
  if (standalone.matches || navigator.standalone === true) {
    markInstalled();
  }
  standalone.addEventListener('change', (event) => {
    if (event.matches) markInstalled();
  });

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    if (capturedInstalled) return;
    capturedPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', markInstalled);

  if (!capturedInstalled && !detectInIframe() && navigator.getInstalledRelatedApps) {
    void checkInstalledRelatedApps(navigator);
    document.addEventListener('visibilitychange', () => {
      if (!capturedInstalled && document.visibilityState === 'visible') {
        void checkInstalledRelatedApps(navigator);
      }
    });
  }
}

async function install() {
  const prompt = capturedPrompt;
  if (!prompt) return false;
  capturedPrompt = null;
  try {
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') {
      markInstalled();
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    notifyListeners();
  }
}

export function usePWAInstall() {
  const isInstalled = useSyncExternalStore(subscribe, () => capturedInstalled, () => false);
  const isInstallable = useSyncExternalStore(subscribe, () => capturedPrompt !== null, () => false);
  return { isInstalled, isInstallable, isIOS: detectIOS(), isInIframe: detectInIframe(), install };
}

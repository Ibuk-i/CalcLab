import { Capacitor } from '@capacitor/core';
import { Download, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallButton() {
  const prompt = useRef<InstallEvent | null>(null);
  const help = useRef<HTMLDialogElement>(null);
  const [hidden, setHidden] = useState(
    () =>
      Capacitor.isNativePlatform() ||
      /Electron\//.test(navigator.userAgent) ||
      !!(navigator as Navigator & { standalone?: boolean }).standalone ||
      window.matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)')
        .matches,
  );
  useEffect(() => {
    if (hidden) return;
    function ready(event: Event) {
      event.preventDefault();
      prompt.current = event as InstallEvent;
    }
    function installed() {
      prompt.current = null;
      setHidden(true);
    }
    window.addEventListener('beforeinstallprompt', ready);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', ready);
      window.removeEventListener('appinstalled', installed);
    };
  }, [hidden]);

  async function install() {
    const event = prompt.current;
    if (event) {
      prompt.current = null;
      try {
        await event.prompt();
        if ((await event.userChoice).outcome === 'accepted') setHidden(true);
        return;
      } catch {
        // A browser can withdraw an expired prompt. Offer its menu instead.
      }
    }
    help.current?.showModal();
  }

  if (hidden) return null;
  return (
    <>
      <button
        type="button"
        onClick={install}
        className="cl-brand-name flex cursor-pointer items-center gap-1 rounded-lg border border-lab-border px-2 py-2 text-xs font-semibold"
      >
        <Download size={15} /> Install
      </button>
      <dialog
        ref={help}
        aria-labelledby="install-title"
        onKeyDown={(e) => e.stopPropagation()}
        className="m-auto max-h-[85dvh] w-[min(24rem,92vw)] overflow-y-auto rounded-2xl border border-lab-border bg-lab-screen p-4 text-sm leading-relaxed text-lab-soft shadow-2xl backdrop:bg-lab-deep/70"
      >
        <div className="flex items-center justify-between">
          <h2 id="install-title" className="text-lg font-bold text-lab-ink">
            Install CalcLab
          </h2>
          <button
            type="button"
            className="cursor-pointer p-2"
            aria-label="Close install instructions"
            onClick={() => help.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <div className="mt-3 space-y-3">
          {!window.isSecureContext && (
            <p>Open the HTTPS version of CalcLab to enable offline installation.</p>
          )}
          <p>
            <strong>iPhone or iPad</strong>
            <br />
            Open in Safari, tap Share → Add to Home Screen, then Add. Enable Open as Web App if shown.
          </p>
          <p>
            <strong>Android</strong>
            <br />
            Open the browser menu and look for Install app or Add to Home screen.
          </p>
          <p>
            <strong>Computer</strong>
            <br />
            Look for the install icon in the address bar or the install option in the browser menu. In Safari
            on Mac, use File → Add to Dock.
          </p>
          <p>If no option appears, check whether CalcLab is already installed or try another browser.</p>
        </div>
      </dialog>
    </>
  );
}

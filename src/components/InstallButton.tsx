import { Capacitor, registerPlugin } from '@capacitor/core';
import { Download, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const apkUrl = 'https://github.com/Ibuk-i/CalcLab/releases/latest/download/CalcLab-Live.apk';
const versionPlugin = registerPlugin<{ installed(): Promise<{ version: string; code: number }> }>('CalcLabVersion');

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallButton() {
  const prompt = useRef<InstallEvent | null>(null);
  const help = useRef<HTMLDialogElement>(null);
  const [installed, setInstalled] = useState(
    () =>
      !!(navigator as Navigator & { standalone?: boolean }).standalone ||
      window.matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)')
        .matches,
  );
  const android = Capacitor.getPlatform() === 'android';
  const hidden = (Capacitor.isNativePlatform() && !android) || /Electron\//.test(navigator.userAgent);
  const [status, setStatus] = useState('');
  const [checking, setChecking] = useState(false);
  async function checkUpdate() {
    if (checking) return;
    setChecking(true);
    setStatus('Checking for updates…');
    try {
      if (android) {
        const response = await fetch('https://api.github.com/repos/Ibuk-i/CalcLab/releases/latest',
          { cache: 'no-store', signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error();
        const release = await response.json();
        const match = /^CalcLab v([\d.]+) · Android build (\d+)$/.exec(release.name);
        if (!match || !release.assets.some((asset: {name:string}) => asset.name === 'CalcLab-Live.apk')) throw new Error();
        // Older signed shells receive this UI via the automatic content updater.
        const local = Capacitor.isPluginAvailable('CalcLabVersion') ? await versionPlugin.installed() : null;
        setStatus(local && local.code >= Number(match[2])
          ? 'CalcLab v' + local.version + ' · Your APK is up to date.'
          : 'Update available · CalcLab v' + match[1] + ' (build ' + match[2] + ')');
      } else {
        const registration = await navigator.serviceWorker?.getRegistration();
        if (!registration || !navigator.onLine) throw new Error();
        await registration.update();
        setStatus(registration.installing || registration.waiting
          ? 'Updating CalcLab… Reopen the app when the update finishes.'
          : 'Your web app is up to date.');
      }
    } catch {
      setStatus('Could not check for updates. Connect to the internet and try again.');
    } finally {
      setChecking(false);
    }
  }
  const [canPrompt, setCanPrompt] = useState(false);
  useEffect(() => {
    if (hidden || android || installed) return;
    function ready(event: Event) {
      event.preventDefault();
      prompt.current = event as InstallEvent;
      setCanPrompt(true);
    }
    function onInstalled() {
      prompt.current = null;
      setInstalled(true);
    }
    window.addEventListener('beforeinstallprompt', ready);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', ready);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [hidden, android, installed]);

  async function install() {
    const event = prompt.current;
    if (event) {
      prompt.current = null;
      setCanPrompt(false);
      try {
        await event.prompt();
        if ((await event.userChoice).outcome === 'accepted') {
          setInstalled(true);
          help.current?.close();
        }
        return;
      } catch {
        // A browser can withdraw an expired prompt. Offer its menu instead.
      }
    }
  }

  if (hidden) return null;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          help.current?.showModal();
          if (android || installed) void checkUpdate();
        }}
        className="cl-brand-name flex cursor-pointer items-center gap-1 rounded-lg border border-lab-border px-2 py-2 text-xs font-semibold"
      >
        <Download size={15} /> {android || installed ? 'Update' : 'Install'}
      </button>
      <dialog
        ref={help}
        aria-labelledby="install-title"
        onKeyDown={(e) => e.stopPropagation()}
        className="m-auto max-h-[85dvh] w-[min(24rem,92vw)] overflow-y-auto rounded-2xl border border-lab-border bg-lab-screen p-4 text-sm leading-relaxed text-lab-soft shadow-2xl backdrop:bg-lab-deep/70"
      >
        <div className="flex items-center justify-between">
          <h2 id="install-title" className="text-lg font-bold text-lab-ink">
            {android || installed ? 'Update CalcLab' : 'Install CalcLab'}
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
          {(android || installed) && <>
            <p role="status">{status}</p>
            <button type="button" disabled={checking} onClick={checkUpdate}
              className="cursor-pointer rounded-lg border border-lab-border px-3 py-2">Check again</button>
          </>}
          <a
            href={apkUrl}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-700 p-3 font-semibold text-white hover:bg-emerald-800"
          >
            <Download size={18} /> {android ? 'Download latest APK' : 'Download APK'}
          </a>
          <p>CalcLab for Android · Latest signed release. No GitHub account required.</p>
          {android ? <p>Open the downloaded APK and confirm Update in Android. Keep CalcLab installed to preserve your data. Calculator content still updates automatically.</p> : <>
          <p className="text-xs">
            Moving from a debug build? This edition installs separately. Keep your old app until you’ve copied
            your saved work.
          </p>
          <hr className="border-lab-border" />
          {installed ? null : canPrompt ? (
            <button
              type="button"
              onClick={install}
              className="w-full cursor-pointer rounded-xl border border-lab-border bg-lab-action p-3 font-semibold text-lab-ink"
            >
              Install web app
            </button>
          ) : (
            <>
              <strong>Install the web app</strong>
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
                Look for the install icon in the address bar or the install option in the browser menu. In
                Safari on Mac, use File → Add to Dock.
              </p>
              <p>If no option appears, check whether CalcLab is already installed or try another browser.</p>
            </>
          )}
          </>}
        </div>
      </dialog>
    </>
  );
}

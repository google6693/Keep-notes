import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'bar' | 'drawer';
  onAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'bar',
  onAction,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstall = async () => {
    await install();
    onAction?.();
  };

  if (isInstallable) {
    if (variant === 'drawer') {
      return (
        <button
          type="button"
          onClick={handleInstall}
          className="flex h-12 w-full items-center gap-5 rounded-r-full px-6 text-left text-sm font-medium text-[#e8eaed] transition hover:bg-white/8 active:bg-white/10"
        >
          <Download className="h-5 w-5 text-[#fdd663]" />
          <span>Install app</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={handleInstall}
        aria-label="Install Keep Notes"
        className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#41331c] px-3.5 text-xs font-medium text-[#fdd663] transition hover:bg-[#4f3e22] active:scale-95"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        {variant === 'drawer' ? (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="flex h-12 w-full items-center gap-5 rounded-r-full px-6 text-left text-sm font-medium text-[#e8eaed] transition hover:bg-white/8"
          >
            <Download className="h-5 w-5 text-[#fdd663]" />
            <span>Install on iOS</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#5f6368]/60 px-3 text-xs font-medium text-[#e8eaed] transition hover:bg-white/8"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Install</span>
          </button>
        )}

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-3xl bg-[#2d2e30] p-6 text-[#e8eaed] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-lg font-medium">Install on iPhone or iPad</h3>
              <p className="mt-3 text-sm leading-relaxed text-[#9aa0a6]">
                1. Tap the <strong className="text-[#e8eaed]">Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong className="text-[#e8eaed]">Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-full bg-[#8ab4f8] py-2.5 text-sm font-medium text-[#202124] transition hover:opacity-90"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

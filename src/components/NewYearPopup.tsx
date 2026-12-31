import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

const STORAGE_KEY = 'keep_notes_ny_2027_seen';

function isNewYearWindow(): boolean {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth(); // 0 = Jan, 11 = Dec
  const d = now.getDate();
  return (y === 2026 && m === 11 && d === 31) || (y === 2027 && m === 0 && d === 1);
}

const SPARKS = [
  { x: '-118px', y: '-96px', color: '#ffd54f', delay: '0.1s', size: 7 },
  { x: '112px', y: '-102px', color: '#a8c7fa', delay: '0.18s', size: 6 },
  { x: '-136px', y: '-22px', color: '#ffe082', delay: '0.26s', size: 5 },
  { x: '138px', y: '-18px', color: '#c2e7ff', delay: '0.22s', size: 6 },
  { x: '-92px', y: '-134px', color: '#ffab91', delay: '0.32s', size: 5 },
  { x: '86px', y: '-138px', color: '#ffd54f', delay: '0.14s', size: 7 },
  { x: '-64px', y: '118px', color: '#ffd54f', delay: '0.28s', size: 5 },
  { x: '74px', y: '124px', color: '#a8c7fa', delay: '0.36s', size: 6 },
  { x: '-128px', y: '72px', color: '#c2e7ff', delay: '0.34s', size: 5 },
  { x: '124px', y: '68px', color: '#ffab91', delay: '0.24s', size: 6 },
  { x: '-22px', y: '-148px', color: '#fff3cd', delay: '0.08s', size: 5 },
  { x: '26px', y: '-144px', color: '#ffe082', delay: '0.38s', size: 6 },
  { x: '-108px', y: '112px', color: '#ffe082', delay: '0.42s', size: 5 },
  { x: '104px', y: '106px', color: '#ffd54f', delay: '0.3s', size: 6 },
  { x: '0px', y: '140px', color: '#a8c7fa', delay: '0.2s', size: 5 },
  { x: '-152px', y: '-58px', color: '#ffd54f', delay: '0.46s', size: 4 },
  { x: '154px', y: '-54px', color: '#fff3cd', delay: '0.4s', size: 5 },
  { x: '-146px', y: '28px', color: '#ffab91', delay: '0.44s', size: 4 },
  { x: '148px', y: '34px', color: '#ffe082', delay: '0.16s', size: 5 },
  { x: '-44px', y: '-122px', color: '#c2e7ff', delay: '0.28s', size: 4 },
] as const;

export const NewYearPopup: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!isNewYearWindow()) return;
    try {
      if (localStorage.getItem(STORAGE_KEY) === '1') return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        if (localStorage.getItem(STORAGE_KEY) === '1') return;
        localStorage.setItem(STORAGE_KEY, '1');
      } catch {
        return;
      }
      setVisible(true);
    }, 2850);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setClosing(true);
        window.setTimeout(() => setVisible(false), 260);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [visible]);

  const dismiss = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => setVisible(false), 260);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Happy New Year"
      onClick={dismiss}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-5 backdrop-blur-md transition-opacity duration-250 ${
        closing ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-[340px] ${
          closing ? 'animate-ny-exit' : 'animate-ny-enter'
        }`}
      >
        {/* Radial spark bursts */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 h-0 w-0"
        >
          {SPARKS.map((spark, i) => (
            <span
              key={i}
              style={
                {
                  '--sx': spark.x,
                  '--sy': spark.y,
                  width: `${spark.size}px`,
                  height: `${spark.size}px`,
                  backgroundColor: spark.color,
                  boxShadow: `0 0 12px ${spark.color}`,
                  animationDelay: spark.delay,
                } as React.CSSProperties
              }
              className="animate-ny-spark absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 rounded-full"
            />
          ))}
        </div>

        {/* Glowing ambient halo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-[32px] bg-gradient-to-br from-[#ffd54f]/45 via-[#a8c7fa]/30 to-[#ffab91]/40 opacity-80 blur-xl"
        />

        {/* Card */}
        <div className="relative overflow-hidden rounded-[28px] border border-[#ffd54f]/30 bg-gradient-to-b from-[#1f2026] via-[#1a1b20] to-[#131418] px-6 pt-8 pb-7 text-center shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
          <div
            aria-hidden="true"
            className="animate-ny-sheen pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-[#ffe082]/10 to-transparent"
          />

          <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#ffd54f]/25 to-[#ffab91]/15 ring-1 ring-[#ffd54f]/40">
            <div className="animate-ny-pulse absolute inset-0 rounded-full ring-2 ring-[#ffd54f]/30" />
            <Sparkles className="h-7 w-7 text-[#ffd54f]" strokeWidth={1.8} />
          </div>

          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#ffd54f]/90 uppercase">
            Welcome 2027
          </p>

          <h2 className="font-display animate-ny-text mt-2 bg-gradient-to-r from-[#fff4cc] via-[#ffd54f] to-[#a8c7fa] bg-[length:220%_100%] bg-clip-text text-[29px] leading-tight font-bold tracking-tight text-transparent">
            Happy New Year
          </h2>

          <p className="mx-auto mt-3 max-w-[260px] text-[13.5px] leading-relaxed text-[#c4c7c5]">
            Wishing you a bright, peaceful, and wonderful year ahead.
          </p>

          <button
            type="button"
            onClick={dismiss}
            className="mt-6 w-full rounded-full bg-gradient-to-r from-[#ffd54f] via-[#ffca28] to-[#f4b400] py-2.5 text-[14px] font-semibold text-[#131314] shadow-[0_6px_20px_rgba(255,213,79,0.28)] transition hover:brightness-105 active:scale-[0.98]"
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
};

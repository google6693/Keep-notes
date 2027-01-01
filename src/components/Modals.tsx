import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Copy,
  CornerUpLeft,
  FileText,
  HardDrive,
  Link2,
  Mail,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Pause,
  Play,
  Printer,
  Send,
  Share2,
  Smartphone,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { SecretMessageEntry } from '../lib/crypto';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  onOpenVault?: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  onClose,
  onOpenVault,
}) => {
  const tapCountRef = useRef(0);
  const footerTapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);
  const armedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      tapCountRef.current = 0;
      footerTapCountRef.current = 0;
      armedRef.current = false;
      if (tapTimerRef.current) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
    }
  }, [open]);

  if (!open) return null;

  const resetSequence = () => {
    tapCountRef.current = 0;
    footerTapCountRef.current = 0;
    armedRef.current = false;
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
    }
  };

  const handleHeaderTap = () => {
    if (!onOpenVault) return;
    footerTapCountRef.current = 0;
    tapCountRef.current += 1;
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    if (tapCountRef.current >= 10) {
      tapCountRef.current = 0;
      armedRef.current = true;
      tapTimerRef.current = window.setTimeout(resetSequence, 6000);
      return;
    }
    tapTimerRef.current = window.setTimeout(resetSequence, 3500);
  };

  const handleFooterPrimaryTap = () => {
    if (!armedRef.current || !onOpenVault) return;
    footerTapCountRef.current += 1;
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    if (footerTapCountRef.current >= 10) {
      resetSequence();
      onClose();
      onOpenVault();
      return;
    }
    tapTimerRef.current = window.setTimeout(resetSequence, 3500);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-[#131314] text-[#e3e3e3]"
      role="dialog"
      aria-label="Account"
    >
      <header className="flex h-16 items-center justify-end px-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account modal"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3]"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-4">
        <div className="overflow-hidden rounded-[28px] bg-[#1e1f22]">
          <div
            onClick={handleHeaderTap}
            className="flex select-none items-center gap-3.5 px-5 py-5"
          >
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[#444746] p-[2px]">
              <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#282a2c]">
                <UserIcon className="h-7 w-7 text-[#c4c7c5]" />
              </div>
            </div>

            <div className="min-w-0">
              <div className="truncate text-[17px] font-medium text-[#e3e3e3]">
                Guest
              </div>
              <div className="truncate text-[13px] text-[#9aa0a6]">
                Using Keep Notes locally
              </div>
            </div>
          </div>

          <div className="h-px bg-white/8" />

          <button
            type="button"
            onClick={(e) => e.preventDefault()}
            className="flex w-full items-center gap-4 px-5 py-4 text-left text-[14.5px] font-medium text-[#e3e3e3] transition hover:bg-white/5 active:bg-white/8"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white">
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            </div>
            <span>Sign in with Google</span>
          </button>

          <div className="h-px bg-white/8" />

          <button
            type="button"
            onClick={onClose}
            className="flex w-full items-center gap-4 px-5 py-4 text-left text-[14.5px] text-[#e3e3e3] transition hover:bg-white/5"
          >
            <div className="flex h-8 w-8 items-center justify-center text-[#c4c7c5]">
              <Smartphone className="h-5 w-5" />
            </div>
            <span>Notes saved on this device</span>
          </button>
        </div>
      </div>

      <footer className="pb-safe flex justify-center gap-3 py-6 text-[12.5px] text-[#9aa0a6]">
        <span onClick={handleFooterPrimaryTap} className="select-none">
          Privacy Policy
        </span>
        <span aria-hidden="true">·</span>
        <span>Terms of Service</span>
      </footer>
    </div>
  );
};

interface ShareSheetProps {
  open: boolean;
  onClose: () => void;
  onAction: (message: string) => void;
}

export const ShareSheet: React.FC<ShareSheetProps> = ({ open, onClose, onAction }) => {
  if (!open) return null;

  const apps = [
    { label: 'WhatsApp', msg: 'Opening WhatsApp', bg: '#25D366', fg: '#ffffff', icon: MessageCircle },
    { label: 'Messages', msg: 'Opening Messages', bg: '#1A73E8', fg: '#ffffff', icon: MessageSquare },
    { label: 'Gmail', msg: 'Opening Gmail', bg: '#EA4335', fg: '#ffffff', icon: Mail },
    { label: 'Drive', msg: 'Saving to Drive', bg: '#FBBC04', fg: '#131314', icon: HardDrive },
    { label: 'Telegram', msg: 'Opening Telegram', bg: '#2AABEE', fg: '#ffffff', icon: Send },
    { label: 'Keep Notes', msg: 'Saved to Keep Notes', bg: '#34A853', fg: '#ffffff', icon: NoteAddFallback },
    { label: 'Print', msg: 'Preparing export', bg: '#5F6368', fg: '#ffffff', icon: Printer },
    { label: 'More', msg: '', bg: '#3C4043', fg: '#ffffff', icon: MoreHorizontal },
  ];

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Share note"
        className="animate-sheet-up w-full max-w-[520px] rounded-t-3xl bg-[#1e1f22] px-4 pt-2.5 pb-6 text-[#e3e3e3] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3.5 h-1 w-9 rounded-full bg-[#444746]" />

        <div className="flex items-center gap-3 border-b border-white/10 px-1 pt-1.5 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#282a2c] text-[#a8c7fa]">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[14.5px] font-medium">Share note</div>
            <div className="text-xs text-[#9aa0a6]">Choose how to share</div>
          </div>
        </div>

        <div className="flex gap-2.5 py-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              void navigator.clipboard?.writeText(window.location.href).catch(() => undefined);
              onAction('Link copied');
            }}
            className="flex flex-1 flex-col items-center gap-1.5 rounded-2xl bg-[#282a2c] px-2 py-3 text-xs transition hover:bg-[#323538]"
          >
            <Copy className="h-5 w-5 text-[#e3e3e3]" />
            <span>Copy</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              if (navigator.share) {
                void navigator
                  .share({ title: 'Keep Notes', url: window.location.href })
                  .catch(() => undefined);
              } else {
                void navigator.clipboard?.writeText(window.location.href).catch(() => undefined);
                onAction('Link copied');
              }
            }}
            className="flex flex-1 flex-col items-center gap-1.5 rounded-2xl bg-[#282a2c] px-2 py-3 text-xs transition hover:bg-[#323538]"
          >
            <Share2 className="h-5 w-5 text-[#e3e3e3]" />
            <span>Quick Share</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              void navigator.clipboard?.writeText(window.location.href).catch(() => undefined);
              onAction('Link copied');
            }}
            className="flex flex-1 flex-col items-center gap-1.5 rounded-2xl bg-[#282a2c] px-2 py-3 text-xs transition hover:bg-[#323538]"
          >
            <Link2 className="h-5 w-5 text-[#e3e3e3]" />
            <span>Copy link</span>
          </button>
        </div>

        <div className="grid grid-cols-4 gap-x-2 gap-y-3.5 pt-2 pb-1">
          {apps.map(({ label, msg, bg, fg, icon: Icon }) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                onClose();
                if (label === 'Print') {
                  try {
                    window.print();
                  } catch {
                    onAction('Print unavailable');
                  }
                  return;
                }
                if (msg) onAction(msg);
              }}
              className="flex flex-col items-center gap-2 text-[11.5px] text-[#e3e3e3]"
            >
              <div
                style={{ backgroundColor: bg, color: fg }}
                className="flex h-12 w-12 items-center justify-center rounded-full transition hover:brightness-110"
              >
                <Icon className="h-5 w-5" />
              </div>
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

function NoteAddFallback({ className }: { className?: string }) {
  return <FileText className={className} />;
}

interface TicketModalProps {
  open: boolean;
  value: string;
  error: string;
  loading: boolean;
  onChange: (v: string) => void;
  onClose: () => void;
  onSubmit: () => void;
  onBrowseTravelNotes?: () => void;
}

export const TicketModal: React.FC<TicketModalProps> = ({
  open,
  value,
  error,
  loading,
  onChange,
  onClose,
  onSubmit,
  onBrowseTravelNotes,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] rounded-3xl bg-[#1e1f22] p-5 text-[#e3e3e3] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-display text-lg font-medium">Travel Itinerary</h2>
        <p className="mt-1 text-[13px] text-[#9aa0a6]">
          Enter your Ticket ID to view saved booking notes.
        </p>
        <input
          ref={inputRef}
          type="password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSubmit();
          }}
          placeholder="Ticket ID"
          autoComplete="off"
          className="mt-3 w-full rounded-xl border border-[#444746] bg-[#131314] px-3.5 py-3 text-[15px] text-[#e3e3e3] placeholder-[#8e918f] outline-none focus:border-[#a8c7fa]"
        />
        {error && <p className="mt-2 text-[12.5px] text-[#f28b82]">{error}</p>}

        <div className="mt-4 flex items-center justify-between gap-2">
          {onBrowseTravelNotes ? (
            <button
              type="button"
              onClick={onBrowseTravelNotes}
              className="rounded-full px-3 py-2 text-[13px] font-medium text-[#c4c7c5] transition hover:bg-white/6 hover:text-[#e3e3e3]"
            >
              Travel notes
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-sm font-medium text-[#a8c7fa] transition hover:bg-[#a8c7fa]/10"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={onSubmit}
              className="rounded-full bg-[#2f4d78] px-4.5 py-2 text-sm font-medium text-[#d3e3fd] transition hover:brightness-110 disabled:opacity-60"
            >
              {loading ? 'Opening...' : 'Open'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface InfoModalProps {
  open: boolean;
  title: string;
  body: string;
  children?: React.ReactNode;
  onClose: () => void;
}

export const InfoModal: React.FC<InfoModalProps> = ({ open, title, body, children, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] rounded-3xl bg-[#1e1f22] p-5 text-[#e3e3e3] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-display text-lg font-medium">{title}</h2>
        <p className="mt-2.5 whitespace-pre-line text-[13.5px] leading-relaxed text-[#9aa0a6]">
          {body}
        </p>
        {children}
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-sm font-medium text-[#a8c7fa] transition hover:bg-[#a8c7fa]/10"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

interface SecretReaderViewProps {
  open: boolean;
  title: string;
  body: string;
  messages?: SecretMessageEntry[];
  onClose: () => void;
  onReply: (entry: SecretMessageEntry) => void;
}

function formatSentTime(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatAudioSecs(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const VoiceMessagePlayer: React.FC<{ src: string }> = ({ src }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const audio = new Audio(src);
    audioRef.current = audio;
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration)) setDuration(audio.duration);
    };
    audio.ontimeupdate = () => {
      setElapsed(audio.currentTime);
      if (audio.duration && Number.isFinite(audio.duration)) {
        setProgress(Math.min(100, (audio.currentTime / audio.duration) * 100));
      }
    };
    audio.onended = () => {
      setPlaying(false);
      setProgress(0);
      setElapsed(0);
    };
    return () => {
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    };
  }, [src]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      void audio.play().then(
        () => setPlaying(true),
        () => setPlaying(false),
      );
    }
  };

  return (
    <div
      className="mb-2.5 flex w-full max-w-[260px] items-center gap-2.5 rounded-2xl border border-white/10 bg-[#1e1f22] px-3 py-2"
      onContextMenu={(e) => e.preventDefault()}
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause' : 'Play'}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2f4d78] text-[#d3e3fd] transition hover:brightness-110 active:scale-95"
      >
        {playing ? (
          <Pause className="h-3.5 w-3.5" />
        ) : (
          <Play className="h-3.5 w-3.5 translate-x-[1px]" />
        )}
      </button>
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
        <div
          style={{ width: `${progress}%` }}
          className="h-full rounded-full bg-[#a8c7fa] transition-[width] duration-100"
        />
      </div>
      <span className="shrink-0 text-[11.5px] tabular-nums text-[#9aa0a6]">
        {formatAudioSecs(playing ? elapsed : duration || elapsed)}
      </span>
    </div>
  );
};

export const VideoMessagePlayer: React.FC<{ src: string }> = ({ src }) => (
  <div
    className="mb-2.5 w-fit max-w-full overflow-hidden rounded-2xl border border-white/10 bg-black/40"
    onContextMenu={(e) => e.preventDefault()}
  >
    <video
      src={src}
      controls
      playsInline
      controlsList="nodownload noplaybackrate noremoteplayback"
      disablePictureInPicture
      onContextMenu={(e) => e.preventDefault()}
      className="block max-h-[60vh] w-auto max-w-full object-contain"
    />
  </div>
);

export const SecretReaderView: React.FC<SecretReaderViewProps> = ({
  open,
  title,
  body,
  messages,
  onClose,
  onReply,
}) => {
  const [expandedImage, setExpandedImage] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(0);

  const entries: SecretMessageEntry[] =
    messages && messages.length > 0
      ? messages
      : title || body
        ? [{ title, body }]
        : [];
  const hasMultiple = entries.length > 1;

  useEffect(() => {
    if (!open) {
      setExpandedImage(null);
      prevCountRef.current = 0;
      return;
    }
    if (entries.length > prevCountRef.current && prevCountRef.current > 0) {
      const el = scrollContainerRef.current;
      if (el) {
        requestAnimationFrame(() => {
          el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        });
      }
    }
    prevCountRef.current = entries.length;
  }, [open, entries.length]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-[#131314] select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <header className="flex h-16 items-center justify-between px-3">
        <button
          type="button"
          onClick={() => {
            setExpandedImage(null);
            onClose();
          }}
          aria-label="Back"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setExpandedImage(null);
            onClose();
          }}
          aria-label="Close note"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3]"
        >
          <X className="h-5 w-5" />
        </button>
      </header>
      <div
        ref={scrollContainerRef}
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-y-auto px-5 pt-2 pb-16"
      >
        {entries.map((entry, idx) => {
          const timeLabel = hasMultiple ? formatSentTime(entry.sentAt) : null;
          const replyPreview = entry.replyTo
            ? [entry.replyTo.title, entry.replyTo.body].filter(Boolean).join(' — ')
            : '';
          return (
            <div
              key={`${entry.sentAt ?? 'msg'}-${idx}`}
              className={
                idx > 0 ? 'mt-5 border-t border-white/10 pt-5' : ''
              }
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-[#8e918f]">
                  {timeLabel ?? ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setExpandedImage(null);
                    onReply(entry);
                  }}
                  aria-label="Note"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#8e918f] transition hover:bg-white/8 hover:text-[#e3e3e3] active:scale-95"
                >
                  <CornerUpLeft className="h-3.5 w-3.5" />
                </button>
              </div>
              {replyPreview && (
                <div className="mb-2.5 line-clamp-2 rounded-r-md border-l-2 border-[#a8c7fa]/60 bg-white/[0.04] px-2.5 py-1.5 text-[12.5px] leading-snug text-[#9aa0a6]">
                  {replyPreview}
                </div>
              )}
              {entry.image && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setExpandedImage(entry.image ?? null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setExpandedImage(entry.image ?? null);
                    }
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  className="mb-2.5 w-fit max-w-full cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-black/30"
                >
                  <img
                    src={entry.image}
                    alt=""
                    draggable={false}
                    onContextMenu={(e) => e.preventDefault()}
                    className="pointer-events-none block max-h-[60vh] w-auto max-w-full select-none object-contain"
                  />
                </div>
              )}
              {entry.video && <VideoMessagePlayer src={entry.video} />}
              {entry.audio && <VoiceMessagePlayer src={entry.audio} />}
              {entry.title && (
                <div className="font-display mb-2 text-[22px] font-medium text-[#e3e3e3]">
                  {entry.title}
                </div>
              )}
              {entry.body && (
                <div className="whitespace-pre-wrap break-words text-base leading-relaxed text-[#e3e3e3] select-text">
                  {entry.body}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {expandedImage && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/95 p-3"
          onClick={() => setExpandedImage(null)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <button
            type="button"
            onClick={() => setExpandedImage(null)}
            aria-label="Close image"
            className="absolute top-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#e3e3e3] hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={expandedImage}
            alt=""
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
            className="pointer-events-none max-h-[92vh] max-w-full select-none rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
};

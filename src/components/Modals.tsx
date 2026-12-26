import React, { useEffect, useRef } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Copy,
  FileText,
  HardDrive,
  Link2,
  LogOut,
  Mail,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Printer,
  Send,
  Share2,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';

interface AccountModalProps {
  open: boolean;
  user: User | null;
  onClose: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  user,
  onClose,
  onSignIn,
  onSignOut,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] rounded-3xl bg-[#2d2e30] p-5 text-[#e8eaed] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#9aa0a6] hover:bg-white/8 hover:text-[#e8eaed]"
          >
            <X className="h-5 w-5" />
          </button>
          <span className="font-display text-lg font-medium tracking-tight">Keep Notes</span>
          <div className="w-10" />
        </div>

        <div className="overflow-hidden rounded-2xl bg-[#202124]">
          <div className="flex items-center gap-3 px-4 py-3.5">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Account avatar'}
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#3c4043] text-[#e8eaed]">
                <UserIcon className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-[#e8eaed]">
                {user ? user.displayName || 'Google User' : 'Guest'}
              </div>
              <div className="truncate text-xs text-[#9aa0a6]">
                {user ? user.email : 'Using Keep Notes without an account'}
              </div>
            </div>
          </div>

          <div className="px-4 pb-3.5 pl-[64px]">
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#5f6368] px-3.5 py-1.5 text-xs font-medium text-[#e8eaed] transition hover:bg-white/8"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="rounded-full border border-[#5f6368] px-4 py-1.5 text-xs font-medium text-[#e8eaed] transition hover:bg-white/8"
              >
                Sign in with Google
              </button>
            )}
          </div>

          <div className="h-px bg-white/10" />

          <button
            type="button"
            onClick={user ? onClose : onSignIn}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[13.5px] text-[#e8eaed] transition hover:bg-white/5"
          >
            <UserPlus className="mx-1.5 h-5 w-5 text-[#9aa0a6]" />
            <span>{user ? 'Cloud sync active' : 'Add account'}</span>
          </button>
        </div>

        <div className="mt-3.5 flex justify-center gap-2.5 text-[11.5px] text-[#9aa0a6]">
          <span>Privacy Policy</span>
          <span aria-hidden="true">·</span>
          <span>Terms of Service</span>
        </div>
      </div>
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
    { label: 'Drive', msg: 'Saving to Drive', bg: '#FBBC04', fg: '#202124', icon: HardDrive },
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
        className="animate-sheet-up w-full max-w-[520px] rounded-t-3xl bg-[#28292c] px-4 pt-2.5 pb-6 text-[#e8eaed] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3.5 h-1 w-9 rounded-full bg-[#5f6368]" />

        <div className="flex items-center gap-3 border-b border-white/10 px-1 pt-1.5 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#35373b] text-[#fdd663]">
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
              onAction('Copied');
            }}
            className="flex flex-1 flex-col items-center gap-1.5 rounded-2xl bg-[#35373b] px-2 py-3 text-xs transition hover:bg-[#3f4146]"
          >
            <Copy className="h-5 w-5 text-[#e8eaed]" />
            <span>Copy</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onAction('Quick Share ready');
            }}
            className="flex flex-1 flex-col items-center gap-1.5 rounded-2xl bg-[#35373b] px-2 py-3 text-xs transition hover:bg-[#3f4146]"
          >
            <Share2 className="h-5 w-5 text-[#e8eaed]" />
            <span>Quick Share</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onAction('Link copied');
            }}
            className="flex flex-1 flex-col items-center gap-1.5 rounded-2xl bg-[#35373b] px-2 py-3 text-xs transition hover:bg-[#3f4146]"
          >
            <Link2 className="h-5 w-5 text-[#e8eaed]" />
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
                if (msg) onAction(msg);
              }}
              className="flex flex-col items-center gap-2 text-[11.5px] text-[#e8eaed]"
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
}

export const TicketModal: React.FC<TicketModalProps> = ({
  open,
  value,
  error,
  loading,
  onChange,
  onClose,
  onSubmit,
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
        className="w-full max-w-[360px] rounded-3xl bg-[#2d2e30] p-5 text-[#e8eaed] shadow-2xl"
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
          className="mt-3 w-full rounded-lg border border-[#5f6368] bg-[#202124] px-3.5 py-3 text-[15px] text-[#e8eaed] placeholder-[#9aa0a6] outline-none focus:border-[#8ab4f8]"
        />
        {error && <p className="mt-2 text-[12.5px] text-[#f28b82]">{error}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-sm font-medium text-[#8ab4f8] transition hover:bg-[#8ab4f8]/10"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onSubmit}
            className="rounded-full bg-[#8ab4f8] px-4.5 py-2 text-sm font-medium text-[#202124] transition hover:opacity-90 disabled:opacity-60"
          >
            {loading ? 'Opening...' : 'Open'}
          </button>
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
        className="w-full max-w-[360px] rounded-3xl bg-[#2d2e30] p-5 text-[#e8eaed] shadow-2xl"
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
            className="rounded-full px-4 py-2 text-sm font-medium text-[#8ab4f8] transition hover:bg-[#8ab4f8]/10"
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
  onClose: () => void;
}

export const SecretReaderView: React.FC<SecretReaderViewProps> = ({
  open,
  title,
  body,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#202124]">
      <header className="flex h-14 items-center justify-between px-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close note"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
        >
          <X className="h-5 w-5" />
        </button>
      </header>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-y-auto px-5 pt-2 pb-16">
        <div className="font-display mb-3.5 min-h-[28px] text-[22px] font-medium text-[#e8eaed]">
          {title}
        </div>
        <div className="whitespace-pre-wrap break-words text-base leading-relaxed text-[#e8eaed]">
          {body}
        </div>
      </div>
    </div>
  );
};

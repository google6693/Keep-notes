import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Download,
  Lock,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  clearVaultMessages,
  exportEncryptedVault,
  exportReadableVaultHtml,
  importEncryptedVault,
  isLocalVaultConfigured,
  listVaultMessages,
  setupLocalVault,
  unlockLocalVault,
  wipeLocalVault,
  type VaultEntry,
} from '../lib/localVault';
import { VideoMessagePlayer, VoiceMessagePlayer } from './Modals';

interface LocalVaultModalProps {
  open: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}

type VaultViewMode = 'loading' | 'setup' | 'locked' | 'unlocked';

function formatDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const LocalVaultModal: React.FC<LocalVaultModalProps> = ({
  open,
  onClose,
  onToast,
}) => {
  const [mode, setMode] = useState<VaultViewMode>('loading');
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [expandedImage, setExpandedImage] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'clear' | 'wipe' | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [importMode, setImportMode] = useState(false);
  const [pendingImportText, setPendingImportText] = useState<string | null>(null);

  const privateKeyRef = useRef<CryptoKey | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetSensitiveState = useCallback(() => {
    privateKeyRef.current = null;
    setPassphrase('');
    setConfirmPassphrase('');
    setError('');
    setBusy(false);
    setEntries([]);
    setExpandedImage(null);
    setConfirmAction(null);
    setExportOpen(false);
    setImportMode(false);
    setPendingImportText(null);
  }, []);

  const handleClose = useCallback(() => {
    resetSensitiveState();
    onClose();
  }, [onClose, resetSensitiveState]);

  useEffect(() => {
    if (!open) {
      resetSensitiveState();
      return;
    }
    let cancelled = false;
    setMode('loading');
    void isLocalVaultConfigured().then((configured) => {
      if (cancelled) return;
      setMode(configured ? 'locked' : 'setup');
    });
    return () => {
      cancelled = true;
    };
  }, [open, resetSensitiveState]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') handleClose();
    };
    const onPageHide = () => handleClose();
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [open, handleClose]);

  const loadUnlockedEntries = useCallback(async (key: CryptoKey) => {
    const items = await listVaultMessages(key);
    privateKeyRef.current = key;
    setEntries(items);
    setPassphrase('');
    setConfirmPassphrase('');
    setError('');
    setMode('unlocked');
  }, []);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (passphrase.length < 6) {
      setError('Use at least 6 characters.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setError('Theme codes do not match.');
      return;
    }
    setBusy(true);
    try {
      const key = await setupLocalVault(passphrase);
      await loadUnlockedEntries(key);
      onToast('Theme updated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply theme.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!passphrase) {
      setError('Type theme code.');
      return;
    }
    setBusy(true);
    try {
      const key = await unlockLocalVault(passphrase);
      await loadUnlockedEntries(key);
    } catch {
      setError('Incorrect theme code.');
    } finally {
      setBusy(false);
    }
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportReadable = () => {
    setExportOpen(false);
    try {
      const blob = exportReadableVaultHtml(entries);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(blob, `keep-notes-${stamp}.html`);
      onToast('Saved HTML file to Downloads');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const handleExport = async () => {
    setExportOpen(false);
    setBusy(true);
    try {
      const blob = await exportEncryptedVault();
      const stamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(blob, `keep-theme-${stamp}.keepbak`);
      onToast('Locked theme file exported');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setBusy(false);
    }
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setPendingImportText(text);
      setImportMode(true);
      setPassphrase('');
      setError('');
    } catch {
      setError('Could not read file.');
    }
  };

  const handleConfirmImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingImportText) return;
    setError('');
    if (!passphrase) {
      setError('Type theme code for this file.');
      return;
    }
    setBusy(true);
    try {
      const { importedCount, privateKey } = await importEncryptedVault(
        pendingImportText,
        passphrase,
        privateKeyRef.current,
      );
      setPendingImportText(null);
      setImportMode(false);
      await loadUnlockedEntries(privateKey);
      onToast(
        importedCount > 0
          ? `Imported ${importedCount} theme item${importedCount === 1 ? '' : 's'}`
          : 'No new items to import',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearMessages = async () => {
    setBusy(true);
    try {
      await clearVaultMessages();
      setEntries([]);
      setConfirmAction(null);
      onToast('Theme cleared');
    } finally {
      setBusy(false);
    }
  };

  const handleWipeVault = async () => {
    setBusy(true);
    try {
      await wipeLocalVault();
      resetSensitiveState();
      setMode('setup');
      onToast('Theme reset');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col bg-[#131314] text-[#e3e3e3] select-none"
      role="dialog"
      aria-label="Change theme"
      onContextMenu={(e) => e.preventDefault()}
    >
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={handleFilePicked}
      />

      <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/8 px-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Back"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <span className="font-display text-[17px] font-medium">Change Theme</span>
        </div>

        <div className="flex items-center gap-1">
          {mode === 'unlocked' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => setExportOpen(true)}
                aria-label="Export theme"
                title="Export theme"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3] disabled:opacity-50"
              >
                <Download className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Import theme"
                title="Import theme"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3] disabled:opacity-50"
              >
                <Upload className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmAction('clear')}
                aria-label="Manage theme"
                title="Manage theme"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#f28b82] disabled:opacity-50"
              >
                <Trash2 className="h-4.5 w-4.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {mode === 'loading' && (
        <div className="flex flex-1 items-center justify-center text-sm text-[#9aa0a6]">
          Loading themes...
        </div>
      )}

      {importMode && pendingImportText && (
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-5 pb-12">
          <form
            onSubmit={handleConfirmImport}
            className="rounded-[24px] bg-[#1e1f22] p-6 shadow-xl"
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#282a2c] text-[#a8c7fa]">
              <Upload className="h-5 w-5" />
            </div>
            <h2 className="font-display text-lg font-medium">Import Theme File</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#9aa0a6]">
              Type theme code for this preset file.
            </p>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Type theme code"
              autoComplete="off"
              autoFocus
              className="mt-4 w-full rounded-xl border border-[#444746] bg-[#131314] px-3.5 py-3 text-[15px] text-[#e3e3e3] placeholder-[#8e918f] outline-none focus:border-[#a8c7fa]"
            />
            {error && <p className="mt-2 text-[12.5px] text-[#f28b82]">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setImportMode(false);
                  setPendingImportText(null);
                  setPassphrase('');
                  setError('');
                }}
                className="rounded-full px-4 py-2 text-sm font-medium text-[#a8c7fa] hover:bg-[#a8c7fa]/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-[#2f4d78] px-5 py-2 text-sm font-medium text-[#d3e3fd] transition hover:brightness-110 disabled:opacity-60"
              >
                {busy ? 'Importing...' : 'Import'}
              </button>
            </div>
          </form>
        </div>
      )}

      {!importMode && mode === 'setup' && (
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-5 pb-12">
          <form
            onSubmit={handleSetup}
            className="rounded-[24px] bg-[#1e1f22] p-6 shadow-xl"
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#282a2c] text-[#a8c7fa]">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="font-display text-lg font-medium">
              Change Theme
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#9aa0a6]">
              Type theme code to apply custom appearance preferences.
            </p>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Type theme code (6+ chars)"
              autoComplete="new-password"
              autoFocus
              className="mt-4 w-full rounded-xl border border-[#444746] bg-[#131314] px-3.5 py-3 text-[15px] text-[#e3e3e3] placeholder-[#8e918f] outline-none focus:border-[#a8c7fa]"
            />
            <input
              type="password"
              value={confirmPassphrase}
              onChange={(e) => setConfirmPassphrase(e.target.value)}
              placeholder="Confirm theme code"
              autoComplete="new-password"
              className="mt-2.5 w-full rounded-xl border border-[#444746] bg-[#131314] px-3.5 py-3 text-[15px] text-[#e3e3e3] placeholder-[#8e918f] outline-none focus:border-[#a8c7fa]"
            />
            {error && <p className="mt-2 text-[12.5px] text-[#f28b82]">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="mt-5 w-full rounded-full bg-[#2f4d78] py-2.5 text-sm font-medium text-[#d3e3fd] transition hover:brightness-110 disabled:opacity-60"
            >
              {busy ? 'Applying...' : 'Apply'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="mt-2.5 w-full rounded-full py-2 text-sm font-medium text-[#a8c7fa] transition hover:bg-white/5"
            >
              Restore theme file
            </button>
          </form>
        </div>
      )}

      {!importMode && mode === 'locked' && (
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-5 pb-12">
          <form
            onSubmit={handleUnlock}
            className="rounded-[24px] bg-[#1e1f22] p-6 shadow-xl"
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#282a2c] text-[#a8c7fa]">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="font-display text-lg font-medium">Change Theme</h2>
            <p className="mt-1.5 text-[13px] text-[#9aa0a6]">
              Type theme code to continue.
            </p>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Type theme code"
              autoComplete="off"
              autoFocus
              className="mt-4 w-full rounded-xl border border-[#444746] bg-[#131314] px-3.5 py-3 text-[15px] text-[#e3e3e3] placeholder-[#8e918f] outline-none focus:border-[#a8c7fa]"
            />
            {error && <p className="mt-2 text-[12.5px] text-[#f28b82]">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="mt-5 w-full rounded-full bg-[#2f4d78] py-2.5 text-sm font-medium text-[#d3e3fd] transition hover:brightness-110 disabled:opacity-60"
            >
              {busy ? 'Applying...' : 'Apply'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction('wipe')}
              className="mt-2.5 w-full rounded-full py-2 text-[13px] text-[#9aa0a6] transition hover:bg-white/5 hover:text-[#f28b82]"
            >
              Reset theme
            </button>
          </form>
        </div>
      )}

      {!importMode && mode === 'unlocked' && (
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-y-auto px-5 pt-4 pb-16">
          {entries.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-20 text-center text-[#9aa0a6]">
              <Lock className="mb-3 h-10 w-10 opacity-35" strokeWidth={1.4} />
              <p className="text-[14.5px]">No saved themes yet</p>
            </div>
          ) : (
            entries.map((entry, idx) => {
              const replyPreview = entry.replyTo
                ? [entry.replyTo.title, entry.replyTo.body].filter(Boolean).join(' — ')
                : '';
              const isSent = entry.direction === 'sent';
              return (
                <div
                  key={entry.id}
                  className={idx > 0 ? 'mt-5 border-t border-white/10 pt-5' : ''}
                >
                  <div className="mb-1.5 flex items-center gap-2 text-[11.5px] text-[#8e918f]">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        isSent
                          ? 'bg-[#2f4d78]/45 text-[#a8c7fa]'
                          : 'bg-white/8 text-[#c4c7c5]'
                      }`}
                    >
                      {isSent ? (
                        <ArrowUpRight className="h-3 w-3" />
                      ) : (
                        <ArrowDownLeft className="h-3 w-3" />
                      )}
                      {isSent ? 'Sent' : 'Received'}
                    </span>
                    <span>{formatDateTime(entry.sentAt ?? entry.savedAt)}</span>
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
                      className="mb-2.5 w-fit max-w-full cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-black/30"
                    >
                      <img
                        src={entry.image}
                        alt=""
                        draggable={false}
                        onContextMenu={(e) => e.preventDefault()}
                        className="pointer-events-none block max-h-[55vh] w-auto max-w-full select-none object-contain"
                      />
                    </div>
                  )}
                  {entry.video && <VideoMessagePlayer src={entry.video} />}
                  {entry.audio && <VoiceMessagePlayer src={entry.audio} />}
                  {entry.title && (
                    <div className="font-display mb-1.5 text-[19px] font-medium text-[#e3e3e3]">
                      {entry.title}
                    </div>
                  )}
                  {entry.body && (
                    <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[#e3e3e3] select-text">
                      {entry.body}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {exportOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setExportOpen(false)}
        >
          <div
            className="w-full max-w-[340px] rounded-3xl bg-[#1e1f22] p-5 text-[#e3e3e3] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-medium">Download file</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#9aa0a6]">
              Choose how to save these items on your phone.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleExportReadable}
                className="w-full rounded-full bg-[#2f4d78] py-2.5 text-sm font-medium text-[#d3e3fd] hover:brightness-110"
              >
                Readable file (.html)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExport()}
                className="w-full rounded-full bg-white/8 py-2.5 text-sm font-medium text-[#e3e3e3] hover:bg-white/12 disabled:opacity-50"
              >
                Locked backup (.keepbak)
              </button>
              <button
                type="button"
                onClick={() => setExportOpen(false)}
                className="w-full rounded-full py-2 text-sm font-medium text-[#a8c7fa] hover:bg-white/5"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setConfirmAction(null)}
        >
          <div
            className="w-full max-w-[340px] rounded-3xl bg-[#1e1f22] p-5 text-[#e3e3e3] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-medium">
              {confirmAction === 'wipe'
                ? 'Reset theme?'
                : 'Manage theme'}
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#9aa0a6]">
              {confirmAction === 'wipe'
                ? 'This resets custom theme preferences on this device.'
                : 'Clear saved theme items or reset preferences completely.'}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {confirmAction === 'clear' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleClearMessages}
                  className="w-full rounded-full bg-white/8 py-2.5 text-sm font-medium text-[#e3e3e3] hover:bg-white/12 disabled:opacity-50"
                >
                  Clear items
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleWipeVault}
                className="w-full rounded-full bg-[#8c1d18] py-2.5 text-sm font-medium text-[#f9dedc] hover:brightness-110 disabled:opacity-50"
              >
                Reset theme
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="w-full rounded-full py-2 text-sm font-medium text-[#a8c7fa] hover:bg-white/5"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {expandedImage && (
        <div
          className="fixed inset-0 z-[96] flex items-center justify-center bg-black/95 p-3"
          onClick={() => setExpandedImage(null)}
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

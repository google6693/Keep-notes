import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  Archive,
  ArrowUpDown,
  Bell,
  CheckSquare,
  LayoutGrid,
  Lightbulb,
  Menu,
  Plus,
  Rows3,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import {
  INITIAL_NOTES,
  type NavSection,
  type NoteItem,
} from './data/notes';
import {
  decryptMessage,
  encryptMessage,
  isSecretDocId,
  SYNC_COLLECTION,
  type EncryptedEnvelope,
  type ReplyTarget,
  type SecretDocId,
  type SecretMessageEntry,
} from './lib/crypto';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { NavDrawer } from './components/NavDrawer';
import { NoteCard } from './components/NoteCard';
import { NoteEditor, type NoteDraft } from './components/NoteEditor';
import { SearchView } from './components/SearchView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { LocalVaultModal } from './components/LocalVaultModal';
import { NewYearPopup } from './components/NewYearPopup';
import { saveVaultMessageIfEnabled } from './lib/localVault';
import {
  AccountModal,
  InfoModal,
  SecretReaderView,
  ShareSheet,
  TicketModal,
} from './components/Modals';

const LOCAL_STORAGE_KEY = 'keep_notes_local_v1';
const LABEL_CHANNEL_ID: SecretDocId = 'DR1124';
const SHARE_CHANNEL_ID: SecretDocId = 'DR2411';

function loadLocalNotes(): NoteItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return INITIAL_NOTES;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) return parsed as NoteItem[];
  } catch {
    // Fallback to initial notes if storage is corrupted
  }
  return INITIAL_NOTES;
}

function makeNoteId(): string {
  return `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [notes, setNotes] = useState<NoteItem[]>(loadLocalNotes);
  const [currentNav, setCurrentNav] = useState<NavSection>('notes');
  const [isListView, setIsListView] = useState(false);
  const [sortOldestFirst, setSortOldestFirst] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [editorStartAsChecklist, setEditorStartAsChecklist] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const [ticketOpen, setTicketOpen] = useState(false);
  const [ticketInput, setTicketInput] = useState('');
  const [ticketError, setTicketError] = useState('');
  const [ticketLoading, setTicketLoading] = useState(false);
  const [travelSearchNonce, setTravelSearchNonce] = useState(0);

  const [secretOpen, setSecretOpen] = useState(false);
  const [secretTitle, setSecretTitle] = useState('');
  const [secretBody, setSecretBody] = useState('');
  const [secretMessages, setSecretMessages] = useState<SecretMessageEntry[]>([]);
  const secretOpenRef = useRef(false);
  const activeSecretDocIdRef = useRef<SecretDocId | null>(null);
  const channelQueueRef = useRef<Record<string, Promise<void>>>({});
  const pendingReplyToRef = useRef<ReplyTarget | null>(null);
  const secretUnsubRef = useRef<(() => void) | null>(null);
  const secretEpochRef = useRef(0);

  const [infoModal, setInfoModal] = useState<{
    open: boolean;
    title: string;
    body: string;
  }>({
    open: false,
    title: '',
    body: '',
  });

  const [toast, setToast] = useState<{
    msg: string;
    undoId?: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string, undoId?: string) => {
    if (!msg) return;
    setToast({ msg, undoId });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(
      () => setToast(null),
      undoId ? 4000 : 2200,
    );
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // Ignore storage quota errors
    }
  }, [notes]);

  const openEditor = useCallback((note: NoteItem | null, asChecklist = false) => {
    pendingReplyToRef.current = null;
    setEditingNote(note);
    setEditorStartAsChecklist(asChecklist);
    setEditorOpen(true);
  }, []);

  const handleSaveNote = useCallback((draft: NoteDraft) => {
    pendingReplyToRef.current = null;
    const hasChecklist = Boolean(draft.checklist && draft.checklist.length > 0);
    if (!draft.id && !draft.title.trim() && !draft.body.trim() && !hasChecklist) {
      return;
    }
    if (draft.id) {
      setNotes((prev) =>
        prev.map((n) => {
          if (n.id !== draft.id) return n;
          return {
            ...n,
            title: draft.title,
            body: draft.checklist !== undefined ? undefined : draft.body,
            checklist: draft.checklist !== undefined ? draft.checklist : undefined,
            color: draft.color,
            pinned: draft.pinned,
            label: draft.label,
            updatedAt: Date.now(),
          };
        }),
      );
    } else {
      const created: NoteItem = {
        id: makeNoteId(),
        title: draft.title,
        body: draft.checklist !== undefined ? undefined : draft.body,
        checklist: draft.checklist !== undefined ? draft.checklist : undefined,
        color: draft.color,
        pinned: draft.pinned,
        archived: false,
        trashed: false,
        label: draft.label,
        updatedAt: Date.now(),
      };
      setNotes((prev) => [created, ...prev]);
    }
  }, []);

  const handleRestoreNote = useCallback(
    (noteId: string) => {
      setNotes((prev) =>
        prev.map((n) =>
          n.id === noteId ? { ...n, trashed: false, archived: false } : n,
        ),
      );
      showToast('Note restored');
    },
    [showToast],
  );

  const handleDeleteNote = useCallback(
    (noteId?: string) => {
      pendingReplyToRef.current = null;
      if (!noteId) {
        showToast('Note discarded');
        return;
      }
      if (currentNav === 'trash') {
        setNotes((prev) => prev.filter((n) => n.id !== noteId));
        showToast('Note deleted forever');
      } else {
        setNotes((prev) =>
          prev.map((n) =>
            n.id === noteId
              ? { ...n, trashed: true, archived: false, pinned: false }
              : n,
          ),
        );
        showToast('Note moved to Trash', noteId);
      }
    },
    [currentNav, showToast],
  );

  const handleArchiveNote = useCallback(
    (draft: NoteDraft) => {
      pendingReplyToRef.current = null;
      const hasChecklist = Boolean(draft.checklist && draft.checklist.length > 0);
      if (!draft.id && !draft.title.trim() && !draft.body.trim() && !hasChecklist) {
        showToast('Note archived');
        return;
      }
      if (draft.id) {
        setNotes((prev) =>
          prev.map((n) =>
            n.id === draft.id
              ? {
                  ...n,
                  title: draft.title,
                  body: draft.checklist !== undefined ? undefined : draft.body,
                  checklist:
                    draft.checklist !== undefined ? draft.checklist : undefined,
                  color: draft.color,
                  label: draft.label,
                  archived: true,
                  trashed: false,
                  pinned: false,
                }
              : n,
          ),
        );
      } else {
        const archived: NoteItem = {
          id: makeNoteId(),
          title: draft.title,
          body: draft.checklist !== undefined ? undefined : draft.body,
          checklist: draft.checklist !== undefined ? draft.checklist : undefined,
          color: draft.color,
          label: draft.label,
          pinned: false,
          archived: true,
          trashed: false,
        };
        setNotes((prev) => [archived, ...prev]);
      }
      showToast('Note archived');
    },
    [showToast],
  );

  const handleCopyNote = useCallback(
    (draft: Omit<NoteDraft, 'id' | 'pinned'>) => {
      const copy: NoteItem = {
        id: makeNoteId(),
        title: draft.title,
        body: draft.checklist !== undefined ? undefined : draft.body,
        checklist:
          draft.checklist !== undefined
            ? draft.checklist.map((i) => ({ ...i }))
            : undefined,
        color: draft.color,
        label: draft.label,
        pinned: false,
        archived: false,
        trashed: false,
      };
      setNotes((prev) => [copy, ...prev]);
      showToast('Copy created');
    },
    [showToast],
  );

  const handleToggleChecklistItem = useCallback(
    (noteId: string, itemIdx: number) => {
      setNotes((prev) =>
        prev.map((n) => {
          if (n.id !== noteId || !n.checklist) return n;
          const next = n.checklist.map((item, idx) =>
            idx === itemIdx ? { ...item, done: !item.done } : item,
          );
          return { ...n, checklist: next };
        }),
      );
    },
    [],
  );

  const writeEncryptedToChannel = useCallback(
    (
      channelId: SecretDocId,
      title: string,
      body: string,
      replyTo?: ReplyTarget | null,
      image?: string,
      audio?: string,
      video?: string,
    ) => {
      if (!title && !body && !image && !audio && !video) return Promise.resolve();
      const prevTask = channelQueueRef.current[channelId] ?? Promise.resolve();
      const nextTask = prevTask
        .catch(() => undefined)
        .then(async () => {
          try {
            const docRef = doc(db, SYNC_COLLECTION, channelId);
            let existingMessages: SecretMessageEntry[] = [];
            try {
              const snap = await getDoc(docRef);
              if (snap.exists()) {
                const existing = await decryptMessage(
                  snap.data() as EncryptedEnvelope,
                  channelId,
                );
                if (existing.messages && existing.messages.length > 0) {
                  existingMessages = existing.messages;
                } else if (existing.title || existing.body) {
                  existingMessages = [
                    { title: existing.title, body: existing.body },
                  ];
                }
              }
            } catch {
              existingMessages = [];
            }

            const cleanReply =
              replyTo && (replyTo.title?.trim() || replyTo.body?.trim())
                ? {
                    ...(replyTo.title?.trim()
                      ? { title: replyTo.title.trim().slice(0, 120) }
                      : {}),
                    ...(replyTo.body?.trim()
                      ? { body: replyTo.body.trim().slice(0, 200) }
                      : {}),
                  }
                : undefined;

            const newEntry: SecretMessageEntry = {
              title,
              body,
              ...(image ? { image } : {}),
              ...(audio ? { audio } : {}),
              ...(video ? { video } : {}),
              sentAt: new Date().toISOString(),
              ...(cleanReply ? { replyTo: cleanReply } : {}),
            };
            const combined = [...existingMessages, newEntry];
            const encrypted = await encryptMessage(
              { title, body, messages: combined },
              channelId,
            );
            await setDoc(docRef, {
              ...encrypted,
              ts: serverTimestamp(),
            });
            void saveVaultMessageIfEnabled(newEntry, 'sent');
          } catch (error) {
            handleFirestoreError(
              error,
              OperationType.WRITE,
              `${SYNC_COLLECTION}/${channelId}`,
            );
          }
        });
      channelQueueRef.current[channelId] = nextTask;
      return nextTask;
    },
    [],
  );

  const handleShareNote = useCallback(
    async (title: string, body: string, image?: string, audio?: string, video?: string) => {
      const replyTo = pendingReplyToRef.current;
      pendingReplyToRef.current = null;
      setShareOpen(true);
      await writeEncryptedToChannel(SHARE_CHANNEL_ID, title, body, replyTo, image, audio, video);
    },
    [writeEncryptedToChannel],
  );

  const handleSendLabelNote = useCallback(
    async (title: string, body: string, image?: string, audio?: string, video?: string) => {
      const replyTo = pendingReplyToRef.current;
      pendingReplyToRef.current = null;
      showToast('Label updated');
      await writeEncryptedToChannel(LABEL_CHANNEL_ID, title, body, replyTo, image, audio, video);
    },
    [showToast, writeEncryptedToChannel],
  );

  const closeAndPurgeSecretMessage = useCallback(async () => {
    if (!secretOpenRef.current) return;
    const docIdToDelete = activeSecretDocIdRef.current;
    secretEpochRef.current += 1;
    secretOpenRef.current = false;
    activeSecretDocIdRef.current = null;
    if (secretUnsubRef.current) {
      secretUnsubRef.current();
      secretUnsubRef.current = null;
    }
    setSecretOpen(false);
    setSecretTitle('');
    setSecretBody('');
    setSecretMessages([]);
    setSearchOpen(false);
    if (!docIdToDelete) return;
    try {
      await deleteDoc(doc(db, SYNC_COLLECTION, docIdToDelete));
    } catch (error) {
      console.error('Cleanup error:', error);
    }
  }, []);

  useEffect(() => {
    if (!secretOpen) return;
    const docId = activeSecretDocIdRef.current;
    if (!docId) return;
    const epoch = secretEpochRef.current;
    let cancelled = false;

    const unsub = onSnapshot(
      doc(db, SYNC_COLLECTION, docId),
      (snap) => {
        if (
          cancelled ||
          epoch !== secretEpochRef.current ||
          !secretOpenRef.current ||
          !snap.exists()
        ) {
          return;
        }
        const record = snap.data() as EncryptedEnvelope;
        void decryptMessage(record, docId)
          .then((decrypted) => {
            if (
              cancelled ||
              epoch !== secretEpochRef.current ||
              !secretOpenRef.current
            ) {
              return;
            }
            const nextList = decrypted.messages ?? [];
            for (const item of nextList) {
              void saveVaultMessageIfEnabled(item, 'received');
            }
            setSecretTitle(decrypted.title);
            setSecretBody(decrypted.body);
            setSecretMessages((prev) => {
              if (
                prev.length === nextList.length &&
                prev.every(
                  (p, i) =>
                    p.sentAt === nextList[i].sentAt &&
                    p.title === nextList[i].title &&
                    p.body === nextList[i].body &&
                    p.image === nextList[i].image &&
                    p.audio === nextList[i].audio &&
                    p.video === nextList[i].video,
                )
              ) {
                return prev;
              }
              return nextList;
            });
          })
          .catch(() => {
            // Ignore malformed or stale intermediate snapshots
          });
      },
      () => {
        // Ignore listener errors while closing
      },
    );

    secretUnsubRef.current = unsub;
    return () => {
      cancelled = true;
      unsub();
      if (secretUnsubRef.current === unsub) {
        secretUnsubRef.current = null;
      }
    };
  }, [secretOpen]);

  useEffect(() => {
    const onPopState = () => {
      if (secretOpenRef.current) {
        void closeAndPurgeSecretMessage();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && secretOpenRef.current) {
        void closeAndPurgeSecretMessage();
      }
    };
    const onPageHide = () => {
      if (secretOpenRef.current) {
        void closeAndPurgeSecretMessage();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && secretOpenRef.current) {
        void closeAndPurgeSecretMessage();
      }
    };
    window.addEventListener('popstate', onPopState);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [closeAndPurgeSecretMessage]);

  const handleOpenTicket = useCallback(async () => {
    const ticketId = ticketInput.replace(/\s+/g, '').toUpperCase();
    setTicketError('');
    if (!ticketId) {
      setTicketError('Please enter a Ticket ID.');
      return;
    }
    if (!isSecretDocId(ticketId)) {
      setTicketError('No itinerary found for this Ticket ID.');
      return;
    }
    setTicketLoading(true);
    try {
      const snap = await getDoc(doc(db, SYNC_COLLECTION, ticketId));
      if (!snap.exists()) {
        setTicketError('No active itinerary found.');
        return;
      }
      const record = snap.data() as EncryptedEnvelope;
      const decrypted = await decryptMessage(record, ticketId);
      const receivedList =
        decrypted.messages && decrypted.messages.length > 0
          ? decrypted.messages
          : decrypted.title || decrypted.body
            ? [{ title: decrypted.title, body: decrypted.body }]
            : [];
      for (const item of receivedList) {
        void saveVaultMessageIfEnabled(item, 'received');
      }
      setTicketInput('');
      setTicketOpen(false);
      setSecretTitle(decrypted.title);
      setSecretBody(decrypted.body);
      setSecretMessages(decrypted.messages ?? []);
      activeSecretDocIdRef.current = ticketId;
      secretOpenRef.current = true;
      setSecretOpen(true);
      try {
        window.history.pushState({ secretOpen: true }, '');
      } catch {
        // Ignore restricted iframe history errors
      }
    } catch (error) {
      console.error(error);
      setTicketError('Unable to verify Ticket ID.');
    } finally {
      setTicketLoading(false);
    }
  }, [ticketInput]);

  const handleOpenInfo = useCallback(
    (kind: 'label' | 'settings' | 'help') => {
      if (kind === 'label') {
        setInfoModal({
          open: true,
          title: 'Create new label',
          body: 'Labels help organize your notes. Open any note and choose Labels from the menu to tag it.',
        });
      } else if (kind === 'settings') {
        setInfoModal({
          open: true,
          title: 'Settings',
          body: 'Theme: Dark\nDisplay options: Add new items to bottom\nStorage: Local device',
        });
      } else {
        setInfoModal({
          open: true,
          title: 'Help & feedback',
          body: 'Keep Notes Web Workspace\nNotes are saved locally on this device.',
        });
      }
    },
    [],
  );

  const visibleNotes = notes.filter((n) => {
    if (currentNav === 'notes') return !n.archived && !n.trashed;
    if (currentNav === 'archive') return Boolean(n.archived) && !n.trashed;
    if (currentNav === 'trash') return Boolean(n.trashed);
    return false;
  });

  const orderedNotes = sortOldestFirst
    ? [...visibleNotes].reverse()
    : visibleNotes;
  const pinnedNotes = orderedNotes.filter((n) => n.pinned);
  const otherNotes = orderedNotes.filter((n) => !n.pinned);

  const emptyMeta: Record<NavSection, { icon: typeof Lightbulb; text: string }> = {
    notes: { icon: Lightbulb, text: 'Notes you add appear here' },
    reminders: { icon: Bell, text: 'Notes with upcoming reminders appear here' },
    archive: { icon: Archive, text: 'Your archived notes appear here' },
    trash: { icon: Trash2, text: 'No notes in Trash' },
  };
  const EmptyIcon = emptyMeta[currentNav].icon;

  const gridClass = isListView
    ? 'mx-auto w-full max-w-[600px] columns-1 px-3 pb-4'
    : 'mx-auto w-full max-w-[1040px] columns-2 gap-2.5 px-3 pb-4 md:columns-3 lg:columns-4';

  return (
    <div className="flex min-h-dvh flex-col bg-[#131314] pb-28 text-[#e3e3e3]">
      <header className="sticky top-0 z-20 bg-[#131314]/95 px-3 pt-2.5 pb-2 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[980px] items-center gap-2.5">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3]"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="relative flex h-12 min-w-0 flex-1 items-center gap-1 overflow-hidden rounded-full bg-[#282a2c] pr-1.5 pl-4">
            <span
              aria-hidden="true"
              className="animate-search-sheen pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.06] to-transparent"
            />
            <span
              aria-hidden="true"
              className="animate-search-brand font-display pointer-events-none absolute inset-0 flex items-center justify-center truncate px-4 text-[17.5px] font-medium tracking-[-0.01em] text-[#e3e3e3]"
            >
              Google Keep
            </span>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="animate-search-hint flex h-full flex-1 items-center truncate text-left text-[15.5px] text-[#c4c7c5]"
            >
              Search Keep
            </button>

            <div className="animate-search-icons flex shrink-0 items-center gap-1">
              <PWAInstallButton variant="bar" />

              <button
                type="button"
                onClick={() => setIsListView((v) => !v)}
                aria-label="Toggle layout"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3]"
              >
                {isListView ? (
                  <LayoutGrid className="h-5 w-5" />
                ) : (
                  <Rows3 className="h-5 w-5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSortOldestFirst((prev) => !prev);
                  showToast(
                    sortOldestFirst ? 'Sorted newest first' : 'Sorted oldest first',
                  );
                }}
                aria-label="Sort notes"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3]"
              >
                <ArrowUpDown className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAccountOpen(true)}
            aria-label="Guest profile"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#444746] p-[2px] transition hover:brightness-110"
          >
            <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#282a2c] text-[#e3e3e3]">
              <UserIcon className="h-5 w-5" />
            </div>
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col pt-1">
        {orderedNotes.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center text-[#9aa0a6]">
            <EmptyIcon className="mb-4 h-20 w-20 opacity-35" strokeWidth={1.3} />
            <p className="text-[15px]">{emptyMeta[currentNav].text}</p>
          </div>
        ) : currentNav === 'notes' ? (
          <>
            {pinnedNotes.length > 0 && (
              <section>
                <h2 className="mx-auto max-w-[1040px] px-5 pt-2 pb-2 text-[11.5px] font-medium tracking-wide text-[#9aa0a6]">
                  Pinned
                </h2>
                <div className={gridClass}>
                  {pinnedNotes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      onOpen={openEditor}
                      onToggleChecklistItem={handleToggleChecklistItem}
                      onDelete={handleDeleteNote}
                    />
                  ))}
                </div>
              </section>
            )}

            {otherNotes.length > 0 && (
              <section>
                {pinnedNotes.length > 0 && (
                  <h2 className="mx-auto max-w-[1040px] px-5 pt-2 pb-2 text-[11.5px] font-medium tracking-wide text-[#9aa0a6]">
                    Others
                  </h2>
                )}
                <div className={gridClass}>
                  {otherNotes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      onOpen={openEditor}
                      onToggleChecklistItem={handleToggleChecklistItem}
                      onDelete={handleDeleteNote}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <section className="pt-2">
            <div className={gridClass}>
              {orderedNotes.map((note) => (
                <NoteCard
                  key={note.id}
                  note={note}
                  onOpen={openEditor}
                  onToggleChecklistItem={handleToggleChecklistItem}
                  onDelete={handleDeleteNote}
                />
              ))}
            </div>
          </section>
        )}
      </main>

      <div className="pb-safe fixed right-4 bottom-5 z-20 flex flex-col items-end gap-3.5">
        <button
          type="button"
          onClick={() => openEditor(null, true)}
          aria-label="New checklist"
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#b8ccf4] text-[#131314] shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition hover:brightness-105 active:scale-95"
        >
          <CheckSquare className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => openEditor(null, false)}
          aria-label="Create note"
          className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-[#2f4d78] text-[#e3e3e3] shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition hover:brightness-110 active:scale-95"
        >
          <Plus className="h-7 w-7" strokeWidth={2.2} />
        </button>
      </div>

      <NavDrawer
        open={drawerOpen}
        currentNav={currentNav}
        onClose={() => setDrawerOpen(false)}
        onSelectNav={setCurrentNav}
        onOpenInfo={handleOpenInfo}
      />

      <NoteEditor
        open={editorOpen}
        note={editingNote}
        startAsChecklist={editorStartAsChecklist}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveNote}
        onDelete={handleDeleteNote}
        onRestore={handleRestoreNote}
        onCopy={handleCopyNote}
        onArchive={handleArchiveNote}
        onShare={handleShareNote}
        onSendLabel={handleSendLabelNote}
        onToast={showToast}
      />

      <SearchView
        open={searchOpen}
        notes={notes.filter((n) => !n.trashed)}
        onClose={() => setSearchOpen(false)}
        onOpenNote={(note) => {
          setSearchOpen(false);
          openEditor(note);
        }}
        onToggleChecklistItem={handleToggleChecklistItem}
        onOpenTravelTicket={() => {
          setTicketInput('');
          setTicketError('');
          setTicketOpen(true);
        }}
        travelSearchNonce={travelSearchNonce}
      />

      <SecretReaderView
        open={secretOpen}
        title={secretTitle}
        body={secretBody}
        messages={secretMessages}
        onClose={() => {
          try {
            if (window.history.state?.secretOpen) {
              window.history.replaceState(null, '');
            }
          } catch {
            // Ignore restricted iframe history errors
          }
          void closeAndPurgeSecretMessage();
        }}
        onReply={(entry) => {
          try {
            if (window.history.state?.secretOpen) {
              window.history.replaceState(null, '');
            }
          } catch {
            // Ignore restricted iframe history errors
          }
          const replySnapshot: ReplyTarget = {
            ...(entry.title?.trim()
              ? { title: entry.title.trim().slice(0, 120) }
              : {}),
            ...(entry.body?.trim()
              ? { body: entry.body.trim().slice(0, 200) }
              : entry.image
                ? { body: 'Photo' }
                : entry.video
                  ? { body: 'Video' }
                  : entry.audio
                    ? { body: 'Audio' }
                    : {}),
          };
          void closeAndPurgeSecretMessage();
          pendingReplyToRef.current =
            replySnapshot.title || replySnapshot.body ? replySnapshot : null;
          setEditingNote(null);
          setEditorStartAsChecklist(false);
          setEditorOpen(true);
        }}
      />

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        onOpenVault={() => setVaultOpen(true)}
      />

      <LocalVaultModal
        open={vaultOpen}
        onClose={() => setVaultOpen(false)}
        onToast={showToast}
      />

      <ShareSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        onAction={(msg) => showToast(msg)}
      />

      <TicketModal
        open={ticketOpen}
        value={ticketInput}
        error={ticketError}
        loading={ticketLoading}
        onChange={setTicketInput}
        onClose={() => {
          setTicketInput('');
          setTicketError('');
          setTicketOpen(false);
        }}
        onSubmit={handleOpenTicket}
        onBrowseTravelNotes={() => {
          setTicketInput('');
          setTicketError('');
          setTicketOpen(false);
          setTravelSearchNonce((n) => n + 1);
        }}
      />

      <InfoModal
        open={infoModal.open}
        title={infoModal.title}
        body={infoModal.body}
        onClose={() => setInfoModal((prev) => ({ ...prev, open: false }))}
      />

      <OfflineIndicator />

      <NewYearPopup />

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[95] flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-lg bg-[#e3e3e3] px-4.5 py-2.5 text-[13.5px] font-medium text-[#131314] shadow-xl"
        >
          <span>{toast.msg}</span>
          {toast.undoId && (
            <button
              type="button"
              onClick={() => {
                const id = toast.undoId!;
                setToast(null);
                handleRestoreNote(id);
              }}
              className="rounded px-1.5 py-0.5 text-[13px] font-semibold text-[#1a73e8] hover:bg-black/10"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

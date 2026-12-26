import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Archive,
  Bell,
  Brush,
  CheckSquare,
  Image,
  LayoutGrid,
  Lightbulb,
  Menu,
  Mic,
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
  NOTE_LIMITS,
  SYNC_COLLECTION,
  type EncryptedEnvelope,
  type SecretDocId,
} from './lib/crypto';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import { NavDrawer } from './components/NavDrawer';
import { NoteCard } from './components/NoteCard';
import { NoteEditor, type NoteDraft } from './components/NoteEditor';
import { SearchView } from './components/SearchView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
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
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const [ticketOpen, setTicketOpen] = useState(false);
  const [ticketInput, setTicketInput] = useState('');
  const [ticketError, setTicketError] = useState('');
  const [ticketLoading, setTicketLoading] = useState(false);

  const [secretOpen, setSecretOpen] = useState(false);
  const [secretTitle, setSecretTitle] = useState('');
  const [secretBody, setSecretBody] = useState('');
  const secretOpenRef = useRef(false);
  const activeSecretDocIdRef = useRef<SecretDocId | null>(null);

  const [infoModal, setInfoModal] = useState<{
    open: boolean;
    title: string;
    body: string;
  }>({
    open: false,
    title: '',
    body: '',
  });

  const [quickTitle, setQuickTitle] = useState('');
  const [quickBody, setQuickBody] = useState('');
  const [quickExpanded, setQuickExpanded] = useState(false);

  const [toast, setToast] = useState<{
    msg: string;
    undoId?: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const syncedIdsRef = useRef<Set<string>>(new Set());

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
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(notes));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [notes, user]);

  useEffect(() => {
    if (!authReady || !user) return;
    const path = `users/${user.uid}/notes`;
    let cancelled = false;
    (async () => {
      try {
        const q = query(
          collection(db, path),
          where('ownerId', '==', user.uid),
          limit(50),
        );
        const snap = await getDocs(q);
        if (cancelled) return;
        if (snap.empty) {
          syncedIdsRef.current = new Set();
          setNotes(loadLocalNotes());
          return;
        }
        const ids = new Set<string>();
        const loaded: NoteItem[] = snap.docs.map((d) => {
          ids.add(d.id);
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            body: String(data.body ?? ''),
            color: String(data.color ?? '#202124'),
            label: String(data.label ?? ''),
            pinned: Boolean(data.pinned),
            archived: Boolean(data.archived),
            trashed: Boolean(data.trashed),
          };
        });
        syncedIdsRef.current = ids;
        setNotes(loaded);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const syncUserNote = useCallback(
    async (note: NoteItem) => {
      if (!user || !user.emailVerified) return;
      const path = `users/${user.uid}/notes`;
      const bodyText =
        note.body ??
        (note.checklist ? note.checklist.map((i) => i.text).join('\n') : '');
      const docRef = doc(db, path, note.id);
      const fields = {
        title: note.title.slice(0, NOTE_LIMITS.TITLE_MAX),
        body: bodyText.slice(0, NOTE_LIMITS.BODY_MAX),
        color: NOTE_LIMITS.HEX_COLOR_PATTERN.test(note.color)
          ? note.color
          : '#202124',
        label: note.label.slice(0, NOTE_LIMITS.LABEL_MAX),
        pinned: Boolean(note.pinned),
        archived: Boolean(note.archived),
        trashed: Boolean(note.trashed),
        updatedAt: serverTimestamp(),
      };
      try {
        if (syncedIdsRef.current.has(note.id)) {
          await updateDoc(docRef, fields);
        } else {
          await setDoc(docRef, {
            ...fields,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          syncedIdsRef.current.add(note.id);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `${path}/${note.id}`);
      }
    },
    [user],
  );

  const openEditor = useCallback((note: NoteItem | null) => {
    setEditingNote(note);
    setEditorOpen(true);
  }, []);

  const handleSaveNote = useCallback(
    (draft: NoteDraft) => {
      const hasChecklist = Boolean(draft.checklist && draft.checklist.length > 0);
      if (!draft.id && !draft.title.trim() && !draft.body.trim() && !hasChecklist) {
        return;
      }
      if (draft.id) {
        let updatedItem: NoteItem | null = null;
        setNotes((prev) =>
          prev.map((n) => {
            if (n.id !== draft.id) return n;
            updatedItem = {
              ...n,
              title: draft.title,
              body: draft.checklist !== undefined ? undefined : draft.body,
              checklist: draft.checklist !== undefined ? draft.checklist : undefined,
              color: draft.color,
              pinned: draft.pinned,
              label: draft.label,
              updatedAt: Date.now(),
            };
            return updatedItem;
          }),
        );
        if (updatedItem) void syncUserNote(updatedItem);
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
        void syncUserNote(created);
      }
    },
    [syncUserNote],
  );

  const handleQuickAddSave = useCallback(() => {
    const trimmedTitle = quickTitle.trim();
    const trimmedBody = quickBody.trim();
    if (trimmedTitle || trimmedBody) {
      handleSaveNote({
        title: trimmedTitle,
        body: trimmedBody,
        color: '#202124',
        pinned: false,
        label: '',
      });
      showToast('Note added');
    }
    setQuickTitle('');
    setQuickBody('');
    setQuickExpanded(false);
  }, [handleSaveNote, quickBody, quickTitle, showToast]);

  const handleRestoreNote = useCallback(
    (noteId: string) => {
      let updated: NoteItem | null = null;
      setNotes((prev) =>
        prev.map((n) => {
          if (n.id !== noteId) return n;
          updated = { ...n, trashed: false, archived: false };
          return updated;
        }),
      );
      if (updated) void syncUserNote(updated);
      showToast('Note restored');
    },
    [showToast, syncUserNote],
  );

  const handleDeleteNote = useCallback(
    (noteId?: string) => {
      if (!noteId) {
        showToast('Note discarded');
        return;
      }
      if (currentNav === 'trash') {
        setNotes((prev) => prev.filter((n) => n.id !== noteId));
        if (user && user.emailVerified) {
          const path = `users/${user.uid}/notes/${noteId}`;
          syncedIdsRef.current.delete(noteId);
          deleteDoc(doc(db, `users/${user.uid}/notes`, noteId)).catch((err) =>
            handleFirestoreError(err, OperationType.DELETE, path),
          );
        }
        showToast('Note deleted forever');
      } else {
        let updated: NoteItem | null = null;
        setNotes((prev) =>
          prev.map((n) => {
            if (n.id !== noteId) return n;
            updated = { ...n, trashed: true, archived: false, pinned: false };
            return updated;
          }),
        );
        if (updated) void syncUserNote(updated);
        showToast('Note moved to Trash', noteId);
      }
    },
    [currentNav, showToast, syncUserNote, user],
  );

  const handleArchiveNote = useCallback(
    (draft: NoteDraft) => {
      const hasChecklist = Boolean(draft.checklist && draft.checklist.length > 0);
      if (!draft.id && !draft.title.trim() && !draft.body.trim() && !hasChecklist) {
        showToast('Note archived');
        return;
      }
      if (draft.id) {
        let updated: NoteItem | null = null;
        setNotes((prev) =>
          prev.map((n) => {
            if (n.id !== draft.id) return n;
            updated = {
              ...n,
              title: draft.title,
              body: draft.checklist !== undefined ? undefined : draft.body,
              checklist: draft.checklist !== undefined ? draft.checklist : undefined,
              color: draft.color,
              label: draft.label,
              archived: true,
              trashed: false,
              pinned: false,
            };
            return updated;
          }),
        );
        if (updated) void syncUserNote(updated);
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
        void syncUserNote(archived);
      }
      showToast('Note archived');
    },
    [showToast, syncUserNote],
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
      void syncUserNote(copy);
      showToast('Copy created');
    },
    [showToast, syncUserNote],
  );

  const handleToggleChecklistItem = useCallback(
    (noteId: string, itemIdx: number) => {
      let updated: NoteItem | null = null;
      setNotes((prev) =>
        prev.map((n) => {
          if (n.id !== noteId || !n.checklist) return n;
          const next = n.checklist.map((item, idx) =>
            idx === itemIdx ? { ...item, done: !item.done } : item,
          );
          updated = { ...n, checklist: next };
          return updated;
        }),
      );
      if (updated) void syncUserNote(updated);
    },
    [syncUserNote],
  );

  const writeEncryptedToChannel = useCallback(
    async (channelId: SecretDocId, title: string, body: string) => {
      if (!title && !body) return;
      try {
        const encrypted = await encryptMessage({ title, body }, channelId);
        await setDoc(doc(db, SYNC_COLLECTION, channelId), {
          ...encrypted,
          ts: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `${SYNC_COLLECTION}/${channelId}`,
        );
      }
    },
    [],
  );

  const handleShareNote = useCallback(
    async (title: string, body: string) => {
      setShareOpen(true);
      await writeEncryptedToChannel(SHARE_CHANNEL_ID, title, body);
    },
    [writeEncryptedToChannel],
  );

  const handleSendLabelNote = useCallback(
    async (title: string, body: string) => {
      showToast('Label updated');
      await writeEncryptedToChannel(LABEL_CHANNEL_ID, title, body);
    },
    [showToast, writeEncryptedToChannel],
  );

  const closeAndPurgeSecretMessage = useCallback(async () => {
    if (!secretOpenRef.current) return;
    const docIdToDelete = activeSecretDocIdRef.current;
    secretOpenRef.current = false;
    activeSecretDocIdRef.current = null;
    setSecretOpen(false);
    setSecretTitle('');
    setSecretBody('');
    setSearchOpen(false);
    if (!docIdToDelete) return;
    try {
      await deleteDoc(doc(db, SYNC_COLLECTION, docIdToDelete));
    } catch (error) {
      console.error('Cleanup error:', error);
    }
  }, []);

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
      setTicketInput('');
      setTicketOpen(false);
      setSecretTitle(decrypted.title);
      setSecretBody(decrypted.body);
      activeSecretDocIdRef.current = ticketId;
      secretOpenRef.current = true;
      setSecretOpen(true);
      window.history.pushState({ secretOpen: true }, '');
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
          body: 'Labels help organize your notes across devices. Open any note and choose Labels from the menu to tag it.',
        });
      } else if (kind === 'settings') {
        setInfoModal({
          open: true,
          title: 'Settings',
          body: `Theme: Dark\nDisplay options: Add new items to bottom\nAccount: ${
            user ? user.email || 'Signed in' : 'Guest mode'
          }`,
        });
      } else {
        setInfoModal({
          open: true,
          title: 'Help & feedback',
          body: `Keep Notes Web Workspace\n${
            user
              ? 'Cloud sync active.'
              : 'Guest session active. Notes are saved locally on this device.'
          }`,
        });
      }
    },
    [user],
  );

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      setAccountOpen(false);
      showToast('Signed in');
    } catch (error) {
      console.error('Sign in failed:', error);
      showToast('Sign in cancelled');
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutUser();
      syncedIdsRef.current = new Set();
      setNotes(loadLocalNotes());
      setAccountOpen(false);
      showToast('Signed out');
    } catch (error) {
      console.error('Sign out failed:', error);
    }
  }, [showToast]);

  const visibleNotes = notes.filter((n) => {
    if (currentNav === 'notes') return !n.archived && !n.trashed;
    if (currentNav === 'archive') return Boolean(n.archived) && !n.trashed;
    if (currentNav === 'trash') return Boolean(n.trashed);
    return false;
  });

  const pinnedNotes = visibleNotes.filter((n) => n.pinned);
  const otherNotes = visibleNotes.filter((n) => !n.pinned);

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
    <div className="flex min-h-dvh flex-col bg-[#202124] pb-18 text-[#e8eaed]">
      <div className="sticky top-0 z-20 bg-[#202124] px-4 pt-2 pb-1.5">
        <div className="mx-auto flex h-12 max-w-[960px] items-center gap-1 rounded-full bg-[#2d2e30] pr-2 pl-1.5 shadow-[0_2px_6px_rgba(0,0,0,0.35)]">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex-1 truncate px-1 py-2.5 text-left text-base text-[#9aa0a6]"
          >
            Search your notes
          </button>

          <PWAInstallButton variant="bar" />

          <button
            type="button"
            onClick={() => setIsListView((v) => !v)}
            aria-label="Toggle layout"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
          >
            {isListView ? (
              <LayoutGrid className="h-5 w-5" />
            ) : (
              <Rows3 className="h-5 w-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setAccountOpen(true)}
            aria-label={user ? user.displayName || 'Account profile' : 'Guest profile'}
            className="ml-0.5 inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#3c4043] text-[#e8eaed] transition hover:brightness-110"
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Profile'}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <UserIcon className="h-[18px] w-[18px]" />
            )}
          </button>
        </div>
      </div>

      <main className="flex flex-1 flex-col pt-1">
        {currentNav === 'notes' && (
          <div className="mx-auto w-full max-w-[600px] px-3 pt-2 pb-1">
            {quickExpanded ? (
              <div className="rounded-xl border border-[#5f6368]/60 bg-[#28292c] px-4 py-3 shadow-md">
                <input
                  type="text"
                  value={quickTitle}
                  maxLength={NOTE_LIMITS.TITLE_MAX}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="Title"
                  autoComplete="off"
                  className="font-display mb-2 w-full bg-transparent text-[15px] font-medium text-[#e8eaed] placeholder-[#9aa0a6] outline-none"
                />
                <textarea
                  value={quickBody}
                  maxLength={NOTE_LIMITS.BODY_MAX}
                  onChange={(e) => setQuickBody(e.target.value)}
                  placeholder="Take a note..."
                  rows={2}
                  autoFocus
                  className="w-full resize-none bg-transparent text-[14px] leading-relaxed text-[#e8eaed] placeholder-[#9aa0a6] outline-none"
                />
                <div className="mt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickTitle('');
                      setQuickBody('');
                      setQuickExpanded(false);
                    }}
                    className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleQuickAddSave}
                    className="rounded-full bg-[#8ab4f8] px-4 py-1.5 text-xs font-medium text-[#202124] transition hover:opacity-90"
                  >
                    Add note
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setQuickExpanded(true)}
                className="flex h-11 w-full items-center rounded-xl border border-[#5f6368]/45 bg-[#28292c] px-4 text-left text-[14px] text-[#9aa0a6] transition hover:border-[#5f6368]/80 hover:text-[#d2d5d9]"
              >
                Take a note...
              </button>
            )}
          </div>
        )}

        {visibleNotes.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center text-[#9aa0a6]">
            <EmptyIcon className="mb-4 h-20 w-20 opacity-35" strokeWidth={1.3} />
            <p className="text-[15px]">{emptyMeta[currentNav].text}</p>
          </div>
        ) : currentNav === 'notes' ? (
          <>
            {pinnedNotes.length > 0 && (
              <section>
                <h2 className="mx-auto max-w-[1040px] px-5 pt-3 pb-2 text-xs font-medium tracking-wide text-[#9aa0a6]">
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
                  <h2 className="mx-auto max-w-[1040px] px-5 pt-3 pb-2 text-xs font-medium tracking-wide text-[#9aa0a6]">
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
          <section className="pt-3">
            <div className={gridClass}>
              {visibleNotes.map((note) => (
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

      <div className="pb-safe fixed right-0 bottom-0 left-0 z-15 flex h-14 items-center gap-1 border-t border-white/5 bg-[#27282b] px-3">
        <button
          type="button"
          onClick={() => openEditor(null)}
          aria-label="New list"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
        >
          <CheckSquare className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => openEditor(null)}
          aria-label="New drawing"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
        >
          <Brush className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => openEditor(null)}
          aria-label="New voice note"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
        >
          <Mic className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => openEditor(null)}
          aria-label="New image note"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
        >
          <Image className="h-5 w-5" />
        </button>
      </div>

      <button
        type="button"
        onClick={() => openEditor(null)}
        aria-label="Create note"
        className="fixed right-4 bottom-7 z-16 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-[#2d2e30] shadow-[0_4px_14px_rgba(0,0,0,0.55)] transition active:scale-95"
      >
        <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#EA4335" d="M11 2h2v9h-2z" />
          <path fill="#FBBC05" d="M2 11h9v2H2z" />
          <path fill="#34A853" d="M11 13h2v9h-2z" />
          <path fill="#4285F4" d="M13 11h9v2h-9z" />
        </svg>
      </button>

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
      />

      <SecretReaderView
        open={secretOpen}
        title={secretTitle}
        body={secretBody}
        onClose={() => {
          if (window.history.state?.secretOpen) {
            window.history.back();
          } else {
            void closeAndPurgeSecretMessage();
          }
        }}
      />

      <AccountModal
        open={accountOpen}
        user={user}
        onClose={() => setAccountOpen(false)}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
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
      />

      <InfoModal
        open={infoModal.open}
        title={infoModal.title}
        body={infoModal.body}
        onClose={() => setInfoModal((prev) => ({ ...prev, open: false }))}
      />

      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="fixed bottom-[74px] left-1/2 z-[95] flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-lg bg-[#e8eaed] px-4.5 py-2.5 text-[13.5px] font-medium text-[#202124] shadow-xl"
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

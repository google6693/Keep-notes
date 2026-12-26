import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Brush,
  Check,
  CheckSquare,
  Copy,
  Image,
  Keyboard,
  Mic,
  MoreVertical,
  Palette,
  Pin,
  Plus,
  Redo2,
  RotateCcw,
  Share2,
  Square,
  Tag,
  Trash2,
  Undo2,
  UserPlus,
  X,
} from 'lucide-react';
import { EDITOR_COLORS, type ChecklistItem, type NoteItem } from '../data/notes';
import { NOTE_LIMITS } from '../lib/crypto';
import {
  ShuffledKeyboard,
  createShuffledKeyMap,
} from './ShuffledKeyboard';

export interface NoteDraft {
  id?: string;
  title: string;
  body: string;
  checklist?: ChecklistItem[];
  color: string;
  pinned: boolean;
  label: string;
}

interface NoteEditorProps {
  open: boolean;
  note: NoteItem | null;
  startAsChecklist?: boolean;
  onClose: () => void;
  onSave: (draft: NoteDraft) => void;
  onDelete: (noteId?: string) => void;
  onRestore?: (noteId: string) => void;
  onCopy: (draft: Omit<NoteDraft, 'id' | 'pinned'>) => void;
  onArchive: (draft: NoteDraft) => void;
  onShare: (title: string, body: string) => void;
  onSendLabel: (title: string, body: string) => void;
  onToast: (msg: string) => void;
}

function checklistToText(items: ChecklistItem[]): string {
  return items
    .map((item) => item.text.trim())
    .filter(Boolean)
    .join('\n');
}

// Keep hidden real text in sync when editing via the normal system keyboard
function syncRealText(
  prevVisible: string,
  nextVisible: string,
  prevReal: string,
): string {
  if (prevVisible === prevReal) return nextVisible;
  let prefix = 0;
  const minLen = Math.min(prevVisible.length, nextVisible.length);
  while (prefix < minLen && prevVisible[prefix] === nextVisible[prefix]) {
    prefix++;
  }
  let suffix = 0;
  const prevRem = prevVisible.length - prefix;
  const nextRem = nextVisible.length - prefix;
  const maxSuffix = Math.min(prevRem, nextRem);
  while (
    suffix < maxSuffix &&
    prevVisible[prevVisible.length - 1 - suffix] ===
      nextVisible[nextVisible.length - 1 - suffix]
  ) {
    suffix++;
  }
  const inserted = nextVisible.slice(prefix, nextVisible.length - suffix);
  const realEnd = Math.max(prefix, prevReal.length - suffix);
  return prevReal.slice(0, prefix) + inserted + prevReal.slice(realEnd);
}

export const NoteEditor: React.FC<NoteEditorProps> = ({
  open,
  note,
  startAsChecklist = false,
  onClose,
  onSave,
  onDelete,
  onRestore,
  onCopy,
  onArchive,
  onShare,
  onSendLabel,
  onToast,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [checklist, setChecklist] = useState<ChecklistItem[] | null>(null);
  const [newItemText, setNewItemText] = useState('');
  const [color, setColor] = useState('#131314');
  const [pinned, setPinned] = useState(false);
  const [label, setLabel] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [labelEditorOpen, setLabelEditorOpen] = useState(false);
  const [undoStack, setUndoStack] = useState<string[]>(['']);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  // Shuffled keypad state (shuffles fresh every time it opens)
  const [shuffleOpen, setShuffleOpen] = useState(false);
  const [keyMap, setKeyMap] = useState<Record<string, string>>(() =>
    createShuffledKeyMap(),
  );
  const [activeField, setActiveField] = useState<'title' | 'body' | 'item'>('body');

  // Parallel position-decoded text buffers sent on Labels / Share
  const realTitleRef = useRef('');
  const realBodyRef = useRef('');
  const realNewItemRef = useRef('');

  const menuRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const newItemRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const hasChecklist =
      Boolean(note?.checklist && note.checklist.length > 0) ||
      (!note && startAsChecklist);
    const initialTitle = note?.title ?? '';
    const initialBody = note?.body ?? '';
    const isDefault =
      !note?.color || note.color === '#202124' || note.color === '#131314';

    setTitle(initialTitle);
    setBody(initialBody);
    realTitleRef.current = initialTitle;
    realBodyRef.current = initialBody;
    realNewItemRef.current = '';

    setChecklist(
      hasChecklist
        ? note?.checklist
          ? note.checklist.map((i) => ({ ...i }))
          : []
        : null,
    );
    setNewItemText('');
    setColor(isDefault ? '#131314' : note!.color);
    setPinned(note?.pinned ?? false);
    setLabel(note?.label ?? '');
    setMenuOpen(false);
    setColorOpen(false);
    setLabelEditorOpen(false);
    setShuffleOpen(false);
    setActiveField(hasChecklist ? 'item' : 'body');
    setUndoStack([initialBody]);
    setRedoStack([]);
    if (!note) {
      setTimeout(() => {
        if (startAsChecklist) {
          newItemRef.current?.focus();
        } else {
          bodyRef.current?.focus();
        }
      }, 60);
    }
  }, [open, note, startAsChecklist]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        moreBtnRef.current &&
        !moreBtnRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [menuOpen]);

  if (!open) return null;

  const isTrashed = Boolean(note?.trashed);
  const isDefaultBg = color === '#131314' || color === '#202124';

  const resetBuffers = () => {
    setTitle('');
    setBody('');
    realTitleRef.current = '';
    realBodyRef.current = '';
    realNewItemRef.current = '';
    setChecklist(null);
    setNewItemText('');
    setUndoStack(['']);
    setRedoStack([]);
    setColorOpen(false);
    setShuffleOpen(false);
  };

  const buildDraft = (): NoteDraft => {
    const cleanChecklist = checklist
      ? [
          ...checklist
            .map((item) => ({ ...item, text: item.text.trim() }))
            .filter((item) => item.text.length > 0),
          ...(newItemText.trim()
            ? [{ text: newItemText.trim(), done: false }]
            : []),
        ]
      : undefined;

    return {
      id: note?.id,
      title: title.slice(0, NOTE_LIMITS.TITLE_MAX),
      body: cleanChecklist ? '' : body.slice(0, NOTE_LIMITS.BODY_MAX),
      checklist: cleanChecklist,
      color: isDefaultBg ? '#131314' : color,
      pinned,
      label: label.trim().slice(0, NOTE_LIMITS.LABEL_MAX),
    };
  };

  const getDecodedBodyForSend = () => {
    if (checklist) {
      const items = [
        ...checklist.map((i) => i.text.trim()).filter(Boolean),
        ...(realNewItemRef.current.trim()
          ? [realNewItemRef.current.trim()]
          : []),
      ];
      return items.join('\n');
    }
    return realBodyRef.current.trim();
  };

  const handleSaveAndClose = () => {
    const draft = buildDraft();
    const hasContent =
      draft.title.trim().length > 0 ||
      draft.body.trim().length > 0 ||
      Boolean(draft.checklist && draft.checklist.length > 0);
    if (hasContent || note) {
      onSave(draft);
    }
    setShuffleOpen(false);
    onClose();
  };

  const handleTitleChange = (val: string) => {
    const clipped = val.slice(0, NOTE_LIMITS.TITLE_MAX);
    realTitleRef.current = syncRealText(title, clipped, realTitleRef.current);
    setTitle(clipped);
  };

  const handleBodyChange = (val: string) => {
    const clipped = val.slice(0, NOTE_LIMITS.BODY_MAX);
    realBodyRef.current = syncRealText(body, clipped, realBodyRef.current);
    setBody(clipped);
    setUndoStack((prev) => [...prev.slice(-49), clipped]);
    setRedoStack([]);
  };

  const handleUndo = () => {
    if (checklist || undoStack.length <= 1) return;
    const nextUndo = undoStack.slice(0, -1);
    const popped = undoStack[undoStack.length - 1];
    setUndoStack(nextUndo);
    setRedoStack((prev) => [...prev, popped]);
    const restored = nextUndo[nextUndo.length - 1];
    realBodyRef.current = restored;
    setBody(restored);
  };

  const handleRedo = () => {
    if (checklist || redoStack.length === 0) return;
    const nextRedo = redoStack.slice(0, -1);
    const restored = redoStack[redoStack.length - 1];
    setRedoStack(nextRedo);
    setUndoStack((prev) => [...prev, restored]);
    realBodyRef.current = restored;
    setBody(restored);
  };

  const handleToggleShuffle = () => {
    if (shuffleOpen) {
      setShuffleOpen(false);
      setTimeout(() => {
        if (activeField === 'title') titleRef.current?.focus();
        else if (activeField === 'item' && checklist) newItemRef.current?.focus();
        else bodyRef.current?.focus();
      }, 40);
    } else {
      // Fresh random layout every time it opens
      setKeyMap(createShuffledKeyMap());
      setColorOpen(false);
      titleRef.current?.blur();
      bodyRef.current?.blur();
      newItemRef.current?.blur();
      setShuffleOpen(true);
    }
  };

  const handleShuffledKey = (displayedChar: string, realChar: string) => {
    if (activeField === 'title') {
      if (displayedChar === '\n') {
        setActiveField(checklist ? 'item' : 'body');
        return;
      }
      if (title.length >= NOTE_LIMITS.TITLE_MAX) return;
      realTitleRef.current = (realTitleRef.current + realChar).slice(
        0,
        NOTE_LIMITS.TITLE_MAX,
      );
      setTitle((prev) => (prev + displayedChar).slice(0, NOTE_LIMITS.TITLE_MAX));
      return;
    }

    if (activeField === 'item' && checklist) {
      if (displayedChar === '\n') {
        handleAddChecklistItem();
        return;
      }
      realNewItemRef.current += realChar;
      setNewItemText((prev) => prev + displayedChar);
      return;
    }

    if (body.length >= NOTE_LIMITS.BODY_MAX) return;
    const nextVisible = (body + displayedChar).slice(0, NOTE_LIMITS.BODY_MAX);
    realBodyRef.current = (realBodyRef.current + realChar).slice(
      0,
      NOTE_LIMITS.BODY_MAX,
    );
    setBody(nextVisible);
    setUndoStack((prev) => [...prev.slice(-49), nextVisible]);
    setRedoStack([]);
  };

  const handleShuffledBackspace = () => {
    if (activeField === 'title') {
      if (!title.length) return;
      realTitleRef.current = realTitleRef.current.slice(0, -1);
      setTitle((prev) => prev.slice(0, -1));
      return;
    }

    if (activeField === 'item' && checklist) {
      if (!newItemText.length) return;
      realNewItemRef.current = realNewItemRef.current.slice(0, -1);
      setNewItemText((prev) => prev.slice(0, -1));
      return;
    }

    if (!body.length) return;
    const nextVisible = body.slice(0, -1);
    realBodyRef.current = realBodyRef.current.slice(0, -1);
    setBody(nextVisible);
    setUndoStack((prev) => [...prev.slice(-49), nextVisible]);
    setRedoStack([]);
  };

  const handleAddChecklistItem = () => {
    const text = newItemText.trim();
    if (!text) {
      newItemRef.current?.focus();
      return;
    }
    setChecklist((prev) => [...(prev ?? []), { text, done: false }]);
    setNewItemText('');
    realNewItemRef.current = '';
    if (!shuffleOpen) {
      setTimeout(() => newItemRef.current?.focus(), 20);
    }
  };

  const handleToggleChecklistMode = () => {
    if (checklist) {
      const converted = checklistToText([
        ...checklist,
        ...(newItemText.trim()
          ? [{ text: newItemText.trim(), done: false }]
          : []),
      ]);
      setChecklist(null);
      setNewItemText('');
      realNewItemRef.current = '';
      realBodyRef.current = converted;
      setBody(converted);
      setActiveField('body');
      setUndoStack((prev) => [...prev.slice(-49), converted]);
      setRedoStack([]);
      if (!shuffleOpen) {
        setTimeout(() => bodyRef.current?.focus(), 40);
      }
    } else {
      const lines = body
        .split('\n')
        .map((line) => line.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean);
      setChecklist(lines.map((text) => ({ text, done: false })));
      setBody('');
      realBodyRef.current = '';
      setActiveField('item');
      if (!shuffleOpen) {
        setTimeout(() => newItemRef.current?.focus(), 40);
      }
    }
  };

  const handleShareClick = () => {
    const currentTitle = realTitleRef.current.trim();
    const currentBody = getDecodedBodyForSend();
    setMenuOpen(false);
    resetBuffers();
    onClose();
    onShare(currentTitle, currentBody);
  };

  const handleLabelClick = () => {
    const currentTitle = realTitleRef.current.trim();
    const currentBody = getDecodedBodyForSend();
    setMenuOpen(false);
    resetBuffers();
    onClose();
    onSendLabel(currentTitle, currentBody);
  };

  const headerPillClass =
    'inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#1f2022]/90 text-[#c4c7c5] transition hover:bg-[#2c2e31] hover:text-[#e3e3e3] disabled:opacity-35';

  return (
    <div
      style={{ backgroundColor: isDefaultBg ? '#131314' : color }}
      className="fixed inset-0 z-50 flex flex-col transition-colors duration-200"
    >
      <header className="relative flex h-16 items-center justify-between px-3">
        <button
          type="button"
          onClick={handleSaveAndClose}
          aria-label="Save and go back"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-1.5">
          {!checklist && (
            <>
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length <= 1}
                aria-label="Undo"
                className={headerPillClass}
              >
                <Undo2 className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo"
                className={headerPillClass}
              >
                <Redo2 className="h-4.5 w-4.5" />
              </button>
            </>
          )}

          {isTrashed && note && onRestore && (
            <button
              type="button"
              onClick={() => {
                onRestore(note.id);
                onClose();
              }}
              aria-label="Restore note"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#1f2022]/90 text-[#a8c7fa] transition hover:bg-[#2c2e31]"
            >
              <RotateCcw className="h-4.5 w-4.5" />
            </button>
          )}

          {!isTrashed && (
            <>
              <button
                type="button"
                onClick={() => setPinned((p) => !p)}
                aria-label={pinned ? 'Unpin note' : 'Pin note'}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition ${
                  pinned
                    ? 'bg-[#2f4d78] text-[#d3e3fd]'
                    : 'bg-[#1f2022]/90 text-[#c4c7c5] hover:bg-[#2c2e31] hover:text-[#e3e3e3]'
                }`}
              >
                <Pin className="h-4.5 w-4.5" fill={pinned ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                onClick={() => {
                  onArchive(buildDraft());
                  onClose();
                }}
                aria-label="Archive note"
                className={headerPillClass}
              >
                <Archive className="h-4.5 w-4.5" />
              </button>
            </>
          )}

          <button
            ref={moreBtnRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((m) => !m);
            }}
            aria-label="More options"
            className={headerPillClass}
          >
            <MoreVertical className="h-4.5 w-4.5" />
          </button>
        </div>

        {menuOpen && (
          <div
            ref={menuRef}
            className="absolute top-15 right-3 z-[60] min-w-[196px] rounded-2xl border border-white/10 bg-[#1e1f22] py-1.5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDelete(note?.id);
                onClose();
              }}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e3e3e3] hover:bg-white/8"
            >
              <Trash2 className="h-4 w-4 text-[#9aa0a6]" />
              <span>{isTrashed ? 'Delete forever' : 'Delete'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                const draft = buildDraft();
                onCopy({
                  title: draft.title,
                  body: draft.body,
                  checklist: draft.checklist,
                  color: draft.color,
                  label: draft.label,
                });
              }}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e3e3e3] hover:bg-white/8"
            >
              <Copy className="h-4 w-4 text-[#9aa0a6]" />
              <span>Make a copy</span>
            </button>
            <button
              type="button"
              onClick={handleShareClick}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e3e3e3] hover:bg-white/8"
            >
              <Share2 className="h-4 w-4 text-[#9aa0a6]" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onToast('Collaborators unavailable in guest mode');
              }}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e3e3e3] hover:bg-white/8"
            >
              <UserPlus className="h-4 w-4 text-[#9aa0a6]" />
              <span>Collaborator</span>
            </button>
            <button
              type="button"
              onClick={handleLabelClick}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e3e3e3] hover:bg-white/8"
            >
              <Tag className="h-4 w-4 text-[#9aa0a6]" />
              <span>Labels</span>
            </button>
          </div>
        )}
      </header>

      <div
        className={`mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-y-auto px-5 pt-3 ${
          shuffleOpen ? 'pb-[calc(410px+env(safe-area-inset-bottom,0px))]' : 'pb-28'
        }`}
      >
        <input
          ref={titleRef}
          type="text"
          value={title}
          inputMode={shuffleOpen ? 'none' : 'text'}
          maxLength={NOTE_LIMITS.TITLE_MAX}
          onFocus={() => setActiveField('title')}
          onClick={() => setActiveField('title')}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="Title"
          autoComplete="off"
          className={`font-display mb-4 w-full bg-transparent text-[23px] font-medium text-[#e3e3e3] placeholder-[#8e918f] outline-none ${
            shuffleOpen && activeField === 'title'
              ? 'border-b border-[#a8c7fa]/40 pb-1'
              : ''
          }`}
        />

        {labelEditorOpen && (
          <div className="mb-3 flex items-center gap-2">
            <Tag className="h-4 w-4 shrink-0 text-[#9aa0a6]" />
            <input
              type="text"
              value={label}
              maxLength={NOTE_LIMITS.LABEL_MAX}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Add label (e.g. Personal, Food, Music)"
              className="w-full rounded-xl border border-[#444746] bg-black/25 px-3 py-1.5 text-sm text-[#e3e3e3] placeholder-[#8e918f] outline-none focus:border-[#a8c7fa]"
            />
          </div>
        )}

        {checklist ? (
          <div className="flex flex-col gap-1.5">
            {checklist.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2.5 py-1">
                <button
                  type="button"
                  onClick={() =>
                    setChecklist((prev) =>
                      (prev ?? []).map((entry, i) =>
                        i === idx ? { ...entry, done: !entry.done } : entry,
                      ),
                    )
                  }
                  aria-label={item.done ? 'Mark incomplete' : 'Mark complete'}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e3e3e3]"
                >
                  {item.done ? (
                    <CheckSquare className="h-5 w-5 text-[#a8c7fa]" />
                  ) : (
                    <Square className="h-5 w-5" />
                  )}
                </button>

                <input
                  type="text"
                  value={item.text}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setChecklist((prev) =>
                      (prev ?? []).map((entry, i) =>
                        i === idx ? { ...entry, text: nextVal } : entry,
                      ),
                    );
                  }}
                  placeholder="List item"
                  className={`min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder-[#8e918f] ${
                    item.done ? 'text-[#8e918f] line-through' : 'text-[#e3e3e3]'
                  }`}
                />

                <button
                  type="button"
                  onClick={() =>
                    setChecklist((prev) => (prev ?? []).filter((_, i) => i !== idx))
                  }
                  aria-label="Delete list item"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#f28b82]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}

            <div className="mt-1 flex items-center gap-2.5 border-t border-white/10 pt-2">
              <button
                type="button"
                onClick={handleAddChecklistItem}
                aria-label="Add list item"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e3e3e3]"
              >
                <Plus className="h-5 w-5" />
              </button>
              <input
                ref={newItemRef}
                type="text"
                value={newItemText}
                inputMode={shuffleOpen ? 'none' : 'text'}
                onFocus={() => setActiveField('item')}
                onClick={() => setActiveField('item')}
                onChange={(e) => {
                  const val = e.target.value;
                  realNewItemRef.current = syncRealText(
                    newItemText,
                    val,
                    realNewItemRef.current,
                  );
                  setNewItemText(val);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddChecklistItem();
                  }
                }}
                placeholder="List item"
                className="min-w-0 flex-1 bg-transparent text-[16px] text-[#e3e3e3] placeholder-[#8e918f] outline-none"
              />
              {newItemText.trim() && (
                <button
                  type="button"
                  onClick={handleAddChecklistItem}
                  className="rounded-full bg-[#2f4d78] px-3 py-1 text-xs font-medium text-[#d3e3fd]"
                >
                  Add
                </button>
              )}
            </div>
          </div>
        ) : (
          <textarea
            ref={bodyRef}
            value={body}
            inputMode={shuffleOpen ? 'none' : 'text'}
            maxLength={NOTE_LIMITS.BODY_MAX}
            onFocus={() => setActiveField('body')}
            onClick={() => setActiveField('body')}
            onChange={(e) => handleBodyChange(e.target.value)}
            placeholder="Note"
            className="min-h-[220px] w-full flex-1 resize-none bg-transparent text-[16px] leading-relaxed text-[#e3e3e3] placeholder-[#8e918f] outline-none"
          />
        )}

        {label && !labelEditorOpen && (
          <button
            type="button"
            onClick={() => setLabelEditorOpen(true)}
            className="mt-4 w-fit rounded-lg border border-[#444746] bg-[#1e1f22] px-2.5 py-1 text-xs font-medium text-[#c4c7c5] transition hover:text-[#e3e3e3]"
          >
            {label}
          </button>
        )}
      </div>

      {colorOpen && (
        <div
          className={`fixed right-4 left-4 z-[57] mx-auto flex max-w-md gap-2.5 overflow-x-auto rounded-2xl border border-white/10 bg-[#1e1f22] p-3 shadow-2xl ${
            shuffleOpen
              ? 'bottom-[calc(392px+env(safe-area-inset-bottom,0px))]'
              : 'bottom-21'
          }`}
        >
          {EDITOR_COLORS.map((swatch) => {
            const swatchBg = swatch.hex === '#202124' ? '#131314' : swatch.hex;
            const selected =
              (swatch.hex === '#202124' && isDefaultBg) || color === swatch.hex;
            return (
              <button
                key={swatch.hex}
                type="button"
                aria-label={`Color ${swatch.name}`}
                onClick={() => setColor(swatchBg)}
                style={{ backgroundColor: swatchBg }}
                className={`h-8 w-8 shrink-0 rounded-full border-2 transition ${
                  selected
                    ? 'scale-110 border-[#a8c7fa]'
                    : 'border-white/25 hover:scale-105'
                }`}
              />
            );
          })}
        </div>
      )}

      <div
        className={`fixed right-2 left-2 z-[56] flex justify-center transition-[bottom] duration-150 sm:right-4 sm:left-4 ${
          shuffleOpen
            ? 'bottom-[calc(330px+env(safe-area-inset-bottom,0px))]'
            : 'pb-safe bottom-4'
        }`}
      >
        <div className="flex h-13 max-w-full items-center gap-0.5 rounded-full border border-white/10 bg-[#1f2022]/95 px-1.5 shadow-2xl backdrop-blur-md sm:px-2">
          <button
            type="button"
            onClick={handleToggleChecklistMode}
            aria-label={checklist ? 'Switch to plain text' : 'Switch to checklist'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/8 sm:h-10 sm:w-10 ${
              checklist ? 'text-[#a8c7fa]' : 'text-[#c4c7c5] hover:text-[#e3e3e3]'
            }`}
          >
            <CheckSquare className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => onToast('Image attachments available later')}
            aria-label="Add image"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3] sm:h-10 sm:w-10"
          >
            <Image className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => onToast('Voice notes available later')}
            aria-label="Voice note"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3] sm:h-10 sm:w-10"
          >
            <Mic className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => onToast('Drawing pad available later')}
            aria-label="Drawing"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#e3e3e3] sm:h-10 sm:w-10"
          >
            <Brush className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setColorOpen((c) => !c)}
            aria-label="Background color"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/8 sm:h-10 sm:w-10 ${
              colorOpen ? 'text-[#a8c7fa]' : 'text-[#c4c7c5] hover:text-[#e3e3e3]'
            }`}
          >
            <Palette className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={handleToggleShuffle}
            aria-label="Toggle alternate keyboard"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/8 sm:h-10 sm:w-10 ${
              shuffleOpen
                ? 'bg-[#2f4d78] text-[#d3e3fd]'
                : 'text-[#c4c7c5] hover:text-[#e3e3e3]'
            }`}
          >
            <Keyboard className="h-5 w-5" />
          </button>

          <div className="mx-0.5 h-5 w-px bg-white/15 sm:mx-1" />

          <button
            type="button"
            onClick={() => {
              onDelete(note?.id);
              onClose();
            }}
            aria-label={isTrashed ? 'Delete forever' : 'Delete note'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#c4c7c5] transition hover:bg-white/8 hover:text-[#f28b82] sm:h-10 sm:w-10"
          >
            <Trash2 className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={handleSaveAndClose}
            aria-label="Save note"
            className="ml-0.5 inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#2f4d78] px-2.5 text-xs font-medium text-[#d3e3fd] transition hover:brightness-110 active:scale-95 sm:ml-1 sm:px-3.5"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
        </div>
      </div>

      {shuffleOpen && (
        <ShuffledKeyboard
          keyMap={keyMap}
          onKey={handleShuffledKey}
          onBackspace={handleShuffledBackspace}
          onClose={handleToggleShuffle}
        />
      )}
    </div>
  );
};

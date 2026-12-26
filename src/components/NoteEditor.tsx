import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  BellPlus,
  Copy,
  MoreVertical,
  Palette,
  Pin,
  PlusSquare,
  Redo2,
  Share2,
  Tag,
  Trash2,
  Undo2,
  UserPlus,
} from 'lucide-react';
import { EDITOR_COLORS, type NoteItem } from '../data/notes';
import { NOTE_LIMITS } from '../lib/crypto';

interface NoteEditorProps {
  open: boolean;
  note: NoteItem | null;
  onClose: () => void;
  onSave: (draft: { id?: string; title: string; body: string; color: string; pinned: boolean; label: string }) => void;
  onDelete: (noteId?: string) => void;
  onCopy: (draft: { title: string; body: string; color: string; label: string }) => void;
  onArchive: (draft: { id?: string; title: string; body: string; color: string; pinned: boolean; label: string }) => void;
  onShare: (title: string, body: string) => void;
  onSendLabel: (title: string, body: string) => void;
  onToast: (msg: string) => void;
}

export const NoteEditor: React.FC<NoteEditorProps> = ({
  open,
  note,
  onClose,
  onSave,
  onDelete,
  onCopy,
  onArchive,
  onShare,
  onSendLabel,
  onToast,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [color, setColor] = useState('#202124');
  const [pinned, setPinned] = useState(false);
  const [label, setLabel] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [labelEditorOpen, setLabelEditorOpen] = useState(false);
  const [undoStack, setUndoStack] = useState<string[]>(['']);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  const menuRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    const initialBody =
      note?.body ??
      (note?.checklist ? note.checklist.map((i) => i.text).join('\n') : '');
    setTitle(note?.title ?? '');
    setBody(initialBody);
    setColor(note?.color ?? '#202124');
    setPinned(note?.pinned ?? false);
    setLabel(note?.label ?? '');
    setMenuOpen(false);
    setColorOpen(false);
    setLabelEditorOpen(false);
    setUndoStack([initialBody]);
    setRedoStack([]);
    if (!note) {
      setTimeout(() => bodyRef.current?.focus(), 60);
    }
  }, [open, note]);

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

  const handleBack = () => {
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (trimmedTitle || trimmedBody || note) {
      onSave({
        id: note?.id,
        title: title.slice(0, NOTE_LIMITS.TITLE_MAX),
        body: body.slice(0, NOTE_LIMITS.BODY_MAX),
        color,
        pinned,
        label: label.trim().slice(0, NOTE_LIMITS.LABEL_MAX),
      });
    }
    onClose();
  };

  const handleBodyChange = (val: string) => {
    const clipped = val.slice(0, NOTE_LIMITS.BODY_MAX);
    setBody(clipped);
    setUndoStack((prev) => [...prev.slice(-49), clipped]);
    setRedoStack([]);
  };

  const handleUndo = () => {
    if (undoStack.length <= 1) return;
    const nextUndo = undoStack.slice(0, -1);
    const popped = undoStack[undoStack.length - 1];
    setUndoStack(nextUndo);
    setRedoStack((prev) => [...prev, popped]);
    setBody(nextUndo[nextUndo.length - 1]);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextRedo = redoStack.slice(0, -1);
    const restored = redoStack[redoStack.length - 1];
    setRedoStack(nextRedo);
    setUndoStack((prev) => [...prev, restored]);
    setBody(restored);
  };

  const handleShareClick = () => {
    const currentTitle = title.trim();
    const currentBody = body.trim();
    setMenuOpen(false);
    setTitle('');
    setBody('');
    setUndoStack(['']);
    setRedoStack([]);
    setColorOpen(false);
    onClose();
    onShare(currentTitle, currentBody);
  };

  const handleLabelClick = () => {
    const currentTitle = title.trim();
    const currentBody = body.trim();
    setMenuOpen(false);
    setTitle('');
    setBody('');
    setUndoStack(['']);
    setRedoStack([]);
    setColorOpen(false);
    onClose();
    onSendLabel(currentTitle, currentBody);
  };

  return (
    <div
      style={{ backgroundColor: color }}
      className="fixed inset-0 z-50 flex flex-col transition-colors duration-200"
    >
      <header className="relative flex h-14 items-center justify-between px-2">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Back"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setPinned((p) => !p)}
            aria-label={pinned ? 'Unpin note' : 'Pin note'}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-white/8 ${
              pinned ? 'text-[#fdd663]' : 'text-[#9aa0a6] hover:text-[#e8eaed]'
            }`}
          >
            <Pin className="h-5 w-5" fill={pinned ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={() => onToast('Reminders available when signed in')}
            aria-label="Add reminder"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
          >
            <BellPlus className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              onArchive({
                id: note?.id,
                title: title.slice(0, NOTE_LIMITS.TITLE_MAX),
                body: body.slice(0, NOTE_LIMITS.BODY_MAX),
                color,
                pinned,
                label: label.trim().slice(0, NOTE_LIMITS.LABEL_MAX),
              });
              onClose();
            }}
            aria-label="Archive note"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
          >
            <Archive className="h-5 w-5" />
          </button>
          <button
            ref={moreBtnRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((m) => !m);
            }}
            aria-label="More options"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
          >
            <MoreVertical className="h-5 w-5" />
          </button>
        </div>

        {menuOpen && (
          <div
            ref={menuRef}
            className="absolute top-13 right-3 z-[60] min-w-[190px] rounded-xl border border-white/10 bg-[#2d2e30] py-1.5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDelete(note?.id);
                onClose();
              }}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e8eaed] hover:bg-white/8"
            >
              <Trash2 className="h-4 w-4 text-[#9aa0a6]" />
              <span>Delete</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onCopy({
                  title: title.slice(0, NOTE_LIMITS.TITLE_MAX),
                  body: body.slice(0, NOTE_LIMITS.BODY_MAX),
                  color,
                  label: label.trim().slice(0, NOTE_LIMITS.LABEL_MAX),
                });
              }}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e8eaed] hover:bg-white/8"
            >
              <Copy className="h-4 w-4 text-[#9aa0a6]" />
              <span>Make a copy</span>
            </button>
            <button
              type="button"
              onClick={handleShareClick}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e8eaed] hover:bg-white/8"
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
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e8eaed] hover:bg-white/8"
            >
              <UserPlus className="h-4 w-4 text-[#9aa0a6]" />
              <span>Collaborator</span>
            </button>
            <button
              type="button"
              onClick={handleLabelClick}
              className="flex w-full items-center gap-3.5 px-4 py-3 text-left text-sm text-[#e8eaed] hover:bg-white/8"
            >
              <Tag className="h-4 w-4 text-[#9aa0a6]" />
              <span>Labels</span>
            </button>
          </div>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-y-auto px-5 pt-2 pb-24">
        <input
          type="text"
          value={title}
          maxLength={NOTE_LIMITS.TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title"
          autoComplete="off"
          className="font-display mb-3.5 w-full bg-transparent text-[22px] font-medium text-[#e8eaed] placeholder-[#9aa0a6] outline-none"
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
              className="w-full rounded-lg border border-[#5f6368]/60 bg-black/20 px-3 py-1.5 text-sm text-[#e8eaed] placeholder-[#9aa0a6] outline-none focus:border-[#8ab4f8]"
            />
          </div>
        )}

        <textarea
          ref={bodyRef}
          value={body}
          maxLength={NOTE_LIMITS.BODY_MAX}
          onChange={(e) => handleBodyChange(e.target.value)}
          placeholder="Note"
          className="min-h-[260px] w-full flex-1 resize-none bg-transparent text-base leading-relaxed text-[#e8eaed] placeholder-[#9aa0a6] outline-none"
        />

        {label && !labelEditorOpen && (
          <div className="mt-4 text-xs font-medium text-[#9aa0a6]">
            Label: {label}
          </div>
        )}
      </div>

      {colorOpen && (
        <div className="fixed right-4 bottom-18 left-4 z-[53] mx-auto flex max-w-3xl gap-2.5 overflow-x-auto rounded-2xl border border-white/10 bg-[#2d2e30] p-3 shadow-2xl">
          {EDITOR_COLORS.map((swatch) => (
            <button
              key={swatch.hex}
              type="button"
              aria-label={`Color ${swatch.name}`}
              onClick={() => setColor(swatch.hex)}
              style={{ backgroundColor: swatch.hex }}
              className={`h-8 w-8 shrink-0 rounded-full border-2 transition ${
                color === swatch.hex ? 'scale-110 border-[#8ab4f8]' : 'border-white/25 hover:scale-105'
              }`}
            />
          ))}
        </div>
      )}

      <div className="fixed right-4 bottom-3.5 left-4 z-[52] mx-auto flex h-12 max-w-3xl items-center justify-between rounded-full border border-white/10 bg-[#2d2e30]/95 px-2.5 shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => handleBodyChange(body ? `${body}\n- ` : '- ')}
            aria-label="Add list item"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
          >
            <PlusSquare className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setColorOpen((c) => !c)}
            aria-label="Background color"
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/8 ${
              colorOpen ? 'text-[#8ab4f8]' : 'text-[#9aa0a6] hover:text-[#e8eaed]'
            }`}
          >
            <Palette className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length <= 1}
            aria-label="Undo"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed] disabled:opacity-35"
          >
            <Undo2 className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            aria-label="Redo"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed] disabled:opacity-35"
          >
            <Redo2 className="h-5 w-5" />
          </button>
        </div>

        <span className="pr-2.5 text-xs text-[#9aa0a6]">Edited just now</span>
      </div>
    </div>
  );
};

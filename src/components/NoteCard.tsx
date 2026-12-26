import React from 'react';
import { CheckSquare, Pin, Square, Trash2 } from 'lucide-react';
import type { NoteItem } from '../data/notes';

interface NoteCardProps {
  note: NoteItem;
  onOpen: (note: NoteItem) => void;
  onToggleChecklistItem?: (noteId: string, itemIndex: number) => void;
  onDelete?: (noteId: string) => void;
}

export const NoteCard: React.FC<NoteCardProps> = ({
  note,
  onOpen,
  onToggleChecklistItem,
  onDelete,
}) => {
  const isDefaultColor =
    !note.color || note.color === '#202124' || note.color === '#131314';
  const surfaceColor = isDefaultColor ? '#131314' : note.color;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(note)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(note);
        }
      }}
      style={{ backgroundColor: surfaceColor }}
      className={`group mb-2.5 break-inside-avoid rounded-2xl p-4 text-left transition-transform duration-150 hover:brightness-105 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a8c7fa] ${
        isDefaultColor ? 'border border-[#444746]/85' : 'border border-white/10'
      }`}
    >
      {(note.title || note.pinned) && (
        <div className="mb-1.5 flex items-start justify-between gap-2">
          {note.title ? (
            <h3 className="text-[15px] font-medium leading-snug text-[#e3e3e3] break-words">
              {note.title}
            </h3>
          ) : (
            <span />
          )}
          {note.pinned && (
            <Pin
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9aa0a6] opacity-70"
              aria-hidden="true"
            />
          )}
        </div>
      )}

      {note.checklist && note.checklist.length > 0 ? (
        <div className="space-y-1.5">
          {note.checklist.map((item, idx) => (
            <div
              key={`${note.id}-item-${idx}`}
              className={`flex items-start gap-2 text-[14px] leading-snug ${
                item.done ? 'text-[#8e918f] line-through' : 'text-[#d2d5d9]'
              }`}
            >
              <button
                type="button"
                aria-label={
                  item.done
                    ? `Mark ${item.text} incomplete`
                    : `Mark ${item.text} complete`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleChecklistItem?.(note.id, idx);
                }}
                className="mt-0.5 shrink-0 text-[#9aa0a6] hover:text-[#e3e3e3]"
              >
                {item.done ? (
                  <CheckSquare className="h-4 w-4" />
                ) : (
                  <Square className="h-4 w-4" />
                )}
              </button>
              <span className="break-words">{item.text}</span>
            </div>
          ))}
        </div>
      ) : note.body ? (
        <p className="whitespace-pre-line break-words text-[14px] leading-[1.45] text-[#e3e3e3]/95">
          {note.body}
        </p>
      ) : null}

      {(note.label || onDelete) && (
        <div className="mt-2.5 flex items-center justify-between gap-2">
          {note.label ? (
            <span className="truncate text-[11px] font-medium text-[#9aa0a6]">
              {note.label}
            </span>
          ) : (
            <span />
          )}
          {onDelete && (
            <button
              type="button"
              aria-label={note.trashed ? 'Delete note forever' : 'Delete note'}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(note.id);
              }}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#8e918f]/75 transition hover:bg-black/25 hover:text-[#f28b82]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Brush,
  CheckSquare,
  Film,
  Image,
  Link2,
  MapPin,
  Music,
  Plane,
  Quote,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type { NoteItem } from '../data/notes';
import { NoteCard } from './NoteCard';

interface SearchViewProps {
  open: boolean;
  notes: NoteItem[];
  onClose: () => void;
  onOpenNote: (note: NoteItem) => void;
  onToggleChecklistItem: (noteId: string, idx: number) => void;
  onOpenTravelTicket: () => void;
}

const TYPE_TILES = [
  { label: 'Lists', icon: CheckSquare },
  { label: 'Images', icon: Image },
  { label: 'Drawings', icon: Brush },
  { label: 'URLs', icon: Link2 },
];

const THING_TILES = [
  { label: 'Food', icon: UtensilsCrossed },
  { label: 'Music', icon: Music },
  { label: 'Books', icon: BookOpen },
  { label: 'Places', icon: MapPin },
];

const EXTRA_THING_TILES = [
  { label: 'Movies', icon: Film },
  { label: 'Quotes', icon: Quote },
  { label: 'Shopping', icon: ShoppingBag },
];

export const SearchView: React.FC<SearchViewProps> = ({
  open,
  notes,
  onClose,
  onOpenNote,
  onToggleChecklistItem,
  onOpenTravelTicket,
}) => {
  const [query, setQuery] = useState('');
  const [thingsExpanded, setThingsExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setThingsExpanded(false);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  if (!open) return null;

  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? notes.filter((n) => {
        if (trimmed === 'lists' && n.checklist && n.checklist.length > 0) {
          return true;
        }
        const text = `${n.title} ${n.body || ''} ${n.label} ${
          (n.checklist || []).map((c) => c.text).join(' ')
        }`.toLowerCase();
        return text.includes(trimmed);
      })
    : [];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#202124]">
      <header className="flex h-14 items-center gap-1.5 border-b border-white/10 px-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your notes"
          autoComplete="off"
          className="w-full flex-1 bg-transparent text-base text-[#e8eaed] placeholder-[#9aa0a6] outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-white/8 hover:text-[#e8eaed]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </header>

      <div className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-4 pt-3 pb-10">
        {!trimmed ? (
          <div>
            <div className="mt-2 mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-medium tracking-wide text-[#9aa0a6]">Types</h2>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {TYPE_TILES.map(({ label, icon: Icon }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setQuery(label)}
                  className="flex flex-col items-center justify-center gap-2.5 rounded-xl bg-[#28292c] px-2 py-5 text-[13px] text-[#e8eaed] transition hover:bg-[#323438] active:bg-[#35373b]"
                >
                  <Icon className="h-6 w-6 text-[#8ab4f8]" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="mt-6 mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-medium tracking-wide text-[#9aa0a6]">Things</h2>
              <button
                type="button"
                onClick={() => setThingsExpanded((prev) => !prev)}
                className="rounded-md px-2 py-1 text-[13px] font-medium text-[#8ab4f8] transition hover:bg-[#8ab4f8]/10"
              >
                {thingsExpanded ? 'Less' : 'More'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {THING_TILES.map(({ label, icon: Icon }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setQuery(label)}
                  className="flex flex-col items-center justify-center gap-2.5 rounded-xl bg-[#28292c] px-2 py-5 text-[13px] text-[#e8eaed] transition hover:bg-[#323438] active:bg-[#35373b]"
                >
                  <Icon className="h-6 w-6 text-[#8ab4f8]" />
                  <span>{label}</span>
                </button>
              ))}

              {thingsExpanded && (
                <>
                  <button
                    type="button"
                    onClick={onOpenTravelTicket}
                    className="flex flex-col items-center justify-center gap-2.5 rounded-xl bg-[#28292c] px-2 py-5 text-[13px] text-[#e8eaed] transition hover:bg-[#323438] active:bg-[#35373b]"
                  >
                    <Plane className="h-6 w-6 text-[#8ab4f8]" />
                    <span>Travel</span>
                  </button>
                  {EXTRA_THING_TILES.map(({ label, icon: Icon }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setQuery(label)}
                      className="flex flex-col items-center justify-center gap-2.5 rounded-xl bg-[#28292c] px-2 py-5 text-[13px] text-[#e8eaed] transition hover:bg-[#323438] active:bg-[#35373b]"
                    >
                      <Icon className="h-6 w-6 text-[#8ab4f8]" />
                      <span>{label}</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        ) : filtered.length > 0 ? (
          <div className="columns-2 gap-2.5 pt-2 md:columns-3">
            {filtered.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                onOpen={onOpenNote}
                onToggleChecklistItem={onToggleChecklistItem}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-center text-[#9aa0a6]">
            <p className="text-sm">No matching notes found for &ldquo;{query.trim()}&rdquo;.</p>
          </div>
        )}
      </div>
    </div>
  );
};

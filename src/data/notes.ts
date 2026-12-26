export interface ChecklistItem {
  text: string;
  done: boolean;
}

export interface NoteItem {
  id: string;
  pinned: boolean;
  archived?: boolean;
  trashed?: boolean;
  color: string;
  title: string;
  body?: string;
  checklist?: ChecklistItem[];
  label: string;
  updatedAt?: number;
}

export type NavSection = 'notes' | 'reminders' | 'archive' | 'trash';

export const EDITOR_COLORS = [
  { hex: '#202124', name: 'Default' },
  { hex: '#5c2b29', name: 'Coral' },
  { hex: '#614a19', name: 'Peach' },
  { hex: '#635d19', name: 'Sand' },
  { hex: '#345920', name: 'Sage' },
  { hex: '#16504b', name: 'Fog' },
  { hex: '#1e3a5f', name: 'Storm' },
  { hex: '#42275e', name: 'Dusk' },
  { hex: '#5b2245', name: 'Blossom' },
] as const;

export const INITIAL_NOTES: NoteItem[] = [
  {
    id: 'n1',
    pinned: true,
    color: '#1e3a5f',
    title: 'Weekend Groceries',
    checklist: [
      { text: 'Cold brew concentrate', done: false },
      { text: 'Avocados & sourdough', done: false },
      { text: 'Oat milk', done: true },
      { text: 'Cherry tomatoes', done: false },
    ],
    label: 'Personal',
  },
  {
    id: 'n2',
    pinned: true,
    color: '#202124',
    title: 'Books to read',
    body: '- Tomorrow, and Tomorrow, and Tomorrow\n- Project Hail Mary\n- Piranesi',
    label: 'Books',
  },
  {
    id: 'n3',
    pinned: false,
    color: '#16504b',
    title: 'Pasta Sauce Recipe',
    body: 'Simmer crushed San Marzano tomatoes with garlic, olive oil, basil stems, and a pinch of red chili flakes for 35 mins.',
    label: 'Food',
  },
  {
    id: 'n4',
    pinned: false,
    color: '#202124',
    title: 'Gym Split',
    body: 'Mon: Push\nWed: Pull\nFri: Legs & Core\nSat: 5km easy run',
    label: '',
  },
  {
    id: 'n5',
    pinned: false,
    color: '#614a19',
    title: 'Playlist Ideas',
    body: 'Late night lo-fi, Khruangbin, Fred again.., Men I Trust',
    label: 'Music',
  },
  {
    id: 'n6',
    pinned: false,
    color: '#42275e',
    title: 'Cafe Spots',
    body: '1. Blue Tokai\n2. Third Wave Coffee\n3. Subko Roastery',
    label: 'Places',
  },
];

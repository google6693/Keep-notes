import React from 'react';
import {
  Archive,
  Bell,
  HelpCircle,
  Lightbulb,
  Plus,
  Settings,
  Trash2,
} from 'lucide-react';
import type { NavSection } from '../data/notes';
import { PWAInstallButton } from './PWAInstallButton';

interface NavDrawerProps {
  open: boolean;
  currentNav: NavSection;
  onClose: () => void;
  onSelectNav: (nav: NavSection) => void;
  onOpenInfo: (kind: 'label' | 'settings' | 'help') => void;
}

export const NavDrawer: React.FC<NavDrawerProps> = ({
  open,
  currentNav,
  onClose,
  onSelectNav,
  onOpenInfo,
}) => {
  const itemClass = (active: boolean) =>
    `flex h-12 w-full items-center gap-5 rounded-r-full px-6 text-left text-sm font-medium transition-colors ${
      active
        ? 'bg-[#41331c] text-[#fdd663]'
        : 'text-[#e8eaed] hover:bg-white/8 active:bg-white/10'
    }`;

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-black/55 transition-opacity duration-200 ${
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden={!open}
      />
      <aside
        aria-label="Navigation drawer"
        className={`fixed top-0 bottom-0 left-0 z-[41] flex w-[296px] max-w-[82vw] flex-col overflow-y-auto bg-[#202124] py-4 pr-3 shadow-2xl transition-transform duration-200 ease-out ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="font-display flex items-center gap-2.5 px-5 pt-2 pb-5 text-[21px] font-semibold tracking-tight text-[#e8eaed]">
          <img
            src="./assets/aistudio/images__5__3c1cfb38.jpeg"
            alt="Keep Notes"
            className="h-7 w-7 shrink-0 rounded-lg bg-white object-contain p-0.5"
          />
          <span className="flex items-center gap-1.5">
            <span>Keep</span>
            <span className="font-normal text-[#9aa0a6]">Notes</span>
          </span>
        </div>

        <button
          type="button"
          className={itemClass(currentNav === 'notes')}
          onClick={() => {
            onSelectNav('notes');
            onClose();
          }}
        >
          <Lightbulb className={`h-5 w-5 ${currentNav === 'notes' ? 'text-[#fdd663]' : 'text-[#9aa0a6]'}`} />
          <span>Notes</span>
        </button>

        <button
          type="button"
          className={itemClass(currentNav === 'reminders')}
          onClick={() => {
            onSelectNav('reminders');
            onClose();
          }}
        >
          <Bell className={`h-5 w-5 ${currentNav === 'reminders' ? 'text-[#fdd663]' : 'text-[#9aa0a6]'}`} />
          <span>Reminders</span>
        </button>

        <button
          type="button"
          className={itemClass(false)}
          onClick={() => {
            onClose();
            onOpenInfo('label');
          }}
        >
          <Plus className="h-5 w-5 text-[#9aa0a6]" />
          <span>Create new label</span>
        </button>

        <div className="my-2 ml-5 h-px bg-white/10" />

        <button
          type="button"
          className={itemClass(currentNav === 'archive')}
          onClick={() => {
            onSelectNav('archive');
            onClose();
          }}
        >
          <Archive className={`h-5 w-5 ${currentNav === 'archive' ? 'text-[#fdd663]' : 'text-[#9aa0a6]'}`} />
          <span>Archive</span>
        </button>

        <button
          type="button"
          className={itemClass(currentNav === 'trash')}
          onClick={() => {
            onSelectNav('trash');
            onClose();
          }}
        >
          <Trash2 className={`h-5 w-5 ${currentNav === 'trash' ? 'text-[#fdd663]' : 'text-[#9aa0a6]'}`} />
          <span>Trash</span>
        </button>

        <div className="my-2 ml-5 h-px bg-white/10" />

        <button
          type="button"
          className={itemClass(false)}
          onClick={() => {
            onClose();
            onOpenInfo('settings');
          }}
        >
          <Settings className="h-5 w-5 text-[#9aa0a6]" />
          <span>Settings</span>
        </button>

        <button
          type="button"
          className={itemClass(false)}
          onClick={() => {
            onClose();
            onOpenInfo('help');
          }}
        >
          <HelpCircle className="h-5 w-5 text-[#9aa0a6]" />
          <span>Help &amp; feedback</span>
        </button>

        <div className="mt-auto pt-4">
          <PWAInstallButton variant="drawer" onAction={onClose} />
        </div>
      </aside>
    </>
  );
};

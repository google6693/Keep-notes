import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-18 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#41331c] px-3.5 py-2 text-xs font-medium text-[#fdd663] shadow-lg ring-1 ring-[#fdd663]/25"
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>Offline mode — showing saved notes</span>
    </div>
  );
};

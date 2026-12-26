import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-5 left-4 z-50 flex items-center gap-2 rounded-full bg-[#2f4d78] px-3.5 py-2 text-xs font-medium text-[#d3e3fd] shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>Offline mode</span>
    </div>
  );
};

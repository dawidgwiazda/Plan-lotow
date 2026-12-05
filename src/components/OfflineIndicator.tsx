import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 rounded-xl bg-amber-950/95 border border-amber-500/60 px-3.5 py-2 text-xs font-bold text-amber-200 shadow-xl"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-amber-400" />
      <span>Tryb offline — Kalendarz, Loty i PNG działają lokalnie</span>
    </div>
  );
};

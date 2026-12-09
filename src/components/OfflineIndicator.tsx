import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 right-4 sm:right-auto z-40 flex items-center gap-2 rounded-xl bg-[#92400E] px-3.5 py-2.5 text-xs font-medium text-white shadow-lg no-print"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Mode Offline — Menampilkan data tersimpan sementara.</span>
    </div>
  );
}

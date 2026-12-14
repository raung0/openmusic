import { useCallback, useRef, useState } from "react";
type Notice = { id: number; message: string };

export function useNotifications() {
  const [notices, setNotices] = useState<Notice[]>([]);

  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setNotices((current) => current.filter((item) => item.id !== id));
  }, []);
  const notify = useCallback(
    (message: string) => {
      const id = ++nextId.current;
      setNotices((current) => [...current, { id, message }]);
      window.setTimeout(() => dismiss(id), 6000);
    },
    [dismiss],
  );

  return {
    notify,
    notifications: (
      <div
        className="fixed top-4 right-4 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
        aria-live="polite"
      >
        {notices.map((notice) => (
          <div
            key={notice.id}
            className="flex items-start justify-between gap-4 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-3 text-sm text-white shadow-xl"
          >
            <span>{notice.message}</span>
            <button
              aria-label="Dismiss notification"
              onClick={() => dismiss(notice.id)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    ),
  };
}

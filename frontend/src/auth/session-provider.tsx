import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import { apiUrl } from "@/lib/api";
import { useNotifications } from "@/components/notifications";
import { SessionContext, type Session } from "./session";
import { useConnectionStatus } from "./use-connection-status";
import {
  restoreSession,
  restoreBase,
  readSession,
  storageKey,
  baseStorageKey,
  tokenExpiry,
} from "./session-storage";
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [initial] = useState(restoreSession);
  const [session, setSession] = useState(initial.session);
  const [base, setBase] = useState<string | null>(
    () => initial.session?.base ?? restoreBase(),
  );
  const [remember, setRemember] = useState(initial.remember);

  const [pictureVersion, setPictureVersion] = useState(0);
  const persistedToken = useRef(session?.token);

  const passwordChange = useRef<Promise<boolean> | null>(null);

  const { notify, notifications } = useNotifications();
  useEffect(() => {
    try {
      if (session && remember) {
        const stored = readSession(localStorage);
        if (
          stored &&
          persistedToken.current &&
          stored.token !== persistedToken.current &&
          stored.base === session.base &&
          stored.user.id === session.user.id
        ) {
          persistedToken.current = stored.token;
          setSession(stored);
          return;
        }
        localStorage.setItem(storageKey, JSON.stringify(session));
        sessionStorage.removeItem(storageKey);
      } else if (session) {
        sessionStorage.setItem(storageKey, JSON.stringify(session));
        localStorage.removeItem(storageKey);
      } else {
        sessionStorage.removeItem(storageKey);
        localStorage.removeItem(storageKey);
      }
      persistedToken.current = session?.token;
      if (base !== null) localStorage.setItem(baseStorageKey, base);
      else {
        localStorage.removeItem(baseStorageKey);
        sessionStorage.removeItem(baseStorageKey);
      }
    } catch {}
  }, [session, base, remember]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (
        event.storageArea !== localStorage ||
        event.key !== storageKey ||
        !event.oldValue
      )
        return;
      try {
        const previous = JSON.parse(event.oldValue);
        const replacement = event.newValue ? readSession(localStorage) : null;
        setSession((current) => {
          if (!current || current.token !== previous?.token) return current;
          persistedToken.current = replacement?.token;
          return replacement?.base === current.base &&
            replacement.user.id === current.user.id
            ? replacement
            : null;
        });
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const expireSession = useCallback(
    (token: string) => {
      setSession((current) => (current?.token === token ? null : current));
      notify("Your session has expired. Please log in again.");
    },
    [notify],
  );

  const authenticatedFetch = useCallback(
    async (account: Session, path: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headers.set("Authorization", `Bearer ${account.token}`);
      const changingPassword =
        (path === `/users/${account.user.id}/password` ||
          path === "/users/me/password") &&
        init?.method === "PUT";
      let finishChange: ((changed: boolean) => void) | undefined;
      let pendingChange: Promise<boolean> | null = null;
      let passwordChanged = false;
      if (changingPassword) {
        pendingChange = new Promise<boolean>((resolve) => {
          finishChange = resolve;
        });
        passwordChange.current = pendingChange;
      }
      try {
        const response = await fetch(apiUrl(account.base, path), {
          ...init,
          headers,
        });
        if (changingPassword && response.ok) {
          const result = await response.clone().json();
          if (typeof result.token === "string") {
            setSession((current) =>
              current?.token === account.token
                ? { ...current, token: result.token }
                : current,
            );
            passwordChanged = true;
          }
        }
        if (response.status === 401) {
          const changed =
            !changingPassword &&
            passwordChange.current &&
            (await passwordChange.current);
          if (!changed) expireSession(account.token);
        }
        return response;
      } finally {
        if (pendingChange && passwordChange.current === pendingChange)
          passwordChange.current = null;
        finishChange?.(passwordChanged);
      }
    },
    [expireSession],
  );

  const refreshUser = useEffectEvent(async (signal: AbortSignal) => {
    if (!session) return;
    const response = await authenticatedFetch(session, "/users/me", { signal });
    if (!response.ok) return;
    const user = await response.json();
    setSession((current) =>
      current?.token === session.token && current.user === session.user
        ? { ...current, user }
        : current,
    );
  });

  const token = session?.token;
  useEffect(() => {
    if (token === undefined) return;
    const expiry = tokenExpiry(token) ?? 0;
    let timer: number;
    const checkExpiry = () => {
      const remaining = expiry - Date.now();
      if (remaining <= 0) return expireSession(token);
      timer = window.setTimeout(
        checkExpiry,
        Math.min(remaining, 2_147_483_647),
      );
    };
    checkExpiry();
    const controller = new AbortController();
    if (expiry > Date.now())
      void refreshUser(controller.signal).catch(() => {});
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [token, expireSession]);

  useConnectionStatus(base, notify);
  return (
    <SessionContext.Provider
      value={{
        session,
        base,
        setBase,
        signIn: (account, rememberMe) => {
          setRemember(rememberMe);
          setSession(account);
        },
        signOut: () => {
          setSession(null);
          notify("Signed out.");
        },
        authenticatedFetch,
        updateAccount: (username, display_name, account) =>
          setSession((current) =>
            current?.base === account.base &&
            current.user.id === account.user.id &&
            current.token === account.token
              ? {
                  ...current,
                  user: { ...current.user, username, display_name },
                }
              : current,
          ),
        notify,
        pictureVersion,
        refreshPicture: () => setPictureVersion((value) => value + 1),
      }}
    >
      {children}

      {notifications}
    </SessionContext.Provider>
  );
}

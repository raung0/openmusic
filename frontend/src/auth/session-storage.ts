import type { Session } from "./session";
export const storageKey = "openmusic.session";
export const baseStorageKey = "openmusic.instance";

export function tokenExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return typeof payload.exp === "number" && Number.isFinite(payload.exp)
      ? payload.exp * 1000
      : null;
  } catch {
    return null;
  }
}

export function readSession(storage: Storage): Session | null {
  try {
    const value = JSON.parse(storage.getItem(storageKey) ?? "null");
    if (
      value &&
      typeof value.base === "string" &&
      typeof value.token === "string" &&
      typeof value.user?.id === "number" &&
      typeof value.user?.username === "string" &&
      typeof value.user?.display_name === "string" &&
      (tokenExpiry(value.token) ?? 0) > Date.now()
    )
      return value;
  } catch {
    return null;
  }
  return null;
}

export function restoreSession() {
  try {
    const temporary = readSession(sessionStorage);
    const session = temporary ?? readSession(localStorage);
    return { session, remember: !!session && !temporary };
  } catch {
    return { session: null, remember: false };
  }
}

export function restoreBase(): string | null {
  try {
    return (
      localStorage.getItem(baseStorageKey) ??
      sessionStorage.getItem(baseStorageKey)
    );
  } catch {
    return null;
  }
}

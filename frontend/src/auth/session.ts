import { createContext, useContext } from "react";

type User = {
  id: number;
  username: string;
  display_name: string;
  account_type: "Admin" | "User" | "Guest";
};

export type Session = { base: string; token: string; user: User };

type Context = {
  session: Session | null;
  base: string | null;
  setBase: (base: string | null) => void;
  signIn: (session: Session, remember: boolean) => void;
  signOut: () => void;
  authenticatedFetch: (
    session: Session,
    path: string,
    init?: RequestInit,
  ) => Promise<Response>;
  updateAccount: (username: string, name: string, account: Session) => void;
  notify: (message: string) => void;
  pictureVersion: number;
  refreshPicture: () => void;
};

export const SessionContext = createContext<Context | null>(null);

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error("SessionProvider is missing");
  return context;
}

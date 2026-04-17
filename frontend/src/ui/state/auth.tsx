import React from "react";
import { api } from "../utils/api";

type Role = "ADMIN" | "TEACHER" | "STUDENT";
type User = { id: string; username: string; role: Role };

type AuthState = {
  user: User | null;
  accessToken: string | null;
  setAuth: (s: { user: User; accessToken: string }) => void;
  clear: () => void;
};

const AuthCtx = React.createContext<AuthState | null>(null);

export function AuthProvider(props: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(() => {
    const raw = localStorage.getItem("uams_user");
    return raw ? (JSON.parse(raw) as User) : null;
  });
  const [accessToken, setAccessToken] = React.useState<string | null>(() => localStorage.getItem("uams_access"));

  const setAuth = React.useCallback((s: { user: User; accessToken: string }) => {
    setUser(s.user);
    setAccessToken(s.accessToken);
    localStorage.setItem("uams_user", JSON.stringify(s.user));
    localStorage.setItem("uams_access", s.accessToken);
  }, []);

  const clear = React.useCallback(() => {
    setUser(null);
    setAccessToken(null);
    localStorage.removeItem("uams_user");
    localStorage.removeItem("uams_access");
  }, []);

  React.useEffect(() => {
    api.setAccessToken(accessToken);
  }, [accessToken]);

  const value: AuthState = { user, accessToken, setAuth, clear };
  return <AuthCtx.Provider value={value}>{props.children}</AuthCtx.Provider>;
}

export function useAuth() {
  const v = React.useContext(AuthCtx);
  if (!v) throw new Error("AuthProvider missing");
  return v;
}


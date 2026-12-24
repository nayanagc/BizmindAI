import { useEffect, useState } from "react";
import { idbGet, idbSet, KV_STORE } from "@/lib/db/indexeddb";
import { readAuth, type AuthUser } from "./auth";

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const sync = async () => {
      const next = await readAuth();
      if (!alive) return;
      setUser(next);
      setReady(true);
    };
    void sync();
    const handler = () => void sync();
    window.addEventListener("bizmind-auth", handler);
    return () => {
      alive = false;
      window.removeEventListener("bizmind-auth", handler);
    };
  }, []);

  return { user, ready };
}

export function useTheme() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    let alive = true;
    void idbGet<string>(KV_STORE, "theme").then((stored) => {
      if (!alive) return;
      const next = stored === "light" ? "light" : "dark";
      setTheme(next);
      document.documentElement.classList.toggle("dark", next === "dark");
    });
    return () => { alive = false; };
  }, []);

  const toggle = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      void idbSet(KV_STORE, "theme", next);
      return next;
    });
  };

  return { theme, toggle };
}

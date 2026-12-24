import { idbDelete, idbGet, idbSet, KV_STORE } from "@/lib/db/indexeddb";

export type Role = "Admin";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  company: string;
  workspaceId: string;
  demo?: boolean;
  token: string;
};

type StoredUser = AuthUser & { passwordHash: string };

const AUTH_KEY = "auth:current";
const USERS_PREFIX = "user:";

function fakeJwt(payload: Record<string, unknown>) {
  const encode = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.local-signature`;
}

function makeId(prefix: string) {
  return `${prefix}_${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
}

async function hashPassword(password: string) {
  const bytes = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function persistSession(user: AuthUser) {
  await idbSet(KV_STORE, AUTH_KEY, user);
  window.dispatchEvent(new Event("bizmind-auth"));
  return user;
}

export async function readAuth(): Promise<AuthUser | null> {
  if (typeof window === "undefined") return null;
  try {
    return (await idbGet<AuthUser>(KV_STORE, AUTH_KEY)) ?? null;
  } catch {
    return null;
  }
}

export async function registerUser(name: string, email: string, password: string, company: string): Promise<AuthUser> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password || password.length < 8 || !name.trim() || !company.trim()) {
    throw new Error("Please provide your name, business name, email and a password of at least 8 characters.");
  }
  const existing = await idbGet<StoredUser>(KV_STORE, `${USERS_PREFIX}${normalizedEmail}`);
  if (existing) throw new Error("An account with this email already exists. Please sign in.");

  const user: AuthUser = {
    id: makeId("usr"),
    name: name.trim(),
    email: normalizedEmail,
    role: "Admin",
    company: company.trim(),
    workspaceId: makeId("ws"),
    token: fakeJwt({ sub: normalizedEmail, role: "Admin", exp: Date.now() + 86_400_000 }),
  };
  const stored: StoredUser = { ...user, passwordHash: await hashPassword(password) };
  await idbSet(KV_STORE, `${USERS_PREFIX}${normalizedEmail}`, stored);
  return persistSession(user);
}

export async function signIn(email: string, password: string): Promise<AuthUser> {
  const normalizedEmail = email.trim().toLowerCase();
  const stored = await idbGet<StoredUser>(KV_STORE, `${USERS_PREFIX}${normalizedEmail}`);
  if (!stored) throw new Error("No account found for this email. Please create an account first.");
  if (stored.passwordHash && (await hashPassword(password)) !== stored.passwordHash) throw new Error("Incorrect password.");
  const user: AuthUser = {
    id: stored.id,
    name: stored.name,
    email: stored.email,
    role: "Admin",
    company: stored.company,
    workspaceId: stored.workspaceId,
    demo: false,
    token: fakeJwt({ sub: stored.email, role: "Admin", exp: Date.now() + 86_400_000 }),
  };
  await idbSet(KV_STORE, `${USERS_PREFIX}${normalizedEmail}`, { ...stored, ...user });
  return persistSession(user);
}

export async function signInDemo(): Promise<AuthUser> {
  const user: AuthUser = {
    id: "usr_demo",
    name: "Demo Explorer",
    email: "demo@bizmind.ai",
    role: "Admin",
    company: "BizMind AI Demo",
    workspaceId: "ws_demo",
    demo: true,
    token: fakeJwt({ sub: "demo@bizmind.ai", role: "Admin", demo: true, exp: Date.now() + 86_400_000 }),
  };
  return persistSession(user);
}

export async function signOut() {
  await idbDelete(KV_STORE, AUTH_KEY);
  window.dispatchEvent(new Event("bizmind-auth"));
}

export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  Admin: [
    "dashboard", "transactions", "invoices", "customers", "vendors", "upload", "analysis",
    "history", "fraud", "forecast", "risk", "reports", "assistant", "notifications", "admin",
  ],
};

export function can(role: Role | undefined, area: string) {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(area);
}

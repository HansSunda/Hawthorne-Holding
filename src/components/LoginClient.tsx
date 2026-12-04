"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthUser, UserRole } from "@/lib/types";

interface LoginClientProps {
  initialUser: AuthUser | null;
  initialUsersList: AuthUser[];
}

const ROLES: UserRole[] = ["customer", "analyst", "manager", "admin"];

export function LoginClient({
  initialUser,
  initialUsersList,
}: LoginClientProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usersList, setUsersList] = useState<AuthUser[]>(initialUsersList);
  const [roleStatus, setRoleStatus] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const endpoint =
        mode === "signup" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        mode === "signup"
          ? { email, password, display_name: displayName }
          : { email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string; user?: AuthUser };
      if (!res.ok) {
        setError(data.error ?? "Authentication failed.");
        return;
      }

      if (data.user?.role === "admin") {
        const listRes = await fetch("/api/ops/users");
        if (listRes.ok) {
          const listData = (await listRes.json()) as { users: AuthUser[] };
          setUsersList(listData.users);
        }
      }

      router.refresh();
    } catch {
      setError("Network error occurred.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRoleChange(userId: string, newRole: UserRole) {
    setRoleStatus(null);
    const res = await fetch("/api/ops/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role: newRole }),
    });
    const data = (await res.json()) as { error?: string; user?: AuthUser };
    if (!res.ok) {
      setRoleStatus(data.error ?? "Failed to update role.");
      return;
    }
    setUsersList((prev) =>
      prev.map((u) => (u.id === userId && data.user ? data.user : u))
    );
    setRoleStatus(`Updated ${data.user?.email} to ${newRole}.`);
    router.refresh();
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="space-y-2">
        <div className="text-xs font-mono uppercase tracking-[0.14em] text-[#B45F24]">
          Neon PostgreSQL Session Auth · RBAC
        </div>
        <h1 className="font-serif text-3xl tracking-tight text-[#1C1714]">
          {initialUser ? "Account & Team Access" : "Sign In or Create Account"}
        </h1>
        <p className="text-sm text-[#5C4B3E]">
          Authentication runs directly on Lakebase Postgres (scrypt + HTTP-only
          session cookies). The very first account registered automatically
          receives the <span className="font-mono font-semibold">admin</span>{" "}
          role; subsequent members start as{" "}
          <span className="font-mono font-semibold">customer</span>.
        </p>
      </div>

      {!initialUser ? (
        <div className="border border-[#E2DACD] bg-white p-6 sm:p-8 space-y-6">
          <div className="flex border-b border-[#E2DACD]">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px cursor-pointer ${
                mode === "signin"
                  ? "border-[#1C1714] text-[#1C1714]"
                  : "border-transparent text-[#5C4B3E]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px cursor-pointer ${
                mode === "signup"
                  ? "border-[#1C1714] text-[#1C1714]"
                  : "border-transparent text-[#5C4B3E]"
              }`}
            >
              Sign Up (New Account)
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-[#5C4B3E] mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Hanif"
                  className="w-full px-3 py-2 border border-[#E2DACD] bg-[#F7F4EE] text-sm focus:outline-none focus:border-[#1C1714]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-[#5C4B3E] mb-1">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3 py-2 border border-[#E2DACD] bg-[#F7F4EE] text-sm focus:outline-none focus:border-[#1C1714]"
              />
            </div>

            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-[#5C4B3E] mb-1">
                Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 border border-[#E2DACD] bg-[#F7F4EE] text-sm focus:outline-none focus:border-[#1C1714]"
              />
            </div>

            {error && (
              <div className="p-3 border border-red-300 bg-red-50 text-xs font-mono text-red-800">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#1C1714] text-[#F7F4EE] text-sm font-medium hover:bg-[#332A24] disabled:opacity-60 cursor-pointer"
            >
              {loading
                ? "Processing..."
                : mode === "signup"
                ? "Create Account"
                : "Sign In"}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="border border-[#E2DACD] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-mono uppercase tracking-wider text-[#5C4B3E]">
                Signed In As
              </div>
              <div className="font-serif text-xl text-[#1C1714]">
                {initialUser.display_name}
              </div>
              <div className="text-xs font-mono text-[#5C4B3E]">
                {initialUser.email}
              </div>
            </div>
            <div className="px-3 py-1.5 border border-[#1C1714] bg-[#1C1714] text-[#F7F4EE] text-xs font-mono uppercase">
              ROLE: {initialUser.role}
            </div>
          </div>

          {initialUser.role === "admin" && (
            <div className="border border-[#E2DACD] bg-white p-6 space-y-4">
              <div>
                <h2 className="font-serif text-xl text-[#1C1714]">
                  Team &amp; Role Management
                </h2>
                <p className="text-xs text-[#5C4B3E]">
                  Promote registered team members between customer, analyst,
                  manager, and admin.
                </p>
              </div>

              {roleStatus && (
                <div className="p-2.5 border border-[#E2DACD] bg-[#F7F4EE] text-xs font-mono text-[#1C1714]">
                  {roleStatus}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2DACD] font-mono uppercase text-[#5C4B3E]">
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4">Email</th>
                      <th className="py-2">Role</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersList.map((member) => (
                      <tr key={member.id} className="border-b border-[#EFECE4]">
                        <td className="py-2.5 pr-4 font-medium">
                          {member.display_name}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[#5C4B3E]">
                          {member.email}
                        </td>
                        <td className="py-2.5">
                          <select
                            value={member.role}
                            onChange={(e) =>
                              handleRoleChange(
                                member.id,
                                e.target.value as UserRole
                              )
                            }
                            className="px-2 py-1 border border-[#E2DACD] bg-[#F7F4EE] font-mono text-xs"
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

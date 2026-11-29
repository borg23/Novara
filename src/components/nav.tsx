"use client";

import { AppLink, ReadOnlyNotice, currentPath, useIdentity } from "@/components/identity";
import { apiFetch } from "@/lib/api";
import { focusTimer } from "@/components/focus-timer-store";
import ThemeToggle from "@/components/theme-toggle";

const LINKS: { href: string; label: string; feature?: "gpa" | "focus" }[] = [
  { href: "/", label: "面板" },
  { href: "/homework", label: "作业" },
  { href: "/courses", label: "课程" },
  { href: "/gpa", label: "GPA", feature: "gpa" },
  { href: "/focus", label: "专注", feature: "focus" },
];

export default function Nav() {
  const { account, ready, loginHref, features } = useIdentity();
  const path = currentPath();
  const links = LINKS.filter((l) => !l.feature || features[l.feature]);

  async function logout() {
    await apiFetch("/auth/logout", { method: "POST" });
    // 退出登录后不把计时留给下一个账号。
    focusTimer.clearForLogout();
    window.location.href = "/login";
  }

  return (
    <header className="border-b border-line bg-surface/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <AppLink href="/" className="text-lg font-bold tracking-tight">
            Novara
          </AppLink>
          {ready && account && (
            <nav className="flex flex-wrap items-center gap-1 text-sm">
              {links.map((l) => (
                <AppLink
                  key={l.href}
                  href={l.href}
                  className={
                    path === l.href
                      ? "rounded-[6px] bg-accent-soft px-3 py-1.5 font-medium text-accent-strong"
                      : "rounded-[6px] px-3 py-1.5 text-muted hover:bg-surface-hover hover:text-ink"
                  }
                >
                  {l.label}
                </AppLink>
              ))}
            </nav>
          )}
        </div>
        {!ready ? null : account ? (
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm">
            <span className="min-w-0 [overflow-wrap:anywhere] text-muted">{account.displayName}</span>
            <ThemeToggle />
            {features.passwordAuth && (
              <button onClick={logout} className="btn-ghost !px-2.5 !py-1">
                退出
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm">
            <ThemeToggle />
            <AppLink href={loginHref} className="btn-primary">
              {features.passwordAuth ? "登录" : "用 Qoder 账号登录"}
            </AppLink>
            {features.passwordAuth && (
              <AppLink href="/register" className="btn-ghost">
                注册
              </AppLink>
            )}
          </div>
        )}
      </div>
      <ReadOnlyNotice />
    </header>
  );
}

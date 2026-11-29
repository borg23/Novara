"use client";

import { useRef, useState } from "react";
import { useIdentity } from "@/components/identity";
import { focusTimer } from "@/components/focus-timer-store";
import { usePopoverMenu } from "./popover-menu";

// 首页与控制台共用同一个账号入口：登录态是菜单，匿名是登录主按钮。
export default function AccountMenu() {
  const { account, ready, loginHref } = useIdentity();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  usePopoverMenu({
    menuRef,
    btnRef,
    itemSelector: '[role="menuitem"]',
    enabled: ready && account !== null,
  });

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/__qoder_auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error(String(res.status));
      // 退出登录后不把计时留给下一个账号。
      focusTimer.clearForLogout();
      window.location.assign("/");
    } catch {
      setError("退出失败，请刷新重试");
      setBusy(false);
    }
  }

  if (!ready) return null;

  if (!account) {
    return (
      <a className="btn btn-primary p1-login-btn" href={loginHref}>
        用 Qoder 登录
      </a>
    );
  }

  const name = account.displayName || "已登录";

  return (
    <div className="p1-account">
      <button
        ref={btnRef}
        id="account-btn"
        type="button"
        className="p1-account-btn"
        popoverTarget="account-menu"
        popoverTargetAction="toggle"
        aria-haspopup="menu"
        aria-controls="account-menu"
        aria-expanded="false"
        aria-label={`账号菜单：${name}`}
      >
        <span className="p1-account-prefix">Qoder 账号：</span>
        <span className="p1-account-name">{name}</span>
        <span className="p1-chevron" aria-hidden="true" />
      </button>

      <div
        ref={menuRef}
        id="account-menu"
        className="p1-account-menu"
        popover="auto"
        role="menu"
        aria-labelledby="account-btn"
      >
        <p className="p1-menu-label" role="none">
          Qoder 账号
        </p>
        <button
          type="button"
          role="menuitem"
          className="p1-menu-item"
          onClick={logout}
          disabled={busy}
        >
          {busy ? "退出中…" : "退出登录"}
        </button>
        {error && (
          <p className="p1-menu-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
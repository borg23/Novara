"use client";

import { useEffect } from "react";
import { useIdentity } from "@/components/identity";
import { focusTimer } from "@/components/focus-timer-store";

/**
 * 把身份交给模块级计时器 store：登录用户与匿名各用独立的 localStorage 键。
 * 挂在壳层而不是专注页，切到其他路由时计时与到期保存仍继续。
 */
export default function FocusTimerBridge() {
  const { ready, account, readOnly } = useIdentity();

  useEffect(() => {
    if (!ready) return;
    focusTimer.configure(account?.id ?? "anon", readOnly);
  }, [ready, account?.id, readOnly]);

  return null;
}
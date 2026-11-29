"use client";

import { useEffect, useRef, useState } from "react";
import { IdentityProvider, currentPath } from "@/components/identity";
import { ThemeProvider } from "@/components/theme-provider";
import FocusTimerBridge from "@/components/focus-timer-bridge";
import HomePage from "./home-page";
import ConsoleApp from "./console";

const LEGACY: Record<string, string> = {
  "/homework": "/console/homework/",
  "/courses": "/console/courses/",
  "/gpa": "/console/gpa/",
  "/focus": "/console/focus/",
};

const TITLES: Record<string, string> = {
  "/": "Novara · 作业与课程管理",
  "/console": "今天 · Novara 控制台",
  "/console/homework": "作业 · Novara 控制台",
  "/console/courses": "课程 · Novara 控制台",
  "/console/gpa": "GPA · Novara 控制台",
  "/console/focus": "专注 · Novara 控制台",
};

function pageTitle(path: string): string {
  if (TITLES[path]) return TITLES[path];
  if (path.startsWith("/console/courses/")) return "课程详情 · Novara 控制台";
  return "页面不存在 · Novara";
}

function UnknownPage() {
  return (
    <div className="p1-shell">
      <a className="p1-skip" href="#main-content">
        跳到主要内容
      </a>
      <main id="main-content" tabIndex={-1} className="p1-unknown">
        <p className="p1-unknown-code mono">404</p>
        <h1>页面不存在</h1>
        <p>这个地址不属于 Novara。</p>
        <div className="p1-unknown-actions">
          <a href="/" className="btn btn-primary">
            回到首页
          </a>
          <a href="/console/" className="btn btn-ghost">
            打开控制台
          </a>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const [path, setPath] = useState<string>(() => currentPath());
  const lastPath = useRef(path);

  useEffect(() => {
    const raw = window.location.pathname;
    const clean = raw.replace(/\/+$/, "") || "/";
    const legacy = LEGACY[clean];
    if (legacy && raw !== legacy) {
      window.history.replaceState(null, "", legacy);
      setPath(currentPath());
    } else if (raw.startsWith("/console") && !raw.endsWith("/")) {
      // 托管层只为带尾斜杠的深链回退到 SPA 壳，站内 canonical 统一补斜杠。
      window.history.replaceState(null, "", `${raw}/`);
    }
    const onPop = () => setPath(currentPath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // 站内路由变化（旧路径替换、前进后退）后把焦点送进 h1；首次加载不抢焦点。
  useEffect(() => {
    document.title = pageTitle(path);
    if (lastPath.current === path) return;
    lastPath.current = path;
    const main = document.querySelector("main");
    const target = main?.querySelector<HTMLElement>("h1") ?? main;
    if (!target) return;
    // 共享栏目页的 h1 没有 tabindex，补上才能接收程序化焦点。
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }, [path]);

  const isConsole = path === "/console" || path.startsWith("/console/");
  const loginPath = isConsole ? `${path}/` : "/console/";
  const loginHref = `/__qoder_auth/start?return_path=${encodeURIComponent(loginPath)}`;

  return (
    <IdentityProvider
      loginHref={loginHref}
      requireLogin={false}
      features={{ gpa: true, gpaUpload: false, focus: true, batchImport: false, weather: false, passwordAuth: false }}
    >
      <FocusTimerBridge />
      <ThemeProvider>
        {isConsole ? <ConsoleApp path={path} /> : path === "/" ? <HomePage /> : <UnknownPage />}
      </ThemeProvider>
    </IdentityProvider>
  );
}
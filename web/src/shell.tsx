"use client";

import { useEffect, useState } from "react";
import { IdentityProvider, currentPath } from "@/components/identity";
import { ThemeProvider } from "@/components/theme-provider";
import HomePage from "./home-page";
import ConsoleApp from "./console";

const LEGACY: Record<string, string> = {
  "/homework": "/console/homework/",
  "/courses": "/console/courses/",
  "/gpa": "/console/gpa/",
  "/focus": "/console/focus/",
};

function UnknownPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4 text-ink">
      <div className="card w-full max-w-md p-8 text-center">
        <p className="font-mono text-xs tracking-[0.2em] text-faint">404</p>
        <h1 className="mt-2 text-xl font-bold">页面不存在</h1>
        <p className="mt-2 text-sm text-muted">这个地址不属于 Novara。</p>
        <div className="mt-5 flex justify-center gap-2">
          <a href="/" className="btn-primary">
            回到首页
          </a>
          <a href="/console/" className="btn-ghost">
            打开控制台
          </a>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [path, setPath] = useState<string>(() => currentPath());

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

  const isConsole = path === "/console" || path.startsWith("/console/");
  const loginPath = isConsole ? `${path}/` : "/console/";
  const loginHref = `/__qoder_auth/start?return_path=${encodeURIComponent(loginPath)}`;

  return (
    <IdentityProvider
      loginHref={loginHref}
      requireLogin={false}
      features={{ gpa: true, gpaUpload: false, focus: true, batchImport: false, weather: false, passwordAuth: false }}
    >
      <ThemeProvider>
        {isConsole ? <ConsoleApp path={path} /> : path === "/" ? <HomePage /> : <UnknownPage />}
      </ThemeProvider>
    </IdentityProvider>
  );
}
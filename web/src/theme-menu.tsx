"use client";

import { useRef } from "react";
import { THEME_LABELS, type Theme } from "@/lib/theme";
import { useTheme } from "@/components/theme-provider";
import { usePopoverMenu } from "./popover-menu";

const THEME_ORDER: Theme[] = ["light", "dark", "system"];

function ThemeIcon({ theme }: { theme: Theme }) {
  if (theme === "light") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  }
  if (theme === "dark") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

// 三态是设置面：明确展示浅色 / 深色 / 跟随系统，而不是盲目循环。
export default function ThemeMenu() {
  const { theme, setTheme } = useTheme();
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  usePopoverMenu({
    menuRef,
    btnRef,
    itemSelector: '[role="menuitemradio"]',
    initialSelector: '[aria-checked="true"]',
  });

  const label = `主题（当前：${THEME_LABELS[theme]}）`;

  function choose(next: Theme) {
    setTheme(next);
    menuRef.current?.hidePopover();
    btnRef.current?.focus();
  }

  return (
    <>
      <button
        ref={btnRef}
        id="theme-btn"
        type="button"
        className="p1-icon-btn"
        popoverTarget="theme-menu"
        popoverTargetAction="toggle"
        aria-haspopup="menu"
        aria-controls="theme-menu"
        aria-expanded="false"
        aria-label={label}
        title={label}
      >
        <ThemeIcon theme={theme} />
      </button>

      <div
        ref={menuRef}
        id="theme-menu"
        className="p1-theme-menu"
        popover="auto"
        role="menu"
        aria-labelledby="theme-btn"
      >
        {THEME_ORDER.map((item) => (
          <button
            key={item}
            type="button"
            role="menuitemradio"
            aria-checked={theme === item}
            className="p1-menu-item p1-theme-item"
            onClick={() => choose(item)}
          >
            <span className="p1-theme-check" aria-hidden="true">
              {theme === item ? "✓" : ""}
            </span>
            <span>{THEME_LABELS[item]}</span>
          </button>
        ))}
      </div>
    </>
  );
}
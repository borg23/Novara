import { useEffect, type RefObject } from "react";

export function isPopoverOpen(el: HTMLElement): boolean {
  try {
    return el.matches(":popover-open");
  } catch {
    return false;
  }
}

// 原生 popover 负责点击外部关闭；这里只补 aria-expanded、初始焦点与键盘循环。
export function usePopoverMenu({
  menuRef,
  btnRef,
  itemSelector,
  initialSelector = itemSelector,
  enabled = true,
}: {
  menuRef: RefObject<HTMLElement | null>;
  btnRef: RefObject<HTMLElement | null>;
  itemSelector: string;
  initialSelector?: string;
  enabled?: boolean;
}) {
  useEffect(() => {
    if (!enabled) return;
    const menu = menuRef.current;
    const btn = btnRef.current;
    if (!menu || !btn) return;

    const sync = () => btn.setAttribute("aria-expanded", isPopoverOpen(menu) ? "true" : "false");
    const onToggle = () => {
      sync();
      if (!isPopoverOpen(menu)) return;
      requestAnimationFrame(() => {
        const target =
          menu.querySelector<HTMLElement>(initialSelector) ??
          menu.querySelector<HTMLElement>(itemSelector);
        target?.focus();
      });
    };
    const items = () => Array.from(menu.querySelectorAll<HTMLElement>(itemSelector));
    const onKey = (e: KeyboardEvent) => {
      const list = items();
      if (list.length === 0) return;
      if (e.key === "Escape") {
        e.preventDefault();
        menu.hidePopover();
        btn.focus();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") {
        return;
      }
      e.preventDefault();
      const index = list.indexOf(document.activeElement as HTMLElement);
      let next = 0;
      if (e.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % list.length;
      else if (e.key === "ArrowUp") next = index <= 0 ? list.length - 1 : index - 1;
      else if (e.key === "End") next = list.length - 1;
      list[next]?.focus();
    };
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && !menu.contains(next) && next !== btn) menu.hidePopover();
    };

    menu.addEventListener("toggle", onToggle);
    menu.addEventListener("keydown", onKey);
    menu.addEventListener("focusout", onFocusOut);
    return () => {
      menu.removeEventListener("toggle", onToggle);
      menu.removeEventListener("keydown", onKey);
      menu.removeEventListener("focusout", onFocusOut);
    };
  }, [menuRef, btnRef, itemSelector, initialSelector, enabled]);
}
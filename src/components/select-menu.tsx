"use client";

import { useEffect, useId, useRef, useState } from "react";

export interface SelectOption {
  value: string;
  label: string;
}

interface Props {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** 显式开启搜索；选项超过 8 项时自动开启。 */
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
}

type PopoverToggleEvent = Event & { newState?: string };

function Chevron() {
  return (
    <svg className="p1-select-chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M4 6.5 8 10.5l4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function SelectMenu({
  label,
  value,
  options,
  onChange,
  searchable,
  searchPlaceholder = "搜索",
  emptyText = "没有匹配项",
  disabled = false,
  className,
  triggerClassName,
}: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const listId = `select-list-${uid}`;
  const panelId = `select-panel-${uid}`;
  const anchorName = `--p1-select-${uid}`;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typeaheadRef = useRef("");
  const typeaheadTimerRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);

  const withSearch = searchable === true || options.length > 8;
  const selected = options.find((option) => option.value === value);
  const selectedLabel = selected?.label ?? "请选择";

  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed ? options.filter((option) => option.label.toLowerCase().includes(trimmed)) : options;
  const activeIndex = filtered.length === 0 ? -1 : Math.min(Math.max(active, 0), filtered.length - 1);
  const optionId = (index: number) => `${listId}-opt-${index}`;

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const onToggle = (event: Event) => {
      const next = (event as PopoverToggleEvent).newState === "open";
      setOpen(next);
      if (!next) setQuery("");
    };
    panel.addEventListener("toggle", onToggle);
    return () => panel.removeEventListener("toggle", onToggle);
  }, []);

  useEffect(() => {
    return () => {
      if (typeaheadTimerRef.current !== null) window.clearTimeout(typeaheadTimerRef.current);
    };
  }, []);

  // 点击面板外或滚动页面时关闭。
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      closePanel(false);
    };
    const onScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && panelRef.current?.contains(target)) return;
      closePanel(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const target = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    target?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, query]);

  function positionPanel() {
    const panel = panelRef.current;
    const trigger = triggerRef.current;
    if (!panel || !trigger || typeof window === "undefined") return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 224), Math.max(224, window.innerWidth - 32));
    panel.style.setProperty("--p1-select-min-width", `${width}px`);
    const anchorSupported =
      typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("anchor-name: --x");
    if (!anchorSupported) {
      const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - 8 - width));
      panel.style.left = `${left}px`;
      panel.style.top = `${rect.bottom + 6}px`;
      panel.style.width = `${width}px`;
    }
  }

  function openPanel() {
    if (disabled) return;
    const panel = panelRef.current;
    if (!panel) return;
    setQuery("");
    const selectedIndex = options.findIndex((option) => option.value === value);
    setActive(selectedIndex >= 0 ? selectedIndex : 0);
    positionPanel();
    if (typeof panel.showPopover === "function") {
      if (!panel.matches(":popover-open")) panel.showPopover();
    } else {
      panel.setAttribute("data-open", "true");
      setOpen(true);
    }
    window.requestAnimationFrame(() => {
      if (withSearch) searchRef.current?.focus();
      else listRef.current?.focus();
    });
  }

  function closePanel(returnFocus = true) {
    const panel = panelRef.current;
    if (panel) {
      if (panel.matches(":popover-open")) panel.hidePopover();
      panel.removeAttribute("data-open");
    }
    setOpen(false);
    setQuery("");
    if (returnFocus) triggerRef.current?.focus();
  }

  function choose(option: SelectOption) {
    onChange(option.value);
    closePanel(true);
  }

  function moveActive(step: number) {
    if (filtered.length === 0) return;
    const base = activeIndex < 0 ? (step > 0 ? -1 : 0) : activeIndex;
    const next = (base + step + filtered.length) % filtered.length;
    setActive(next);
  }

  function onTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (open) {
      if (event.key === "Escape") {
        event.preventDefault();
        closePanel();
      }
      return;
    }
    if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openPanel();
    }
  }

  function onNavigationKey(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(1);
      return true;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(-1);
      return true;
    }
    if (event.key === "Home") {
      event.preventDefault();
      if (filtered.length > 0) setActive(0);
      return true;
    }
    if (event.key === "End") {
      event.preventDefault();
      if (filtered.length > 0) setActive(filtered.length - 1);
      return true;
    }
    if (event.key === "Enter") {
      // 中文/日文输入法确认候选时会派发 Enter，不能把它当成选择 option。
      if (event.nativeEvent.isComposing || event.keyCode === 229) return true;
      event.preventDefault();
      if (activeIndex >= 0) choose(filtered[activeIndex]);
      return true;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closePanel();
      return true;
    }
    if (event.key === "Tab") {
      closePanel(false);
      return false;
    }
    return false;
  }

  function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    onNavigationKey(event);
  }

  function onListKeyDown(event: React.KeyboardEvent<HTMLUListElement>) {
    if (!withSearch && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typeaheadRef.current += event.key.toLowerCase();
      if (typeaheadTimerRef.current !== null) window.clearTimeout(typeaheadTimerRef.current);
      typeaheadTimerRef.current = window.setTimeout(() => {
        typeaheadRef.current = "";
      }, 600);
      const from = activeIndex + 1;
      for (let i = 0; i < filtered.length; i += 1) {
        const index = (from + i) % filtered.length;
        if (filtered[index].label.toLowerCase().startsWith(typeaheadRef.current)) {
          event.preventDefault();
          setActive(index);
          return;
        }
      }
    }
    onNavigationKey(event);
  }

  return (
    <div
      className={className ? `p1-select ${className}` : "p1-select"}
      style={{ ["--p1-select-anchor" as string]: anchorName } as React.CSSProperties}
    >
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        className={triggerClassName ? `p1-select-trigger ${triggerClassName}` : "p1-select-trigger"}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}：${selectedLabel}`}
        title={label}
        disabled={disabled}
        onClick={() => (open ? closePanel() : openPanel())}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="p1-select-value">{selectedLabel}</span>
        <Chevron />
      </button>

      <div
        ref={panelRef}
        id={panelId}
        popover="manual"
        className="p1-select-panel"
        style={{ ["--p1-select-anchor" as string]: anchorName } as React.CSSProperties}
      >
        {withSearch && (
          <div className="p1-select-search">
            <input
              ref={searchRef}
              type="search"
              value={query}
              placeholder={searchPlaceholder}
              autoComplete="off"
              aria-label={searchPlaceholder}
              aria-controls={listId}
              aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onSearchKeyDown}
            />
          </div>
        )}
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={label}
          tabIndex={-1}
          aria-activedescendant={!withSearch && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          onKeyDown={onListKeyDown}
          className="p1-select-list"
        >
          {filtered.map((option, index) => {
            const isSelected = option.value === value;
            return (
              <li
                key={option.value}
                id={optionId(index)}
                data-index={index}
                role="option"
                aria-selected={isSelected}
                data-active={index === activeIndex ? "true" : undefined}
                className="p1-select-option"
                onMouseMove={() => setActive(index)}
                onClick={() => choose(option)}
              >
                <span className="p1-select-check" aria-hidden="true">
                  {isSelected ? "✓" : ""}
                </span>
                <span className="p1-select-option-label">{option.label}</span>
              </li>
            );
          })}
        </ul>
        {filtered.length === 0 && (
          <p className="p1-select-empty" role="status">
            {emptyText}
          </p>
        )}
      </div>
    </div>
  );
}
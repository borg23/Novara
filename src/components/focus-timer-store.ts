"use client";

import { useSyncExternalStore } from "react";
import { apiFetch } from "@/lib/api";

export type TimerMode = "up" | "pomodoro";
export type TimerPhase =
  | "idle"
  | "up"
  | "focus"
  | "break"
  | "prompt"
  | "breakDone"
  | "settling"
  | "saveFailed";
export type BreakKind = "short" | "long";

export interface TimerSettings {
  focusMin: number;
  shortMin: number;
  longMin: number;
  sound: boolean;
  notification: boolean;
  wakeLock: boolean;
}

interface PendingRecord {
  mode: TimerMode;
  startedAt: string;
  durationSec: number;
  natural: boolean;
  /** 服务端幂等键，同时用作 focus_sessions.id；重试必须复用同一个值。 */
  clientId: string;
}

interface InternalState {
  /** 计时开始时的身份；保存前与当前 /auth/me 比对，避免跨账号误写。 */
  owner: string;
  mode: TimerMode;
  phase: TimerPhase;
  running: boolean;
  paused: boolean;
  /** 正计时当前一轮的起点；番茄钟为本次专注的原始起点；休息为休息起点。 */
  startedAt: number | null;
  endAt: number | null;
  /** 正计时暂停时已累计的秒数。 */
  accumulatedSec: number;
  /** 番茄钟暂停时剩余的秒数。 */
  remainingSec: number | null;
  plannedSec: number;
  rounds: number;
  breakKind: BreakKind;
  assignmentId: string;
  note: string;
  saved: boolean;
  sampleEnded: boolean;
  pending: PendingRecord | null;
  error: string;
  notice: string;
  announce: string;
}

export interface TimerView extends InternalState {
  ready: boolean;
  readOnly: boolean;
  identity: string | null;
  now: number;
  displaySec: number;
  countUpSec: number;
  focusedSec: number;
  settings: TimerSettings;
  settingsLoaded: boolean;
  supported: { audio: boolean; notification: boolean; wakeLock: boolean; locks: boolean };
  lastSavedAt: number;
}

interface StoredPrompt {
  v: 1;
  rounds: number;
  breakKind: BreakKind;
  savedAt: number;
}

interface StoredTimer {
  v: 1;
  owner: string;
  mode: TimerMode;
  phase: TimerPhase;
  running: boolean;
  paused: boolean;
  startedAt: number | null;
  endAt: number | null;
  durationSec: number;
  focusedSec: number;
  /** 正计时在最近一次暂停/恢复前的基数；运行中的秒数只由 startedAt 推算。 */
  pausedAccumSec: number;
  remainingSec: number | null;
  assignmentId: string;
  note: string;
  rounds: number;
  breakKind: BreakKind;
  saved: boolean;
  sampleEnded: boolean;
  pending: PendingRecord | null;
  /** 最近一次保存失败/待确认的原因；持久化后刷新仍向用户说明。 */
  error: string;
  updatedAt: number;
}

type WakeLockLike = { release: () => Promise<void> };
type WakeLockApi = { request: (type: "screen") => Promise<WakeLockLike> };
type CueKind = "start" | "pause" | "complete" | "breakStart" | "breakEnd" | "click";

const SETTINGS_KEY = "novara-pomodoro";
const TIMER_KEY_PREFIX = "novara-focus-timer:v1:";
const PROMPT_KEY_PREFIX = "novara-focus-prompt:v1:";
const LAST_IDENTITY_KEY = "novara-focus-timer:last";
const PROMPT_TTL_MS = 24 * 60 * 60 * 1000;
export const POMO_PRESETS = [15, 25, 45, 60];

const DEFAULT_SETTINGS: TimerSettings = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  sound: true,
  notification: false,
  wakeLock: false,
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function readStoredSettings(): TimerSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "null") as Partial<TimerSettings> | null;
    return {
      focusMin: clampInt(raw?.focusMin, 5, 180, DEFAULT_SETTINGS.focusMin),
      shortMin: clampInt(raw?.shortMin, 1, 60, DEFAULT_SETTINGS.shortMin),
      longMin: clampInt(raw?.longMin, 1, 60, DEFAULT_SETTINGS.longMin),
      sound: raw?.sound !== false,
      notification: raw?.notification === true,
      wakeLock: raw?.wakeLock === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function fmtClock(totalSeconds: number): string {
  const total = Math.max(0, Math.ceil(totalSeconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function fmtDurationText(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h} 小时 ${m} 分`;
  if (m > 0) return `${m} 分 ${s} 秒`;
  return `${s} 秒`;
}

function initialState(focusMin: number): InternalState {
  return {
    owner: "",
    mode: "up",
    phase: "idle",
    running: false,
    paused: false,
    startedAt: null,
    endAt: null,
    accumulatedSec: 0,
    remainingSec: null,
    plannedSec: focusMin * 60,
    rounds: 0,
    breakKind: "short",
    assignmentId: "",
    note: "",
    saved: false,
    sampleEnded: false,
    pending: null,
    error: "",
    notice: "",
    announce: "",
  };
}

function parsePrompt(raw: string | null): StoredPrompt | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<StoredPrompt> | null;
    if (!data || data.v !== 1) return null;
    const savedAt = typeof data.savedAt === "number" && Number.isFinite(data.savedAt) ? data.savedAt : 0;
    if (!savedAt || Date.now() - savedAt > PROMPT_TTL_MS) return null;
    return {
      v: 1,
      rounds: clampInt(data.rounds, 0, 4, 0),
      breakKind: data.breakKind === "long" ? "long" : "short",
      savedAt,
    };
  } catch {
    return null;
  }
}

function parseStored(raw: string | null): StoredTimer | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<StoredTimer> | null;
    if (!data || data.v !== 1) return null;
    const mode: TimerMode = data.mode === "pomodoro" ? "pomodoro" : "up";
    const phases: TimerPhase[] = ["idle", "up", "focus", "break", "prompt", "breakDone", "settling", "saveFailed"];
    const phase = phases.includes(data.phase as TimerPhase) ? (data.phase as TimerPhase) : "idle";
    const focusedSec = clampInt(data.focusedSec, 0, 86400, 0);
    return {
      v: 1,
      owner: typeof data.owner === "string" ? data.owner : "",
      mode,
      phase,
      running: data.running === true,
      paused: data.paused === true,
      startedAt: typeof data.startedAt === "number" && Number.isFinite(data.startedAt) ? data.startedAt : null,
      endAt: typeof data.endAt === "number" && Number.isFinite(data.endAt) ? data.endAt : null,
      durationSec: clampInt(data.durationSec, 1, 86400, DEFAULT_SETTINGS.focusMin * 60),
      focusedSec,
      pausedAccumSec: clampInt(data.pausedAccumSec, 0, 86400, mode === "up" ? focusedSec : 0),
      remainingSec:
        typeof data.remainingSec === "number" && Number.isFinite(data.remainingSec)
          ? clampInt(data.remainingSec, 0, 86400, 0)
          : null,
      assignmentId: typeof data.assignmentId === "string" ? data.assignmentId : "",
      note: typeof data.note === "string" ? data.note : "",
      rounds: clampInt(data.rounds, 0, 4, 0),
      breakKind: data.breakKind === "long" ? "long" : "short",
      saved: data.saved === true,
      sampleEnded: data.sampleEnded === true,
      pending:
        data.pending && typeof data.pending === "object" && typeof data.pending.startedAt === "string"
          ? {
              mode: data.pending.mode === "up" ? "up" : "pomodoro",
              startedAt: data.pending.startedAt,
              durationSec: clampInt(data.pending.durationSec, 1, 86400, 60),
              natural: data.pending.natural === true,
              clientId:
                typeof data.pending.clientId === "string" && data.pending.clientId !== ""
                  ? data.pending.clientId
                  : newIdempotencyKey(),
            }
          : null,
      error: typeof data.error === "string" ? data.error : "",
      updatedAt: Number.isFinite(data.updatedAt) ? (data.updatedAt as number) : Date.now(),
    };
  } catch {
    return null;
  }
}

function detectSupported() {
  if (typeof window === "undefined") return { audio: false, notification: false, wakeLock: false, locks: false };
  const audio =
    typeof AudioContext !== "undefined" ||
    "webkitAudioContext" in (window as unknown as Record<string, unknown>);
  return {
    audio,
    notification: typeof Notification !== "undefined",
    wakeLock: "wakeLock" in navigator,
    locks: !!navigator.locks && typeof navigator.locks.request === "function",
  };
}

class FocusTimerStore {
  private state: InternalState = initialState(DEFAULT_SETTINGS.focusMin);
  private settings: TimerSettings = DEFAULT_SETTINGS;
  private settingsLoaded = false;
  private supported = { audio: false, notification: false, wakeLock: false, locks: false };
  private ready = false;
  private readOnly = false;
  private identityToken: string | null = null;
  private storageKey: string | null = null;
  private promptKey: string | null = null;
  private now = typeof Date !== "undefined" ? Date.now() : 0;
  private lastSavedAt = 0;
  private cachedView: TimerView | null = null;
  private listeners = new Set<() => void>();
  private tickId: number | null = null;
  private busyTimer: number | null = null;
  private completing = false;
  private saving = false;
  private fiveMinAnnounced = false;
  private audio: AudioContext | null = null;
  private wakeLock: WakeLockLike | null = null;
  private storageBound = false;
  private visibilityBound = false;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getView = (): TimerView => {
    if (!this.cachedView) this.cachedView = this.buildView();
    return this.cachedView;
  };

  configure(identity: string, readOnly: boolean) {
    if (typeof window === "undefined") return;
    this.readOnly = readOnly;
    this.ready = true;
    this.ensureSettings();
    this.bindEvents();
    const nextKey = `${TIMER_KEY_PREFIX}${identity}`;
    const nextPromptKey = `${PROMPT_KEY_PREFIX}${identity}`;
    if (this.identityToken !== identity || this.storageKey !== nextKey) {
      // 切换账号（含登录/匿名互换）时清掉上一个身份的计时与完成提示，避免残留给下一个账号。
      try {
        const previous = window.localStorage.getItem(LAST_IDENTITY_KEY);
        if (previous && previous !== identity) {
          this.clearStorage(`${TIMER_KEY_PREFIX}${previous}`);
          window.localStorage.removeItem(`${PROMPT_KEY_PREFIX}${previous}`);
        }
        window.localStorage.setItem(LAST_IDENTITY_KEY, identity);
      } catch {
        // 存储不可用时仍按内存中的身份隔离。
      }
      if (this.storageKey && this.storageKey !== nextKey) this.clearStorage(this.storageKey);
      this.clearBusyTimer();
      if (this.promptKey && this.promptKey !== nextPromptKey) {
        try {
          window.localStorage.removeItem(this.promptKey);
        } catch {
          // 忽略不可用存储。
        }
      }
      this.identityToken = identity;
      this.storageKey = nextKey;
      this.promptKey = nextPromptKey;
      this.lastSavedAt = 0;
      this.completing = false;
      this.saving = false;
      this.loadStored(nextKey);
    }
    this.now = Date.now();
    this.notify();
  }

  clearForLogout() {
    if (typeof window === "undefined") return;
    this.clearBusyTimer();
    if (this.storageKey) this.clearStorage(this.storageKey);
    this.clearPrompt();
    try {
      window.localStorage.removeItem(LAST_IDENTITY_KEY);
    } catch {
      // 忽略不可用存储。
    }
    this.releaseWakeLock();
    this.identityToken = null;
    this.storageKey = null;
    this.promptKey = null;
    this.ready = false;
    this.readOnly = false;
    this.state = initialState(this.settings.focusMin);
    this.lastSavedAt = 0;
    this.fiveMinAnnounced = false;
    this.completing = false;
    this.saving = false;
    this.now = Date.now();
    this.notify();
  }

  setMode = (mode: TimerMode) => {
    if (this.state.phase !== "idle" || this.saving) return;
    this.state.mode = mode;
    this.state.rounds = 0;
    this.state.breakKind = "short";
    this.state.sampleEnded = false;
    this.state.error = "";
    this.state.notice = "";
    this.state.announce = "";
    this.state.plannedSec = this.settings.focusMin * 60;
    this.now = Date.now();
    this.persist();
    this.notify();
  };

  startUp = () => {
    if (!this.ready || this.saving) return;
    if (this.state.phase === "up" && this.state.paused) {
      this.resume();
      return;
    }
    if (this.state.phase !== "idle") return;
    this.now = Date.now();
    this.state = {
      ...this.state,
      owner: this.identityToken ?? "",
      mode: "up",
      phase: "up",
      running: true,
      paused: false,
      startedAt: this.now,
      endAt: null,
      accumulatedSec: 0,
      remainingSec: null,
      saved: false,
      sampleEnded: false,
      pending: null,
      error: "",
      notice: "",
    };
    this.state.announce = "正计时开始";
    this.unlockAudio();
    this.cue("start");
    this.persist();
    this.notify();
  };

  pause = () => {
    if (this.saving) return;
    this.now = Date.now();
    if (this.state.mode === "up" && this.state.phase === "up" && this.state.running) {
      const total = this.countUpSec();
      this.state.accumulatedSec = total;
      this.state.startedAt = null;
      this.state.running = false;
      this.state.paused = true;
      this.state.announce = `已暂停，正计时 ${fmtClock(total)}`;
      this.unlockAudio();
      this.cue("pause");
      this.persist();
      this.notify();
      return;
    }
    if (this.state.mode === "pomodoro" && this.state.phase === "focus" && this.state.running && this.state.endAt !== null) {
      const remaining = Math.max(0, Math.ceil((this.state.endAt - this.now) / 1000));
      if (remaining <= 0) {
        void this.finishFocus(true);
        return;
      }
      this.state.remainingSec = remaining;
      this.state.endAt = null;
      this.state.running = false;
      this.state.paused = true;
      this.state.announce = `已暂停，剩余 ${fmtClock(remaining)}`;
      this.releaseWakeLock();
      this.unlockAudio();
      this.cue("pause");
      this.persist();
      this.notify();
    }
  };

  resume = () => {
    if (this.saving) return;
    this.now = Date.now();
    if (this.state.mode === "up" && this.state.phase === "up" && this.state.paused) {
      this.state.startedAt = this.now;
      this.state.running = true;
      this.state.paused = false;
      this.state.announce = `继续正计时，已累计 ${fmtClock(this.countUpSec())}`;
      this.unlockAudio();
      this.cue("start");
      this.persist();
      this.notify();
      return;
    }
    if (this.state.mode === "pomodoro" && this.state.phase === "focus" && this.state.paused) {
      const remaining = this.state.remainingSec ?? this.state.plannedSec;
      this.state.endAt = this.now + remaining * 1000;
      this.state.remainingSec = null;
      this.state.running = true;
      this.state.paused = false;
      this.state.announce = `继续专注，剩余 ${fmtClock(remaining)}`;
      this.unlockAudio();
      this.cue("start");
      this.requestNotifications();
      void this.acquireWakeLock();
      this.persist();
      this.notify();
    }
  };

  clearUp = () => {
    if (this.state.mode !== "up" || this.saving) return;
    this.now = Date.now();
    this.state.phase = "idle";
    this.state.running = false;
    this.state.paused = false;
    this.state.startedAt = null;
    this.state.accumulatedSec = 0;
    this.state.sampleEnded = false;
    this.state.error = "";
    this.state.notice = "";
    this.state.announce = "已清零";
    this.unlockAudio();
    this.cue("click");
    this.clearPrompt();
    this.removeStored();
    this.notify();
  };

  finishUp = () => {
    if (this.state.mode !== "up" || this.state.phase !== "up" || this.saving) return;
    this.now = Date.now();
    const duration = this.countUpSec();
    if (duration < 1) return;
    const pending: PendingRecord = {
      mode: "up",
      startedAt: new Date(this.now - duration * 1000).toISOString(),
      durationSec: duration,
      natural: false,
      clientId: newIdempotencyKey(),
    };
    this.state.phase = "settling";
    this.state.running = false;
    this.state.paused = false;
    this.state.startedAt = null;
    this.state.accumulatedSec = duration;
    this.state.pending = pending;
    this.state.saved = false;
    this.state.error = "";
    this.state.notice = "";
    this.completing = true;
    this.persist();
    this.notify();
    void this.savePending(pending, true);
  };

  startFocus = () => {
    if (this.saving || !this.settingsLoaded) return;
    if (this.state.phase !== "idle" && this.state.phase !== "breakDone") return;
    this.now = Date.now();
    // 第 4 轮结束后的长休（无论是否跳过）都会在下一轮开始时重置轮次。
    if (this.state.breakKind === "long" && this.state.rounds >= 4) {
      this.state.rounds = 0;
    }
    const planned = this.settings.focusMin * 60;
    this.state.owner = this.identityToken ?? "";
    this.state.mode = "pomodoro";
    this.state.phase = "focus";
    this.state.running = true;
    this.state.paused = false;
    this.state.startedAt = this.now;
    this.state.endAt = this.now + planned * 1000;
    this.state.remainingSec = null;
    this.state.plannedSec = planned;
    this.state.saved = false;
    this.state.sampleEnded = false;
    this.state.pending = null;
    this.state.error = "";
    this.state.notice = "";
    this.state.announce = `专注开始，${this.settings.focusMin} 分钟`;
    this.fiveMinAnnounced = false;
    this.unlockAudio();
    this.cue("start");
    this.requestNotifications();
    void this.acquireWakeLock();
    this.clearPrompt();
    this.persist();
    this.notify();
  };

  startBreak = () => {
    if (this.state.phase !== "prompt" || this.saving) return;
    this.now = Date.now();
    const mins = this.state.breakKind === "long" ? this.settings.longMin : this.settings.shortMin;
    const sec = mins * 60;
    this.state.owner = this.identityToken ?? "";
    this.state.phase = "break";
    this.state.running = true;
    this.state.paused = false;
    this.state.startedAt = this.now;
    this.state.endAt = this.now + sec * 1000;
    this.state.remainingSec = null;
    this.state.plannedSec = sec;
    this.state.saved = false;
    this.state.sampleEnded = false;
    this.state.notice = "";
    this.state.error = "";
    this.state.announce = `休息开始，${mins} 分钟`;
    this.cue("breakStart");
    this.requestNotifications();
    void this.acquireWakeLock();
    this.clearPrompt();
    this.persist();
    this.notify();
  };

  skipBreak = () => {
    if (this.state.phase !== "prompt" && this.state.phase !== "break" && this.state.phase !== "breakDone") return;
    this.now = Date.now();
    this.state.phase = "idle";
    this.state.running = false;
    this.state.paused = false;
    this.state.startedAt = null;
    this.state.endAt = null;
    this.state.remainingSec = null;
    this.state.sampleEnded = false;
    this.state.notice = "";
    this.state.announce = "已跳过休息";
    this.state.plannedSec = this.settings.focusMin * 60;
    this.releaseWakeLock();
    this.unlockAudio();
    this.cue("click");
    this.clearPrompt();
    this.persist();
    this.notify();
  };

  finishFocus = (natural: boolean) => {
    if (this.state.phase !== "focus" || this.saving) return;
    this.now = Date.now();
    const planned = this.state.plannedSec;
    let duration: number;
    if (natural) {
      duration = planned;
    } else {
      const remaining = this.state.paused
        ? (this.state.remainingSec ?? 0)
        : this.state.endAt !== null
          ? Math.max(0, Math.ceil((this.state.endAt - this.now) / 1000))
          : 0;
      duration = Math.min(planned, Math.max(0, planned - remaining));
      if (duration < 1) return;
    }
    const start = this.state.startedAt ?? this.now;
    const pending: PendingRecord = {
      mode: "pomodoro",
      startedAt: new Date(start).toISOString(),
      durationSec: duration,
      natural,
      clientId: newIdempotencyKey(),
    };
    this.state.phase = "settling";
    this.state.running = false;
    this.state.paused = false;
    this.state.endAt = null;
    this.state.remainingSec = null;
    this.state.pending = pending;
    this.state.saved = false;
    this.state.error = "";
    this.state.notice = "";
    this.completing = true;
    this.releaseWakeLock();
    this.persist();
    this.notify();
    // 自然到期属于自动保存；提前结束是用户手势，可直接保存。
    void this.savePending(pending, !natural);
  };

  retrySave = () => {
    if (this.state.phase !== "saveFailed" || !this.state.pending || this.saving) return;
    const pending = this.state.pending;
    this.state.phase = "settling";
    this.state.error = "";
    this.completing = true;
    this.persist();
    this.notify();
    void this.savePending(pending, true);
  };

  setAssignment = (assignmentId: string) => {
    if (this.state.assignmentId === assignmentId) return;
    this.state.assignmentId = assignmentId;
    this.persist();
    this.notify();
  };

  setNote = (note: string) => {
    if (this.state.note === note) return;
    this.state.note = note;
    this.persist();
    this.notify();
  };

  updateSettings = (patch: Partial<TimerSettings>) => {
    const next: TimerSettings = {
      ...this.settings,
      ...patch,
      focusMin: clampInt(patch.focusMin ?? this.settings.focusMin, 5, 180, this.settings.focusMin),
      shortMin: clampInt(patch.shortMin ?? this.settings.shortMin, 1, 60, this.settings.shortMin),
      longMin: clampInt(patch.longMin ?? this.settings.longMin, 1, 60, this.settings.longMin),
    };
    this.settings = next;
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // 隐私模式下设置仅本次生效。
    }
    if (this.state.phase === "idle" && this.state.mode === "pomodoro") {
      this.state.plannedSec = next.focusMin * 60;
      this.persist();
    }
    if (!next.wakeLock) this.releaseWakeLock();
    else if (this.state.running) void this.acquireWakeLock();
    this.notify();
  };

  /* ---------------------------------- 内部 ---------------------------------- */

  private ensureSettings() {
    if (this.settingsLoaded) return;
    this.settings = readStoredSettings();
    this.supported = detectSupported();
    this.settingsLoaded = true;
    if (this.state.phase === "idle" && this.state.mode === "pomodoro") {
      this.state.plannedSec = this.settings.focusMin * 60;
    }
    this.notify();
  }

  private bindEvents() {
    if (!this.storageBound && typeof window !== "undefined") {
      window.addEventListener("storage", this.onStorage);
      this.storageBound = true;
    }
    if (!this.visibilityBound && typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.onVisibility);
      this.visibilityBound = true;
    }
  }

  private onStorage = (event: StorageEvent) => {
    if (typeof window === "undefined") return;
    if (event.key === SETTINGS_KEY) {
      this.clearBusyTimer();
      this.settings = readStoredSettings();
      this.settingsLoaded = true;
      this.notify();
      return;
    }
    if (this.promptKey && event.key === this.promptKey) {
      this.clearBusyTimer();
      if (event.newValue === null) {
        if (this.state.phase === "prompt" && !this.state.running) {
          this.state = initialState(this.settings.focusMin);
          this.lastSavedAt = Date.now();
          this.notify();
        }
        return;
      }
      if (this.state.running || this.completing || this.state.phase === "settling") return;
      const hint = parsePrompt(event.newValue);
      if (hint) this.applyPromptHint(hint);
      return;
    }
    if (!this.storageKey || event.key !== this.storageKey) return;
    this.clearBusyTimer();
    if (this.completing) return;
    if (event.newValue === null) {
      // 另一个标签页保存成功或清零后移除了活动计时。
      const hint = this.readPromptHint();
      if (hint) {
        this.applyPromptHint(hint);
        return;
      }
      this.state.phase = "idle";
      this.state.running = false;
      this.state.paused = false;
      this.state.startedAt = null;
      this.state.endAt = null;
      this.state.remainingSec = null;
      this.state.accumulatedSec = 0;
      this.state.pending = null;
      this.state.saved = false;
      this.state.sampleEnded = false;
      this.state.plannedSec = this.settings.focusMin * 60;
      this.state.announce = "计时已在其他标签页结束";
      this.state.notice = "";
      this.lastSavedAt = Date.now();
      this.now = Date.now();
      this.notify();
      return;
    }
    const stored = parseStored(event.newValue);
    if (!stored) return;
    this.applyStored(stored);
  };

  private onVisibility = () => {
    if (typeof document === "undefined" || document.visibilityState !== "visible") return;
    this.now = Date.now();
    if (this.state.running) this.tick();
    if (this.settings.wakeLock && this.state.running) void this.acquireWakeLock();
  };

  private loadStored(key: string) {
    if (typeof window === "undefined") return;
    let stored: StoredTimer | null = null;
    try {
      stored = parseStored(window.localStorage.getItem(key));
    } catch {
      stored = null;
    }
    if (!stored) {
      const hint = this.readPromptHint();
      if (hint) {
        this.applyPromptHint(hint);
        return;
      }
      this.state = initialState(this.settings.focusMin);
      this.fiveMinAnnounced = false;
      return;
    }
    // 有活动计时就不应再显示上一次已完成提示。
    this.clearPrompt();
    this.applyStored(stored);
  }

  private readPromptHint(): StoredPrompt | null {
    if (typeof window === "undefined" || !this.promptKey) return null;
    try {
      const raw = window.localStorage.getItem(this.promptKey);
      const hint = parsePrompt(raw);
      if (!hint && raw) window.localStorage.removeItem(this.promptKey);
      return hint;
    } catch {
      return null;
    }
  }

  private applyPromptHint(hint: StoredPrompt) {
    this.now = Date.now();
    this.state = {
      ...initialState(this.settings.focusMin),
      mode: "pomodoro",
      phase: "prompt",
      plannedSec: this.settings.focusMin * 60,
      rounds: hint.rounds,
      breakKind: hint.breakKind,
      saved: true,
      announce: "上一轮专注已完成，请开始休息",
    };
    this.lastSavedAt = Date.now();
    this.notify();
  }

  private writePromptHint() {
    if (typeof window === "undefined" || !this.promptKey) return;
    try {
      const hint: StoredPrompt = {
        v: 1,
        rounds: this.state.rounds,
        breakKind: this.state.breakKind,
        savedAt: Date.now(),
      };
      window.localStorage.setItem(this.promptKey, JSON.stringify(hint));
    } catch {
      // 存储不可用时当前页面仍显示完成提示。
    }
  }

  private clearPrompt() {
    if (typeof window === "undefined" || !this.promptKey) return;
    try {
      window.localStorage.removeItem(this.promptKey);
    } catch {
      // 忽略不可用存储。
    }
  }

  private applyStored(stored: StoredTimer) {
    this.now = Date.now();
    this.clearBusyTimer();
    const wasSettling = stored.phase === "settling";
    this.state = {
      owner: stored.owner || this.identityToken || "",
      mode: stored.mode,
      phase: wasSettling ? "saveFailed" : stored.phase,
      running: stored.running && !wasSettling,
      paused: stored.paused,
      startedAt: stored.startedAt,
      endAt: stored.endAt,
      accumulatedSec: stored.mode === "up" ? stored.pausedAccumSec : 0,
      remainingSec: stored.remainingSec,
      plannedSec: Math.max(1, stored.durationSec),
      rounds: stored.rounds,
      breakKind: stored.breakKind,
      assignmentId: stored.assignmentId,
      note: stored.note,
      saved: stored.saved,
      sampleEnded: stored.sampleEnded,
      pending: stored.pending,
      error: stored.error || (wasSettling ? "上次保存未确认，请重试保存。" : ""),
      notice: "",
      announce: "",
    };
    this.fiveMinAnnounced = false;
    if (this.state.phase === "focus" && this.state.running) {
      if (this.state.endAt !== null && this.now >= this.state.endAt) {
        void this.finishFocus(true);
        return;
      }
      const remaining = this.state.endAt !== null ? Math.max(0, Math.ceil((this.state.endAt - this.now) / 1000)) : 0;
      this.state.announce = `计时已恢复，剩余 ${fmtClock(remaining)}`;
    } else if (this.state.phase === "focus" && this.state.paused) {
      this.state.announce = `计时已恢复，已暂停，剩余 ${fmtClock(this.state.remainingSec ?? 0)}`;
    } else if (this.state.phase === "break" && this.state.running) {
      if (this.state.endAt !== null && this.now >= this.state.endAt) {
        this.finishBreak();
        return;
      }
      this.state.announce = "休息计时已恢复";
    } else if (this.state.phase === "up" && this.state.running) {
      this.state.announce = `正计时已恢复，${fmtClock(this.countUpSec())}`;
    } else if (this.state.phase === "saveFailed") {
      this.state.announce = "计时待保存，请重试保存";
    }
    this.notify();
  }

  private finishBreak() {
    if (this.state.phase !== "break") return;
    this.now = Date.now();
    this.state.phase = "breakDone";
    this.state.running = false;
    this.state.paused = false;
    this.state.endAt = null;
    this.state.startedAt = null;
    this.state.remainingSec = null;
    this.state.announce = "休息结束，准备下一轮";
    this.state.notice = "";
    this.releaseWakeLock();
    this.cue("breakEnd");
    this.notifySystem("休息结束", "准备开始下一轮专注。");
    this.persist();
    this.notify();
  }

  private tick = () => {
    if (this.completing) return;
    this.now = Date.now();
    if (this.state.phase === "focus" && this.state.running && this.state.endAt !== null) {
      if (this.now >= this.state.endAt) {
        void this.finishFocus(true);
        return;
      }
      this.maybeFiveMinutes();
    } else if (this.state.phase === "break" && this.state.running && this.state.endAt !== null) {
      if (this.now >= this.state.endAt) {
        this.finishBreak();
        return;
      }
    }
    this.notify();
  };

  private maybeFiveMinutes() {
    if (this.fiveMinAnnounced || this.state.endAt === null) return;
    if (this.state.plannedSec <= 300) return;
    const remaining = Math.max(0, Math.ceil((this.state.endAt - this.now) / 1000));
    if (remaining > 0 && remaining <= 300) {
      this.fiveMinAnnounced = true;
      this.state.announce = "专注还剩 5 分钟";
    }
  }

  private syncTicker() {
    if (typeof window === "undefined") return;
    const need =
      this.state.running &&
      (this.state.phase === "up" || this.state.phase === "focus" || this.state.phase === "break");
    if (need && this.tickId === null) {
      this.tickId = window.setInterval(this.tick, 250);
    } else if (!need && this.tickId !== null) {
      window.clearInterval(this.tickId);
      this.tickId = null;
    }
  }

  private notify() {
    this.cachedView = null;
    this.syncTicker();
    for (const listener of this.listeners) listener();
  }

  private buildView(): TimerView {
    const now = this.now || Date.now();
    let displaySec = 0;
    let countUp = 0;
    if (this.state.mode === "up") {
      countUp = this.countUpSec();
      displaySec = countUp;
    } else if (this.state.phase === "focus") {
      displaySec = this.state.paused
        ? (this.state.remainingSec ?? 0)
        : this.state.running && this.state.endAt !== null
          ? Math.max(0, Math.ceil((this.state.endAt - now) / 1000))
          : this.state.plannedSec;
    } else if (this.state.phase === "break") {
      displaySec = this.state.running && this.state.endAt !== null
        ? Math.max(0, Math.ceil((this.state.endAt - now) / 1000))
        : (this.state.remainingSec ?? 0);
    } else if (this.state.phase === "settling" || this.state.phase === "saveFailed") {
      displaySec = this.state.pending?.durationSec ?? 0;
    } else if (this.state.phase === "idle") {
      displaySec = this.settings.focusMin * 60;
    }
    return {
      ...this.state,
      ready: this.ready,
      readOnly: this.readOnly,
      identity: this.identityToken,
      now,
      displaySec,
      countUpSec: countUp,
      focusedSec: this.focusedSec(),
      settings: this.settings,
      settingsLoaded: this.settingsLoaded,
      supported: this.supported,
      lastSavedAt: this.lastSavedAt,
    };
  }

  private countUpSec(): number {
    if (this.state.mode !== "up") return 0;
    const base = this.state.accumulatedSec;
    if (this.state.phase === "up" && this.state.running && this.state.startedAt !== null) {
      return base + Math.max(0, Math.floor((this.now - this.state.startedAt) / 1000));
    }
    return base;
  }

  private focusedSec(): number {
    if (this.state.mode === "up") return this.countUpSec();
    if (this.state.phase === "focus") {
      if (this.state.paused) return Math.max(0, this.state.plannedSec - (this.state.remainingSec ?? 0));
      if (this.state.running && this.state.endAt !== null) {
        return Math.max(0, this.state.plannedSec - Math.max(0, Math.ceil((this.state.endAt - this.now) / 1000)));
      }
      if (this.state.pending && this.state.pending.mode === "pomodoro") return this.state.pending.durationSec;
    }
    return 0;
  }

  private persist() {
    if (typeof window === "undefined" || !this.storageKey) return;
    if (this.state.phase === "idle" && this.state.mode === "up") {
      this.removeStored();
      return;
    }
    // 正计时运行段只持久化基数（pausedAccumSec）与 startedAt，绝不把 now-startedAt 写进基数。
    const pausedAccumSec = this.state.mode === "up" ? this.state.accumulatedSec : 0;
    const payload: StoredTimer = {
      v: 1,
      owner: this.state.owner || this.identityToken || "",
      mode: this.state.mode,
      phase: this.state.phase,
      running: this.state.running,
      paused: this.state.paused,
      startedAt: this.state.startedAt,
      endAt: this.state.endAt,
      durationSec: this.state.mode === "pomodoro" ? this.state.plannedSec : pausedAccumSec,
      focusedSec: this.state.mode === "up" ? pausedAccumSec : this.focusedSec(),
      pausedAccumSec,
      remainingSec: this.state.remainingSec,
      assignmentId: this.state.assignmentId,
      note: this.state.note,
      rounds: this.state.rounds,
      breakKind: this.state.breakKind,
      saved: this.state.saved,
      sampleEnded: this.state.sampleEnded,
      pending: this.state.pending,
      error: this.state.error,
      updatedAt: Date.now(),
    };
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(payload));
    } catch {
      // 存储不可用时计时仍在内存中继续。
    }
  }

  private removeStored() {
    if (typeof window === "undefined" || !this.storageKey) return;
    this.clearStorage(this.storageKey);
  }

  private clearStorage(key: string) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(key);
      window.localStorage.removeItem(`${key}:claim`);
    } catch {
      // 忽略隐私模式下的写入失败。
    }
  }

private async savePending(pending: PendingRecord, manual = false) {
    if (!this.ready || this.readOnly || this.identityToken === null || this.identityToken === "anon") {
      this.finishWithoutSave(pending);
      return;
    }
    const key = this.storageKey as string;
    const owner = this.state.owner || this.identityToken || "";
    const claimKey = `${key}:claim`;
    const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    const hasLocks = !!locks && typeof locks.request === "function";

    // 旧浏览器无 Web Locks 时自动保存降级为手动保存，避免多标签同时到期双写。
    if (!hasLocks && !manual) {
      this.completing = false;
      this.state.phase = "saveFailed";
      this.state.pending = pending;
      this.state.saved = false;
      this.state.error = "计时已结束，点击保存这条记录";
      this.state.announce = "计时已结束，点击保存这条记录";
      this.persist();
      this.notify();
      return;
    }

    const runSave = async (): Promise<"saved" | "failed" | "busy" | "abandoned" | "unconfirmed"> => {
      const existing = this.readClaim(claimKey);
      if (existing && existing.token !== token && existing.expiresAt > Date.now()) {
        // 有效 claim 属于另一标签页：禁止抢占。
        return "busy";
      }
      this.writeClaim(claimKey, token);
      try {
        // 保存前核对当前会话身份与计时开始时的 owner，避免 A 的计时写进 B。
        const auth = await this.verifyOwner(owner);
        if (auth === "mismatch") {
          this.abandonForIdentityChange();
          return "abandoned";
        }
        if (auth === "unknown") return "unconfirmed";
        try {
          const res = await apiFetch("/focus", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              assignmentId: this.state.assignmentId === "" ? null : this.state.assignmentId,
              startedAt: pending.startedAt,
              durationSec: Math.min(86400, Math.max(1, Math.round(pending.durationSec))),
              note: this.state.note.trim(),
              ownerUserId: owner || undefined,
              idempotencyKey: pending.clientId,
            }),
          });
          return res.ok ? "saved" : "failed";
        } catch {
          return "failed";
        }
      } finally {
        this.releaseClaim(claimKey, token);
      }
    };

    this.saving = true;
    let outcome: "saved" | "failed" | "busy" | "abandoned" | "unconfirmed";
    try {
      if (hasLocks) {
        const lockResult = await locks!.request("novara-focus-save", { ifAvailable: true }, async (lock) => {
          if (!lock) return "busy" as const;
          return runSave();
        });
        outcome = lockResult ?? "busy";
      } else {
        outcome = await runSave();
      }
    } catch {
      outcome = "failed";
    }
    this.saving = false;
    this.clearBusyTimer();
    if (this.storageKey !== key) {
      this.completing = false;
      return;
    }
    if (outcome === "busy") {
      this.completing = false;
      if (!hasLocks) {
        // 手动保存遇到另一标签页的有效 claim：保留记录，用户稍后可再点。
        this.state.phase = "saveFailed";
        this.state.pending = pending;
        this.state.saved = false;
        this.state.error = "另一标签页正在保存，请稍后重试";
        this.state.announce = "另一标签页正在保存，请稍后重试";
        this.persist();
        this.notify();
        return;
      }
      // 对方正在保存：本页不 POST，等待 storage 同步；超时后提供手动重试。
      this.state.phase = "settling";
      this.state.pending = pending;
      this.state.announce = "另一标签页正在保存…";
      this.scheduleBusyTimeout(pending);
      this.notify();
      return;
    }
    if (outcome === "abandoned") {
      this.completing = false;
      return;
    }
    if (outcome === "failed" || outcome === "unconfirmed") {
      this.completing = false;
      const message =
        outcome === "unconfirmed" ? "暂时无法确认登录状态，稍后重试" : "保存失败，计时已保留，请重试";
      this.state.phase = "saveFailed";
      this.state.pending = pending;
      this.state.saved = false;
      this.state.error = message;
      this.state.announce = message;
      this.persist();
      this.notify();
      return;
    }
    this.state.saved = true;
    this.state.error = "";
    this.state.note = "";
    this.lastSavedAt = Date.now();
    this.completing = false;
    this.afterSaved(pending);
    // 完成提示单独存放：活动计时键仍按要求清理，刷新/切页回来还能看到「本轮已完成」。
    if (pending.mode === "pomodoro" && pending.natural) this.writePromptHint();
    else this.clearPrompt();
    this.removeStored();
    this.notify();
  }

  private readClaim(claimKey: string): { token: string; expiresAt: number } | null {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(claimKey);
      if (!raw) return null;
      const data = JSON.parse(raw) as { token?: unknown; expiresAt?: unknown };
      if (typeof data.token !== "string" || typeof data.expiresAt !== "number") return null;
      return { token: data.token, expiresAt: data.expiresAt };
    } catch {
      return null;
    }
  }

  private writeClaim(claimKey: string, token: string) {
    if (typeof window === "undefined") return;
    try {
      // 30s TTL：崩溃的标签页不会永久占锁，有效 claim 在 TTL 内不可被重试抢占。
      window.localStorage.setItem(claimKey, JSON.stringify({ token, expiresAt: Date.now() + 30000 }));
    } catch {
      // 存储不可用时只能依赖 Web Locks 或单标签页场景。
    }
  }

  private releaseClaim(claimKey: string, token: string) {
    if (typeof window === "undefined") return;
    try {
      if (this.readClaim(claimKey)?.token === token) window.localStorage.removeItem(claimKey);
    } catch {
      // 忽略清理失败。
    }
  }

  private async verifyOwner(owner: string): Promise<"ok" | "mismatch" | "unknown"> {
    if (!owner) return "unknown";
    let res: Response;
    try {
      res = await apiFetch("/auth/me");
    } catch {
      return "unknown";
    }
    // 只有 200 且能解析出不同的 user id 才判定账号已切换；401/403/5xx/无 id 均保留记录。
    if (!res.ok) return "unknown";
    try {
      const data = (await res.json()) as { id?: unknown } | null;
      if (!data || typeof data.id !== "string" || data.id === "") return "unknown";
      return data.id === owner ? "ok" : "mismatch";
    } catch {
      return "unknown";
    }
  }

  private abandonForIdentityChange() {
    this.clearBusyTimer();
    this.saving = false;
    this.completing = false;
    this.releaseWakeLock();
    this.clearPrompt();
    this.removeStored();
    this.state.phase = "idle";
    this.state.running = false;
    this.state.paused = false;
    this.state.startedAt = null;
    this.state.endAt = null;
    this.state.remainingSec = null;
    this.state.accumulatedSec = 0;
    this.state.pending = null;
    this.state.saved = false;
    this.state.sampleEnded = false;
    this.state.plannedSec = this.settings.focusMin * 60;
    this.state.error = "";
    this.state.notice = "账号已切换，本次计时未保存";
    this.state.announce = "账号已切换，本次计时未保存";
    this.now = Date.now();
    this.notify();
  }

  private scheduleBusyTimeout(pending: PendingRecord) {
    this.clearBusyTimer();
    if (typeof window === "undefined") return;
    this.busyTimer = window.setTimeout(() => {
      this.busyTimer = null;
      if (this.state.phase !== "settling" || this.state.pending !== pending || this.saving) return;
      this.completing = false;
      this.state.phase = "saveFailed";
      this.state.error = "另一标签页保存未完成，请重试";
      this.state.announce = "保存未完成，请重试";
      this.notify();
    }, 10000);
  }

  private clearBusyTimer() {
    if (this.busyTimer === null || typeof window === "undefined") return;
    window.clearTimeout(this.busyTimer);
    this.busyTimer = null;
  }

  private finishWithoutSave(pending: PendingRecord) {
    this.completing = false;
    this.clearPrompt();
    this.state.pending = null;
    this.state.saved = false;
    this.state.sampleEnded = true;
    this.state.error = "";
    if (pending.mode === "up") {
      this.state.phase = "idle";
      this.state.running = false;
      this.state.paused = false;
      this.state.startedAt = null;
      this.state.accumulatedSec = 0;
      this.state.notice = "";
      this.state.announce = "示例模式，计时结束，本条记录不会保存";
      this.cue("complete");
      this.persist();
      this.notify();
      return;
    }
    if (pending.natural) {
      const next = Math.min(4, this.state.rounds + 1);
      this.state.rounds = next;
      this.state.breakKind = next >= 4 ? "long" : "short";
      this.state.phase = "prompt";
      this.state.running = false;
      this.state.paused = false;
      this.state.startedAt = null;
      this.state.endAt = null;
      this.state.notice = "";
      this.state.announce = "专注完成，示例模式不保存，请开始休息";
      this.cue("complete");
      this.persist();
      this.notify();
      return;
    }
    this.state.phase = "idle";
    this.state.running = false;
    this.state.paused = false;
    this.state.startedAt = null;
    this.state.endAt = null;
    this.state.remainingSec = null;
    this.state.plannedSec = this.settings.focusMin * 60;
    this.state.announce = "示例模式，计时结束，本条记录不会保存";
    this.cue("complete");
    this.persist();
    this.notify();
  }

  private afterSaved(pending: PendingRecord) {
    if (pending.mode === "up") {
      this.state.phase = "idle";
      this.state.pending = null;
      this.state.running = false;
      this.state.paused = false;
      this.state.startedAt = null;
      this.state.accumulatedSec = 0;
      this.state.notice = `已记录 ${fmtDurationText(pending.durationSec)} 专注。`;
      this.state.announce = "已结束并记录专注";
      this.cue("complete");
      return;
    }
    if (pending.natural) {
      const next = Math.min(4, this.state.rounds + 1);
      this.state.rounds = next;
      this.state.breakKind = next >= 4 ? "long" : "short";
      this.state.phase = "prompt";
      this.state.pending = null;
      this.state.notice = "";
      this.state.announce = "专注完成，本轮已记录，请开始休息";
      this.cue("complete");
      this.notifySystem("专注完成", next >= 4 ? "完成 4 个专注段，进入长休。" : "专注完成，休息一下。");
      return;
    }
    this.state.phase = "idle";
    this.state.pending = null;
    this.state.plannedSec = this.settings.focusMin * 60;
    this.state.notice = `已记录 ${fmtDurationText(pending.durationSec)} 专注。`;
    this.state.announce = "已结束并记录专注";
    this.cue("complete");
  }

  /* ---------------------------------- 音效 ---------------------------------- */

  private audioContextClass(): typeof AudioContext | null {
    if (typeof window === "undefined") return null;
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    return w.AudioContext ?? w.webkitAudioContext ?? null;
  }

  private unlockAudio() {
    if (!this.settings.sound) return;
    const Ctor = this.audioContextClass();
    if (!Ctor) return;
    try {
      if (!this.audio || this.audio.state === "closed") this.audio = new Ctor();
      if (this.audio.state === "suspended") void this.audio.resume().catch(() => {});
    } catch {
      this.audio = null;
    }
  }

  private toneAt(
    ctx: AudioContext,
    freq: number,
    start: number,
    duration: number,
    peak: number,
    endFreq?: number
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  private cue(kind: CueKind) {
    if (!this.settings.sound || !this.supported.audio) return;
    const ctx = this.audio;
    if (!ctx || ctx.state === "closed") return;
    try {
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const t0 = ctx.currentTime + 0.02;
      switch (kind) {
        case "start":
          this.toneAt(ctx, 523.25, t0, 0.13, 0.14);
          this.toneAt(ctx, 783.99, t0 + 0.12, 0.15, 0.14);
          break;
        case "pause":
          this.toneAt(ctx, 440, t0, 0.18, 0.1, 330);
          break;
        case "complete":
          this.toneAt(ctx, 659.25, t0, 0.16, 0.15);
          this.toneAt(ctx, 880, t0 + 0.16, 0.16, 0.15);
          this.toneAt(ctx, 1174.66, t0 + 0.32, 0.22, 0.13);
          break;
        case "breakStart":
          this.toneAt(ctx, 587.33, t0, 0.2, 0.12);
          break;
        case "breakEnd":
          this.toneAt(ctx, 523.25, t0, 0.12, 0.13);
          this.toneAt(ctx, 659.25, t0 + 0.13, 0.16, 0.13);
          break;
        case "click":
          this.toneAt(ctx, 1000, t0, 0.035, 0.05);
          break;
      }
    } catch {
      // 无声环境仍保留页内提示与 aria-live。
    }
  }

  /* -------------------------------- 通知与常亮 -------------------------------- */

  private requestNotifications() {
    if (!this.settings.notification || !this.supported.notification) return;
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        void Notification.requestPermission().catch(() => {});
      }
    } catch {
      // 拒绝后仍保留页内提示。
    }
  }

  private notifySystem(title: string, body: string) {
    if (!this.settings.notification || !this.supported.notification) return;
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification(title, { body });
      }
    } catch {
      // 系统通知失败不影响计时。
    }
  }

  private wakeLockApi(): WakeLockApi | null {
    if (typeof navigator === "undefined") return null;
    return (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock ?? null;
  }

  private async acquireWakeLock() {
    if (!this.settings.wakeLock || !this.supported.wakeLock) return;
    if (typeof document === "undefined" || document.visibilityState !== "visible") return;
    const api = this.wakeLockApi();
    if (!api) return;
    const previous = this.wakeLock;
    this.wakeLock = null;
    if (previous) {
      try {
        await previous.release();
      } catch {
        // 浏览器可能已经在页面隐藏时释放。
      }
    }
    try {
      this.wakeLock = await api.request("screen");
    } catch {
      // 不可用时静默失败。
    }
  }

  private releaseWakeLock() {
    const current = this.wakeLock;
    this.wakeLock = null;
    if (!current) return;
    try {
      void current.release().catch(() => {});
    } catch {
      // 忽略已释放的哨兵。
    }
  }
}

export const focusTimer = new FocusTimerStore();

export function useFocusTimer(): TimerView {
  return useSyncExternalStore(focusTimer.subscribe, focusTimer.getView, focusTimer.getView);
}

export const timerControls = {
  setMode: (mode: TimerMode) => focusTimer.setMode(mode),
  startUp: () => focusTimer.startUp(),
  pause: () => focusTimer.pause(),
  resume: () => focusTimer.resume(),
  clearUp: () => focusTimer.clearUp(),
  finishUp: () => focusTimer.finishUp(),
  startFocus: () => focusTimer.startFocus(),
  finishFocus: (natural: boolean) => focusTimer.finishFocus(natural),
  startBreak: () => focusTimer.startBreak(),
  skipBreak: () => focusTimer.skipBreak(),
  retrySave: () => focusTimer.retrySave(),
  setAssignment: (id: string) => focusTimer.setAssignment(id),
  setNote: (note: string) => focusTimer.setNote(note),
  updateSettings: (patch: Partial<TimerSettings>) => focusTimer.updateSettings(patch),
};
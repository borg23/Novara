"use client";

import { useEffect, useState } from "react";
import {
  POMO_PRESETS,
  fmtClock,
  fmtDurationText,
  timerControls,
  useFocusTimer,
  type TimerSettings,
} from "@/components/focus-timer-store";
import SelectMenu from "@/components/select-menu";

type AssignmentOption = { id: string; title: string; status: string };

interface Props {
  assignments: AssignmentOption[];
  todayTotalSec: number;
  variant: "default" | "focus";
  readOnly: boolean;
  loginHref: string;
}

function SampleNote({ ended, loginHref }: { ended: boolean; loginHref: string }) {
  if (!ended) return <p className="p1-sample-note">示例模式：计时不会保存。</p>;
  return (
    <p className="p1-sample-note">
      示例模式：登录后才能保存这条记录。<a href={loginHref}>用 Qoder 登录</a>
    </p>
  );
}

function NumberField({
  value,
  min,
  max,
  label,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  label: string;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  function push(raw: string) {
    setDraft(raw);
    if (raw.trim() === "") return;
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    onCommit(Math.min(max, Math.max(min, Math.round(n))));
  }

  function commit(raw: string) {
    const n = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(n)) {
      setDraft(String(value));
      return;
    }
    const next = Math.min(max, Math.max(min, Math.round(n)));
    setDraft(String(next));
    onCommit(next);
  }

  return (
    <input
      className="input p1-pomo-num"
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={draft}
      aria-label={label}
      onChange={(e) => push(e.target.value)}
      onBlur={(e) => commit(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit(e.currentTarget.value);
        }
      }}
    />
  );
}

export default function PomodoroTimer({ assignments, todayTotalSec, variant, readOnly, loginHref }: Props) {
  const t = useFocusTimer();
  const focusView = variant === "focus";
  const settings = t.settings;

  function updateSettings(patch: Partial<TimerSettings>) {
    timerControls.updateSettings(patch);
  }

  const phaseCap =
    t.phase === "focus"
      ? t.paused
        ? "已暂停"
        : "正在专注"
      : t.phase === "break"
        ? "休息中"
        : t.phase === "prompt"
          ? "专注完成"
          : t.phase === "breakDone"
            ? "休息结束"
            : t.phase === "settling"
              ? "保存中"
              : t.phase === "saveFailed"
                ? "待保存"
                : "番茄钟";

  const roundText =
    t.phase === "focus"
      ? `第 ${Math.min(4, t.rounds + 1)}/4 轮`
      : t.phase === "break"
        ? t.breakKind === "long"
          ? "长休 · 4/4 轮完成"
          : `短休 · 已完成 ${t.rounds}/4 轮`
        : t.phase === "prompt" || t.phase === "breakDone"
          ? t.rounds >= 4
            ? "4/4 轮完成"
            : `已完成 ${t.rounds}/4 轮`
          : null;

  const breakMinutes = t.breakKind === "long" ? settings.longMin : settings.shortMin;
  const clock = fmtClock(t.displaySec);
  const disabled = !t.ready || !t.settingsLoaded;
  const assignmentOptions = [
    { value: "", label: "不绑定作业" },
    ...assignments.filter((a) => a.status === "todo").map((a) => ({ value: a.id, label: a.title })),
  ];

  const settingsBody = (
    <>
      <div className="p1-pomo-row">
        <span>专注</span>
        <div className="p1-pomo-presets">
          {POMO_PRESETS.map((min) => (
            <button
              key={min}
              type="button"
              className="p1-pomo-preset"
              aria-pressed={settings.focusMin === min}
              onClick={() => updateSettings({ focusMin: min })}
            >
              {min} 分
            </button>
          ))}
        </div>
        <label className="p1-pomo-inline">
          自定义
          <NumberField
            value={settings.focusMin}
            min={5}
            max={180}
            label="自定义专注分钟"
            onCommit={(focusMin) => updateSettings({ focusMin })}
          />
          分钟
        </label>
      </div>
      <div className="p1-pomo-row">
        <label className="p1-pomo-inline">
          短休
          <NumberField
            value={settings.shortMin}
            min={1}
            max={60}
            label="短休分钟"
            onCommit={(shortMin) => updateSettings({ shortMin })}
          />
          分钟
        </label>
        <label className="p1-pomo-inline">
          长休
          <NumberField
            value={settings.longMin}
            min={1}
            max={60}
            label="长休分钟"
            onCommit={(longMin) => updateSettings({ longMin })}
          />
          分钟
        </label>
      </div>
      <p className="p1-pomo-summary">每完成 4 个专注段进入长休；已完成 {t.rounds}/4 轮。</p>
      <div className="p1-pomo-toggles">
        <button
          type="button"
          className="p1-pomo-switch"
          role="switch"
          aria-checked={settings.sound}
          disabled={!t.supported.audio}
          title={t.supported.audio ? "状态变化提示音，默认开启" : "当前浏览器不支持音效"}
          onClick={() => updateSettings({ sound: !settings.sound })}
        >
          声音：{settings.sound ? "开" : "关"}
        </button>
        <label className="p1-pomo-toggle" title={t.supported.notification ? undefined : "当前浏览器不支持系统通知"}>
          <input
            type="checkbox"
            checked={settings.notification}
            disabled={!t.supported.notification}
            onChange={(e) => updateSettings({ notification: e.target.checked })}
          />
          系统通知
        </label>
        <label className="p1-pomo-toggle" title={t.supported.wakeLock ? undefined : "当前浏览器不支持屏幕常亮"}>
          <input
            type="checkbox"
            checked={settings.wakeLock}
            disabled={!t.supported.wakeLock}
            onChange={(e) => updateSettings({ wakeLock: e.target.checked })}
          />
          屏幕常亮
        </label>
      </div>
      <p className="p1-pomo-summary">
        开始、继续、暂停、专注完成、休息开始/结束与跳过都有简短提示音；关闭声音后全部静音。音效在首次点击开始时解锁。
      </p>
    </>
  );

  return (
    <div className={focusView ? "p1-focus-timer-body" : "space-y-2"}>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {t.announce}
      </p>

      {readOnly && t.phase !== "prompt" && <SampleNote ended={t.sampleEnded} loginHref={loginHref} />}

      <div className={focusView ? undefined : "text-center"}>
        {focusView && <p className="p1-focus-cap">{phaseCap}</p>}
        <p
          className={focusView ? "p1-focus-clock" : "font-mono text-4xl font-bold tabular-nums"}
          role="timer"
          aria-label={`${phaseCap} ${clock}`}
        >
          {clock}
        </p>
        {focusView && t.phase !== "idle" && roundText && <p className="p1-focus-rounds">{roundText}</p>}
        {!focusView && (
          <p className="mt-1 text-xs text-muted">
            {phaseCap} · 今日已专注 {fmtDurationText(todayTotalSec)}
          </p>
        )}
        {!focusView && t.phase !== "idle" && roundText && <p className="mt-1 text-xs text-faint">{roundText}</p>}
      </div>

      {t.notice && t.phase === "idle" && <p className="text-xs text-muted">{t.notice}</p>}

      <div className={focusView ? "p1-focus-bind" : undefined}>
        {focusView && <span>绑定：</span>}
        <SelectMenu
          className={focusView ? "p1-focus-bind-menu" : "w-full"}
          triggerClassName={focusView ? undefined : "w-full"}
          label="绑定作业"
          value={t.assignmentId}
          options={assignmentOptions}
          onChange={(value) => timerControls.setAssignment(value)}
          searchable
          searchPlaceholder="搜索作业"
          emptyText="没有匹配的作业"
          disabled={t.phase !== "idle"}
        />
      </div>
      <input
        className={focusView ? "input p1-focus-note" : "input"}
        aria-label="备注"
        placeholder="备注（可选）"
        value={t.note}
        onChange={(e) => timerControls.setNote(e.target.value)}
        disabled={t.phase !== "idle"}
      />

      {focusView ? (
        t.phase === "idle" ? (
          <div
            id="pomodoro-settings"
            className="p1-pomo-settings-popover"
            popover="auto"
            role="dialog"
            aria-label="番茄钟时长设置"
          >
            <div className="p1-pomo-popover-head">
              <span className="p1-focus-cap">时长与声音</span>
              <button
                type="button"
                className="btn-ghost"
                popoverTarget="pomodoro-settings"
                popoverTargetAction="hide"
              >
                完成
              </button>
            </div>
            <fieldset className="p1-pomo-settings" disabled={!t.settingsLoaded}>
              <legend className="sr-only">番茄钟设置</legend>
              {settingsBody}
            </fieldset>
          </div>
        ) : null
      ) : t.phase === "idle" ? (
        <fieldset className="p1-pomo-settings" disabled={!t.settingsLoaded}>
          <legend className="sr-only">番茄钟设置</legend>
          {settingsBody}
        </fieldset>
      ) : (
        <p className="p1-pomo-summary">
          专注 {settings.focusMin} 分 · 短休 {settings.shortMin} 分 · 长休 {settings.longMin} 分 · 已完成{" "}
          {t.rounds}/4 轮
        </p>
      )}

      {t.phase === "idle" && (
        <div className={focusView ? "p1-focus-controls" : undefined}>
          <button
            type="button"
            className={focusView ? "btn-primary" : "btn-primary w-full"}
            onClick={() => timerControls.startFocus()}
            disabled={disabled}
          >
            开始专注
          </button>
        </div>
      )}

      {t.phase === "focus" && (
        <>
          {!focusView && <p className="text-center text-xs text-muted">已专注 {fmtDurationText(t.focusedSec)}</p>}
          <div className={focusView ? "p1-focus-controls" : undefined}>
            {t.paused ? (
              <button type="button" className="btn-primary flex-1" onClick={() => timerControls.resume()}>
                继续
              </button>
            ) : (
              <button type="button" className="btn-ghost flex-1" onClick={() => timerControls.pause()}>
                暂停
              </button>
            )}
            <button
              type="button"
              className="btn-danger"
              onClick={() => timerControls.finishFocus(false)}
              disabled={t.focusedSec < 1}
            >
              结束并记录
            </button>
          </div>
        </>
      )}

      {t.phase === "settling" && (
        <p className={focusView ? "p1-pomo-summary" : "text-center text-xs text-faint"}>保存中…</p>
      )}

      {t.phase === "saveFailed" && (
        <div className="space-y-2">
          <p className="text-xs text-danger">{t.error || "保存失败，计时已保留。"}</p>
          <button type="button" className="btn-primary w-full" onClick={() => timerControls.retrySave()}>
            {t.supported.locks ? "重试保存" : "保存这条记录"}
          </button>
        </div>
      )}

      {t.phase === "break" && (
        <div className={focusView ? "p1-focus-controls" : undefined}>
          <button
            type="button"
            className={focusView ? "btn-ghost" : "btn-ghost w-full"}
            onClick={() => timerControls.skipBreak()}
          >
            跳过休息
          </button>
        </div>
      )}

      {t.phase === "prompt" && (
        <div className={focusView ? "p1-focus-prompt" : "p1-pomo-prompt"}>
          <p className="font-semibold">本轮已完成</p>
          <p className="mt-1 text-xs text-muted">
            休息 {breakMinutes} 分钟后开始下一轮；不会自动开始。
          </p>
          {readOnly && t.sampleEnded && <SampleNote ended loginHref={loginHref} />}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-primary flex-1" onClick={() => timerControls.startBreak()}>
              开始休息
            </button>
            <button type="button" className="btn-ghost" onClick={() => timerControls.skipBreak()}>
              {t.breakKind === "long" ? "跳过长休" : "跳过休息"}
            </button>
          </div>
        </div>
      )}

      {t.phase === "breakDone" && (
        <div className={focusView ? "p1-focus-prompt" : "p1-pomo-prompt"}>
          <p className="font-semibold">休息结束</p>
          <p className="mt-1 text-xs text-muted">准备开始下一轮专注；不会自动开始。</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-primary flex-1" onClick={() => timerControls.startFocus()}>
              开始专注
            </button>
            <button type="button" className="btn-ghost" onClick={() => timerControls.skipBreak()}>
              稍后
            </button>
          </div>
        </div>
      )}

      {t.phase === "idle" && t.error && <p className="text-xs text-danger">{t.error}</p>}
    </div>
  );
}
"use client";

import { apiFetch } from "@/lib/api";
import { AppLink, IfWritable, useIdentity } from "@/components/identity";
import { useEffect, useRef, useState } from "react";
import { CITIES } from "@/lib/weather";
import PomodoroTimer from "@/components/pomodoro-timer";
import SelectMenu from "@/components/select-menu";
import { fmtClock, timerControls, useFocusTimer } from "@/components/focus-timer-store";

export interface Slot {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  location: string;
}

export interface CourseRow {
  id: string;
  name: string;
  teacher: string;
  credits: number;
  grade: string | null;
  status: string;
  semester: string;
  color: string;
  slots: Slot[];
}

export interface AssignmentRow {
  id: string;
  title: string;
  description: string;
  dueDate: string | null;
  status: string;
  priority: number;
  courseId: string | null;
  courseName: string | null;
  courseColor: string | null;
}

export interface TaskRow {
  id: string;
  title: string;
  dueDate: string | null;
  status: string;
}

export interface FocusData {
  records: { id: string; assignmentId: string | null; assignmentTitle: string | null; startedAt: string; durationSec: number; note: string }[];
  todayTotalSec: number;
  perAssignment: { assignmentId: string | null; title: string | null; totalSec: number }[];
}

export interface GpaSummaryData {
  gpa: number | null;
  earnedCredits: number;
  plannedCredits: number;
  targetCredits: number;
  completion: number | null;
}

export interface WidgetData {
  tasks: TaskRow[];
  assignments: AssignmentRow[];
  courses: CourseRow[];
  focus: FocusData;
  gpa: GpaSummaryData | null;
}

export type RefreshFn = () => Promise<void>;

// 同一组件服务 Next 本地形态与 /console/ 部署形态：按当前路径决定前缀与尾斜杠。
function sectionHref(path: string): string {
  const inConsole =
    typeof window !== "undefined" && window.location.pathname.startsWith("/console");
  return `${inConsole ? "/console" : ""}${path}/`;
}

export function todayStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fmtDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h} 小时 ${m} 分`;
  if (m > 0) return `${m} 分 ${s} 秒`;
  return `${s} 秒`;
}

/* ---------- 今日任务 ---------- */
function TodayTasks({ data, refresh }: { data: WidgetData; refresh: RefreshFn }) {
  const { readOnly } = useIdentity();
  const [title, setTitle] = useState("");
  const today = todayStr();
  const list = data.tasks.filter((t) => t.status === "todo" && (t.dueDate === null || t.dueDate <= today));
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await apiFetch("/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.trim(), dueDate: today }),
    });
    setTitle("");
    refresh();
  }
  async function toggle(t: TaskRow) {
    await apiFetch(`/tasks/${t.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: t.status === "done" ? "todo" : "done" }),
    });
    refresh();
  }
  async function del(id: string) {
    await apiFetch(`/tasks/${id}`, { method: "DELETE" });
    refresh();
  }
  return (
    <div className="space-y-2">
      <IfWritable>
        <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
          <input
            className="input min-w-0"
            placeholder="添加今日任务…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button type="submit" className="btn-primary w-full shrink-0 sm:w-auto">
            添加
          </button>
        </form>
      </IfWritable>
      {list.length === 0 && <p className="text-sm text-faint">今天没有待办任务</p>}
      <ul className="space-y-1">
        {list.map((t) => (
          <li key={t.id} className="group flex flex-wrap items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={t.status === "done"}
              disabled={readOnly}
              onChange={() => toggle(t)}
              className="h-4 w-4 shrink-0 accent-accent"
            />
            <span className="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">{t.title}</span>
            {t.dueDate && t.dueDate < today && <span className="text-xs text-danger">已逾期</span>}
            <IfWritable>
              <button onClick={() => del(t.id)} className="hidden text-faint hover:text-danger group-hover:block">
                删除
              </button>
            </IfWritable>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- 今日作业 ---------- */
function HomeworkWidget({ data, refresh }: { data: WidgetData; refresh: RefreshFn }) {
  const { readOnly } = useIdentity();
  const today = todayStr();
  const todayList = data.assignments.filter((a) => a.status === "todo" && a.dueDate === today);
  const upcoming = data.assignments.filter((a) => a.status === "todo" && a.dueDate && a.dueDate > today).length;
  async function toggle(a: AssignmentRow) {
    await apiFetch(`/assignments/${a.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: a.status === "done" ? "todo" : "done" }),
    });
    refresh();
  }
  return (
    <div className="space-y-2">
      {todayList.length === 0 && <p className="text-sm text-faint">今天没有到期的作业</p>}
      <ul className="space-y-1">
        {todayList.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={a.status === "done"}
              disabled={readOnly}
              onChange={() => toggle(a)}
              className="h-4 w-4 shrink-0 accent-accent"
            />
            <span className="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">{a.title}</span>
            {a.courseName && (
              <span className="badge max-w-full min-w-0 [overflow-wrap:anywhere] whitespace-normal text-center text-ink" style={{ backgroundColor: `${a.courseColor ?? "#6366f1"}22` }}>
                {a.courseName}
              </span>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-line-soft pt-2 text-xs text-muted">
        <span className="min-w-0 [overflow-wrap:anywhere]">未来 {upcoming} 项待完成作业</span>
        <AppLink href={sectionHref("/homework")} className="min-w-0 [overflow-wrap:anywhere] font-medium text-accent hover:underline">
          前往作业管理
        </AppLink>
      </div>
    </div>
  );
}

/* ---------- 日历 ---------- */
function CalendarWidget({ data }: { data: WidgetData }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState<string | null>(null);
  const dueMap = new Map<string, number>();
  for (const a of data.assignments) {
    if (a.dueDate) dueMap.set(a.dueDate, (dueMap.get(a.dueDate) ?? 0) + 1);
  }
  const firstDow = (new Date(ym.y, ym.m, 1).getDay() + 6) % 7; // 周一起始
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = todayStr();
  const selectedList = selected
    ? data.assignments.filter((a) => a.dueDate === selected)
    : [];
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <button className="btn-ghost !px-2 !py-0.5" onClick={() => setYm(ym.m === 0 ? { y: ym.y - 1, m: 11 } : { y: ym.y, m: ym.m - 1 })}>
          ‹
        </button>
        <span className="font-medium">
          {ym.y} 年 {ym.m + 1} 月
        </span>
        <button className="btn-ghost !px-2 !py-0.5" onClick={() => setYm(ym.m === 11 ? { y: ym.y + 1, m: 0 } : { y: ym.y, m: ym.m + 1 })}>
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
        {["一", "二", "三", "四", "五", "六", "日"].map((w) => (
          <div key={w} className="py-1 font-medium text-faint">
            {w}
          </div>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <div key={`e${i}`} />;
          const ds = `${ym.y}-${pad(ym.m + 1)}-${pad(d)}`;
          const count = dueMap.get(ds) ?? 0;
          return (
            <button
              key={ds}
              onClick={() => setSelected(selected === ds ? null : ds)}
              className={`relative rounded-[6px] py-1 transition-colors hover:bg-accent-soft ${
                ds === today ? "calendar-today bg-accent-solid hover:bg-accent-solid" : ds === selected ? "bg-accent-soft" : ""
              }`}
            >
              {d}
              {count > 0 && (
                <span
                  className={`absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${
                    ds === today ? "calendar-today-dot" : "bg-accent"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
      {selected && (
        <div className="border-t border-line-soft pt-1 text-xs">
          {selectedList.length === 0 ? (
            <p className="text-faint">该日无作业截止</p>
          ) : (
            <ul className="space-y-0.5">
              {selectedList.map((a) => (
                <li key={a.id} className="[overflow-wrap:anywhere]">
                  · {a.title}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- 课程表 ---------- */
function ScheduleWidget({ data }: { data: WidgetData }) {
  const jsDay = new Date().getDay();
  const dow = jsDay === 0 ? 7 : jsDay;
  const slots = data.courses
    .flatMap((c) =>
      (c.slots ?? []).filter((s) => s.dayOfWeek === dow).map((s) => ({ ...s, course: c }))
    )
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const weekNames = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">{weekNames[dow - 1]} · {slots.length} 节课</p>
      {slots.length === 0 && <p className="text-sm text-faint">今天没有课</p>}
      <ul className="space-y-1.5">
        {slots.map((s, i) => (
          <li key={i} className="flex items-center gap-2 text-sm">
            <span
              className="h-8 w-1 shrink-0 rounded-full"
              style={{ backgroundColor: s.course.color }}
            />
            <div className="min-w-0 flex-1">
              <p className="[overflow-wrap:anywhere] font-medium">{s.course.name}</p>
              <p className="[overflow-wrap:anywhere] text-xs text-muted">
                {s.startTime} - {s.endTime}
                {s.location ? ` · ${s.location}` : ""}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- 天气 ---------- */
interface WeatherPayload {
  provider: string;
  city: string;
  error?: string;
  current?: { temp: number | null; text: string; wind?: number | string };
  daily?: { date: string; max: number | string; min: number | string; text: string }[];
}

function WeatherWidget() {
  const [cityId, setCityId] = useState("beijing");
  const [weather, setWeather] = useState<WeatherPayload | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    apiFetch(`/weather?city=${cityId}`)
      .then((r) => r.json())
      .then((d) => {
        if (alive) setWeather(d);
      })
      .catch(() => {
        if (alive) setWeather({ provider: "", city: "", error: "天气服务不可用" });
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [cityId]);
  return (
    <div className="space-y-2">
      <SelectMenu
        className="w-full"
        triggerClassName="w-full"
        label="城市"
        searchable
        searchPlaceholder="搜索城市"
        emptyText="没有匹配的城市"
        value={cityId}
        options={CITIES.map((c) => ({ value: c.id, label: c.name }))}
        onChange={setCityId}
      />
      {loading && <p className="text-sm text-faint">加载中…</p>}
      {weather?.error && <p className="text-sm text-danger">{weather.error}</p>}
      {weather?.current && (
        <>
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-3xl font-bold">{weather.current.temp}°</span>
            <span className="min-w-0 [overflow-wrap:anywhere] text-sm text-muted">{weather.current.text}</span>
            {weather.current.wind !== undefined && weather.current.wind !== "" && (
              <span className="[overflow-wrap:anywhere] text-xs text-faint">风 {weather.current.wind} 级</span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1 text-center text-xs">
            {(weather.daily ?? []).slice(0, 3).map((d) => (
              <div key={d.date} className="min-w-0 [overflow-wrap:anywhere] rounded-[10px] bg-surface-soft py-1.5">
                <p className="text-muted">{d.date.slice(5).replace("-", "/")}</p>
                <p className="font-medium">{d.text}</p>
                <p className="text-muted">
                  {d.max}° / {d.min}°
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- 计时器 ---------- */
function SlidersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </svg>
  );
}

function SampleNote({ ended, loginHref }: { ended: boolean; loginHref: string }) {
  if (!ended) return <p className="p1-sample-note">示例模式：计时不会保存。</p>;
  return (
    <p className="p1-sample-note">
      示例模式：登录后才能保存这条记录。<a href={loginHref}>用 Qoder 登录</a>
    </p>
  );
}

export function TimerWidget({
  assignments,
  todayTotalSec,
  refresh,
  variant = "default",
}: {
  assignments: AssignmentRow[];
  todayTotalSec: number;
  refresh: RefreshFn;
  variant?: "default" | "focus";
}) {
  const { readOnly, loginHref } = useIdentity();
  const t = useFocusTimer();
  const focus = variant === "focus";
  const savedAt = t.lastSavedAt;
  const lastSavedRef = useRef(0);
  const options = [
    { value: "", label: "不绑定作业" },
    ...assignments.filter((a) => a.status === "todo").map((a) => ({ value: a.id, label: a.title })),
  ];

  // 写入成功后刷新面板/账本；计时本身由模块级 store 维持，不依赖本组件挂载。
  useEffect(() => {
    // 只对新的保存事件刷新一次，避免 refresh 引用变化造成重复请求。
    if (savedAt <= 0 || savedAt === lastSavedRef.current) return;
    lastSavedRef.current = savedAt;
    void refresh();
  }, [savedAt, refresh]);

  // 已删除或已完成的历史作业不再占据绑定项。
  useEffect(() => {
    if (t.phase !== "idle" || !t.assignmentId || assignments.length === 0) return;
    if (!assignments.some((a) => a.id === t.assignmentId && a.status === "todo")) {
      timerControls.setAssignment("");
    }
  }, [assignments, t.assignmentId, t.phase]);

  const modeLocked = t.phase !== "idle" || !t.ready;
  const upRunning = t.mode === "up" && t.phase === "up" && t.running;
  const upPaused = t.mode === "up" && t.phase === "up" && !t.running;
  const upSettling = t.mode === "up" && t.phase === "settling";
  const upSaveFailed = t.mode === "up" && t.phase === "saveFailed";
  const upLabel = upRunning ? "正在专注" : upPaused ? "已暂停" : "正计时";
  const clock = fmtClock(t.countUpSec);

  return (
    <div className={focus ? "p1-focus-timer-inner" : "space-y-2"}>
      <div className={focus ? "p1-focus-mode-row" : undefined}>
        <div className="p1-timer-modes" role="group" aria-label="计时模式">
          <button
            type="button"
            className={t.mode === "up" ? "btn btn-primary flex-1" : "btn btn-ghost flex-1"}
            aria-pressed={t.mode === "up"}
            disabled={modeLocked}
            onClick={() => timerControls.setMode("up")}
          >
            正计时
          </button>
          <button
            type="button"
            className={t.mode === "pomodoro" ? "btn btn-primary flex-1" : "btn btn-ghost flex-1"}
            aria-pressed={t.mode === "pomodoro"}
            disabled={modeLocked}
            onClick={() => timerControls.setMode("pomodoro")}
          >
            番茄钟
          </button>
        </div>
        {focus && t.mode === "pomodoro" && (
          <button
            type="button"
            className="p1-icon-btn p1-pomo-settings-btn"
            popoverTarget="pomodoro-settings"
            popoverTargetAction="toggle"
            aria-haspopup="dialog"
            aria-controls="pomodoro-settings"
            aria-label="时长设置"
            title="时长设置"
            disabled={t.phase !== "idle"}
          >
            <SlidersIcon />
          </button>
        )}
      </div>

      {t.mode === "up" && t.notice && <p className="text-xs text-muted">{t.notice}</p>}
      {t.mode === "pomodoro" ? (
        <PomodoroTimer
          assignments={assignments}
          todayTotalSec={todayTotalSec}
          variant={variant}
          readOnly={readOnly}
          loginHref={loginHref}
        />
      ) : (
        <>
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {t.announce}
          </p>
          {readOnly && <SampleNote ended={t.sampleEnded} loginHref={loginHref} />}
          <p className={focus ? "p1-focus-cap" : "sr-only"}>{upLabel}</p>
          <p
            className={focus ? "p1-focus-clock" : "font-mono text-4xl font-bold tabular-nums"}
            role="timer"
            aria-label={`${upLabel} ${clock}`}
          >
            {clock}
          </p>
          {!focus && <p className="mt-1 text-xs text-muted">今日已专注 {fmtDuration(todayTotalSec)}</p>}
          <div className={focus ? "p1-focus-bind" : undefined}>
            {focus && <span>绑定：</span>}
            <SelectMenu
              className={focus ? "p1-focus-bind-menu" : "w-full"}
              triggerClassName={focus ? undefined : "w-full"}
              label="绑定作业"
              value={t.assignmentId}
              options={options}
              onChange={(value) => timerControls.setAssignment(value)}
              searchable
              searchPlaceholder="搜索作业"
              emptyText="没有匹配的作业"
              disabled={upRunning || upSettling || upSaveFailed}
            />
          </div>
          <input
            className={focus ? "input p1-focus-note" : "input"}
            aria-label="备注"
            placeholder="备注（可选）"
            value={t.note}
            onChange={(e) => timerControls.setNote(e.target.value)}
          />
          <div className={focus ? "p1-focus-controls" : "flex gap-2"}>
            {upSettling ? (
              <p className={focus ? "p1-pomo-summary" : "text-xs text-faint"}>保存中…</p>
            ) : upSaveFailed ? (
              <div className="w-full space-y-2">
                <p className="text-xs text-danger">{t.error || "保存失败，计时已保留。"}</p>
                <button type="button" className="btn-primary w-full" onClick={() => timerControls.retrySave()}>
                  重试保存
                </button>
              </div>
            ) : (
              <>
                {!upRunning ? (
                  <button
                    className="btn-primary flex-1"
                    onClick={() => (upPaused ? timerControls.resume() : timerControls.startUp())}
                    disabled={!t.ready}
                  >
                    {upPaused ? "继续" : "开始"}
                  </button>
                ) : (
                  <button className="btn-ghost flex-1" onClick={() => timerControls.pause()}>
                    暂停
                  </button>
                )}
                <button className="btn-danger" onClick={() => timerControls.finishUp()} disabled={t.countUpSec < 1}>
                  结束并记录
                </button>
                {upPaused && (
                  <button className="btn-ghost" onClick={() => timerControls.clearUp()}>
                    清零
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
/* ---------- GPA 摘要 ---------- */
function GpaWidget({ data }: { data: WidgetData }) {
  const g = data.gpa;
  if (!g) return <p className="text-sm text-faint">暂无课程数据</p>;
  const pct = g.targetCredits > 0 ? Math.min(100, Math.round((g.earnedCredits / g.targetCredits) * 100)) : 0;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold">{g.gpa === null ? "—" : g.gpa.toFixed(2)}</span>
        <span className="text-xs text-muted">当前 GPA（4.0）</span>
      </div>
      <div>
        <div className="mb-1 flex justify-between text-xs text-muted">
          <span>
            已获学分 {g.earnedCredits} / 目标 {g.targetCredits}
          </span>
          <span>{pct}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <p className="text-xs text-muted">计划中学分共 {g.plannedCredits}</p>
      <AppLink href={sectionHref("/gpa")} className="text-xs font-medium text-accent hover:underline">
        前往 GPA 计算器
      </AppLink>
    </div>
  );
}

export interface WidgetDef {
  title: string;
  render: (data: WidgetData, refresh: RefreshFn) => React.ReactNode;
}

export const WIDGETS: Record<string, WidgetDef> = {
  todayTasks: { title: "今日任务", render: (d, r) => <TodayTasks data={d} refresh={r} /> },
  homework: { title: "今日作业", render: (d, r) => <HomeworkWidget data={d} refresh={r} /> },
  calendar: { title: "日历", render: (d) => <CalendarWidget data={d} /> },
  schedule: { title: "课程表", render: (d) => <ScheduleWidget data={d} /> },
  weather: { title: "天气", render: () => <WeatherWidget /> },
  timer: {
    title: "专注计时",
    render: (d, r) => (
      <TimerWidget assignments={d.assignments} todayTotalSec={d.focus.todayTotalSec} refresh={r} />
    ),
  },
  gpaSummary: { title: "GPA 概览", render: (d) => <GpaWidget data={d} /> },
};

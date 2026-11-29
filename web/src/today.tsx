"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchList, fetchObject } from "./data";
import { endOfWeek, longDate, pad2, startOfWeek, todayISO } from "./date";

interface CourseRow {
  id: string;
  name: string;
  teacher: string;
  slots: {
    id: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    location: string;
  }[];
}

interface AssignmentRow {
  id: string;
  title: string;
  dueDate: string | null;
  status: string;
  courseId: string | null;
}

interface TaskRow {
  id: string;
  title: string;
  dueDate: string | null;
  status: string;
}

interface FocusPayload {
  records: { startedAt: string; durationSec: number }[];
  todayTotalSec: number;
}

interface TodayPayload {
  courses: CourseRow[];
  assignments: AssignmentRow[];
  tasks: TaskRow[];
  focus: FocusPayload;
}

interface Entry {
  key: string;
  time: string;
  title: string;
  meta: string;
  href?: string;
  marker: "muted" | "ochre" | "signal";
  due: boolean;
}

function fmtSpan(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function buildToday(data: TodayPayload) {
  const now = new Date();
  const today = todayISO(now);
  const dayOfWeek = ((now.getDay() + 6) % 7) + 1;
  const nowHM = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  const courseName = new Map(data.courses.map((c) => [c.id, c.name]));

  const due: (Entry & { sort: string })[] = [];
  for (const a of data.assignments) {
    if (a.status === "done" || !a.dueDate || a.dueDate > today) continue;
    const late = a.dueDate < today;
    due.push({
      key: `a-${a.id}`,
      sort: a.dueDate,
      time: late ? "逾期" : "今天",
      title: a.title,
      meta: `${courseName.get(a.courseId ?? "") ?? "作业"} · ${late ? `已逾期 ${a.dueDate.slice(5)}` : "今天截止"}`,
      href: "/console/homework/",
      marker: "signal",
      due: true,
    });
  }
  for (const t of data.tasks) {
    if (t.status !== "todo" || !t.dueDate || t.dueDate > today) continue;
    const late = t.dueDate < today;
    due.push({
      key: `t-${t.id}`,
      sort: t.dueDate,
      time: late ? "逾期" : "今天",
      title: t.title,
      meta: `任务 · ${late ? `已逾期 ${t.dueDate.slice(5)}` : "今天截止"}`,
      marker: "signal",
      due: true,
    });
  }
  due.sort((a, b) => a.sort.localeCompare(b.sort) || a.key.localeCompare(b.key));

  const classes: Entry[] = data.courses
    .flatMap((c) =>
      c.slots
        .filter((s) => s.dayOfWeek === dayOfWeek)
        .map((s) => ({
          key: `s-${s.id}`,
          time: s.startTime,
          title: c.name,
          meta: `${s.endTime} 下课${s.location ? ` · ${s.location}` : ""}`,
          href: `/console/courses/${c.id}/`,
          marker: "muted" as const,
          due: false,
        })),
    )
    .sort((a, b) => a.time.localeCompare(b.time));

  // 未来最近的一节课用赭石标记；其余保持墨色。
  const next = classes.find((c) => c.time > nowHM);
  if (next) next.marker = "ochre";

  const weekStart = startOfWeek(now).getTime();
  const weekEnd = endOfWeek(now).getTime();
  const weekSec = data.focus.records
    .filter((r) => {
      const at = new Date(r.startedAt).getTime();
      return at >= weekStart && at <= weekEnd;
    })
    .reduce((sum, r) => sum + r.durationSec, 0);

  const weekEndISO = todayISO(endOfWeek(now));
  const dueCount = data.assignments.filter(
    (a) => a.status !== "done" && a.dueDate !== null && a.dueDate <= weekEndISO,
  ).length;

  return {
    entries: [...due.map(({ sort: _sort, ...entry }) => entry), ...classes],
    dueToday: due.length,
    weekSec,
    dueCount,
  };
}

export default function TodayView() {
  const [data, setData] = useState<TodayPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [courses, assignments, tasks, focus] = await Promise.all([
        fetchList<CourseRow>("/courses", "courses"),
        fetchList<AssignmentRow>("/assignments", "assignments"),
        fetchList<TaskRow>("/tasks", "tasks"),
        fetchObject<FocusPayload>("/focus"),
      ]);
      setData({ courses, assignments, tasks, focus });
    } catch {
      setError("今天的数据没有加载出来，请检查网络后重试。");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = data ? buildToday(data) : null;

  return (
    <div className="p1-today">
      <header className="p1-today-head">
        <div>
          <h1 id="page-title" tabIndex={-1}>
            今天
          </h1>
          <p className="p1-today-sub">{longDate()}</p>
        </div>
        {summary && (
          <p className="p1-today-count mono">
            {summary.entries.length} 件事 · {summary.dueToday} 个截止
          </p>
        )}
      </header>

      {error ? (
        <section className="p1-empty" role="alert">
          <h2>今天的数据没有加载出来</h2>
          <p>{error}</p>
          <div className="p1-empty-links">
            <button type="button" className="btn btn-primary" onClick={() => void load()}>
              重试
            </button>
          </div>
        </section>
      ) : loading || !summary ? (
        <p className="p1-loading">正在排今天…</p>
      ) : (
        <div className="p1-today-grid">
          <div>
            {summary.entries.length === 0 ? (
              <section className="p1-empty">
                <h2>今天没有排定的课程与截止。</h2>
                <p>可以去作业页安排一件，或把课表补全，让这条线有内容。</p>
                <div className="p1-empty-links">
                  <a className="btn btn-primary" href="/console/homework/">
                    打开作业
                  </a>
                  <a className="btn btn-ghost" href="/console/courses/">
                    查看课程
                  </a>
                </div>
              </section>
            ) : (
              <ol className="spine p1-spine-lg">
                {summary.entries.map((entry) => (
                  <li key={entry.key} data-marker={entry.marker}>
                    <span className="t">{entry.time}</span>
                    <span className="n">
                      {entry.href ? <a href={entry.href}>{entry.title}</a> : entry.title}
                    </span>
                    <span className={entry.due ? "g p1-due" : "g"}>{entry.meta}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <aside className="p1-rail-stats" aria-label="本周概览">
            <div>
              <span className="p1-stat-big">{fmtSpan(summary.weekSec)}</span>
              <span className="p1-stat-cap">本周专注</span>
            </div>
            <div>
              <span className="p1-stat-big">{String(summary.dueCount).padStart(2, "0")}</span>
              <span className="p1-stat-cap">待交作业</span>
            </div>
            <p className="p1-rail-quote">先把线拉直，再谈效率。</p>
          </aside>
        </div>
      )}
    </div>
  );
}
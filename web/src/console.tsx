"use client";

import { useCallback, useEffect, useState } from "react";
import { AppLink, ReadOnlyNotice, useIdentity } from "@/components/identity";
import { apiFetch } from "@/lib/api";
import ThemeToggle from "@/components/theme-toggle";
import Panel from "@/components/panel";
import HomeworkView from "@/components/homework-view";
import CoursesView from "@/components/courses-view";
import GpaView from "@/components/gpa-view";
import FocusView from "@/components/focus-view";
import { decodePathSegment } from "./router";

const NAV = [
  { href: "/console/", label: "面板", key: "/console" },
  { href: "/console/homework/", label: "作业", key: "/console/homework" },
  { href: "/console/courses/", label: "课程", key: "/console/courses" },
  { href: "/console/gpa/", label: "GPA", key: "/console/gpa" },
  { href: "/console/focus/", label: "专注", key: "/console/focus" },
];

function isActive(path: string, key: string): boolean {
  if (key === "/console") return path === "/console";
  return path === key || path.startsWith(`${key}/`);
}

function courseDetailId(path: string): string | null {
  const m = /^\/console\/courses\/([^/]+)$/.exec(path);
  if (!m) return null;
  // 畸形百分号编码返回 null，直接落到 404，不让 URIError 冒泡成白屏。
  return decodePathSegment(m[1]);
}

// CourseDetail 专用：把非 2xx 当作失败，避免 apiList 静默返回空数组。
async function fetchList<T>(path: string, key: string): Promise<T[]> {
  const res = await apiFetch(path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as T[] | Record<string, unknown> | null;
  if (Array.isArray(data)) return data as T[];
  const rows = (data as Record<string, unknown> | null)?.[key];
  return Array.isArray(rows) ? (rows as T[]) : [];
}

function breadcrumb(path: string): string[] {
  if (path === "/console") return ["控制台", "面板"];
  const segment = path.split("/")[2] ?? "";
  const map: Record<string, string> = {
    homework: "作业",
    courses: "课程",
    gpa: "GPA",
    focus: "专注",
  };
  if (segment === "courses" && courseDetailId(path)) return ["控制台", "课程", "课程详情"];
  return ["控制台", map[segment] ?? "未知页面"];
}

function AccountMenu() {
  const { account, ready, loginHref } = useIdentity();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/__qoder_auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error(String(res.status));
      window.location.assign("/");
    } catch {
      setError("退出失败，请刷新重试");
      setBusy(false);
    }
  }

  if (!ready) return null;

  if (!account) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <span className="hidden text-muted sm:inline">未登录 · 只读示例</span>
        <AppLink href={loginHref} className="btn-primary !px-3 !py-1.5 text-xs">
          用 Qoder 登录
        </AppLink>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
      <span className="text-muted">Qoder 账号：{account.displayName || "已登录"}</span>
      <button className="btn-ghost !px-2.5 !py-1.5 text-xs" onClick={logout} disabled={busy}>
        {busy ? "退出中…" : "退出登录"}
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}

function ConsoleShell({ path, children }: { path: string; children: React.ReactNode }) {
  const crumbs = breadcrumb(path);
  return (
    <div className="min-h-screen bg-paper text-ink md:flex">
      <aside className="border-b border-line bg-surface-soft/50 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-4">
          <AppLink href="/console/" className="text-lg font-bold tracking-tight">
            Novara
          </AppLink>
          <span className="badge bg-accent-soft text-accent-strong">控制台</span>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 text-sm md:mt-2 md:flex-col md:overflow-visible">
          {NAV.map((item) => (
            <AppLink
              key={item.href}
              href={item.href}
              className={
                isActive(path, item.key)
                  ? "shrink-0 rounded-lg bg-accent-soft px-3 py-2 font-medium text-accent-strong"
                  : "shrink-0 rounded-lg px-3 py-2 text-muted hover:bg-surface-hover"
              }
            >
              {item.label}
            </AppLink>
          ))}
        </nav>
        <div className="hidden border-t border-line px-4 py-4 text-xs text-faint md:block">
          <p>示例数据免登录可看，写操作需登录。</p>
          <div className="mt-3">
            <ThemeToggle />
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-line bg-paper/85 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              {crumbs.map((c, i) => (
                <span key={c + i} className="flex items-center gap-2">
                  {i > 0 && <span className="text-faint">/</span>}
                  <span className={i === crumbs.length - 1 ? "font-medium" : "text-muted"}>{c}</span>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <div className="md:hidden">
                <ThemeToggle />
              </div>
              <AccountMenu />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 pb-16 pt-5">
          <ReadOnlyNotice />
          {children}
        </main>
      </div>
    </div>
  );
}

function NotFoundCard() {
  return (
    <div className="card p-10 text-center">
      <p className="font-mono text-xs tracking-[0.2em] text-faint">404</p>
      <h1 className="mt-2 text-xl font-bold">这个页面不在控制台里</h1>
      <p className="mt-2 text-sm text-muted">检查地址，或回到面板继续。</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <AppLink href="/console/" className="btn-primary">
          返回面板
        </AppLink>
        <AppLink href="/" className="btn-ghost">
          回到首页
        </AppLink>
      </div>
    </div>
  );
}

interface Course {
  id: string;
  name: string;
  teacher: string;
  credits: number;
  grade: string | null;
  status: string;
  semester: string;
  color: string;
  slots: { id: string; dayOfWeek: number; startTime: string; endTime: string; location: string; weeks: string }[];
}

interface Assignment {
  id: string;
  title: string;
  dueDate: string | null;
  status: string;
  courseId: string | null;
}

interface Exam {
  id: string;
  title: string;
  examDate: string | null;
  score: number | null;
  courseId: string | null;
}

const STATUS_TEXT: Record<string, string> = { planned: "计划中", in_progress: "在读", completed: "已完成" };
const WEEK_NAMES = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

function CourseDetail({ id }: { id: string }) {
  const [course, setCourse] = useState<Course | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [courses, allAssignments, allExams] = await Promise.all([
        fetchList<Course>("/courses", "courses"),
        fetchList<Assignment>("/assignments", "assignments"),
        fetchList<Exam>("/exams", "exams"),
      ]);
      setCourse(courses.find((c) => c.id === id) ?? null);
      setAssignments(allAssignments.filter((a) => a.courseId === id));
      setExams(allExams.filter((x) => x.courseId === id));
    } catch {
      setError("课程数据加载失败，请检查网络后重试");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (loading) return <p className="py-12 text-center text-sm text-faint">课程加载中…</p>;

  if (error) {
    return (
      <div className="card p-8 text-center">
        <h1 className="text-xl font-bold">课程加载失败</h1>
        <p className="mt-2 text-sm text-danger">{error}</p>
        <button className="btn-primary mt-4" onClick={() => refresh()}>
          重试
        </button>
      </div>
    );
  }

  if (!course) return <NotFoundCard />;

  return (
    <div className="space-y-5">
      <AppLink href="/console/courses/" className="text-sm text-muted hover:text-strong">
        ← 返回课程
      </AppLink>

      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: course.color }} />
          <h1 className="text-2xl font-bold">{course.name}</h1>
          <span className="badge bg-surface-hover text-muted">{STATUS_TEXT[course.status] ?? course.status}</span>
        </div>
        <p className="mt-2 text-sm text-muted">
          {course.teacher ? `${course.teacher} · ` : ""}
          {course.credits} 学分
          {course.grade ? ` · 成绩 ${course.grade}` : ""}
          {course.semester ? ` · ${course.semester}` : ""}
        </p>
        {course.slots.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
            {course.slots
              .slice()
              .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
              .map((s) => (
                <li key={s.id}>
                  {WEEK_NAMES[s.dayOfWeek - 1]} {s.startTime}-{s.endTime}
                  {s.location ? ` @${s.location}` : ""}
                  {s.weeks !== "all" ? ` （第${s.weeks}周）` : ""}
                </li>
              ))}
          </ul>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">这门课的作业</h2>
            <span className="text-xs text-faint">{assignments.length} 条</span>
          </div>
          {assignments.length === 0 ? (
            <p className="py-4 text-sm text-faint">暂无作业</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {assignments.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 border-b border-line-soft pb-2 last:border-0 last:pb-0">
                  <span className={a.status === "done" ? "text-faint line-through" : ""}>{a.title}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {a.status === "done" ? "已完成" : a.dueDate ? `截止 ${a.dueDate}` : "无截止"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">考试记录</h2>
            <span className="text-xs text-faint">{exams.length} 条</span>
          </div>
          {exams.length === 0 ? (
            <p className="py-4 text-sm text-faint">暂无考试记录</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {exams.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 border-b border-line-soft pb-2 last:border-0 last:pb-0">
                  <span>{x.title}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {x.examDate ?? "日期未定"}
                    {x.score !== null ? ` · ${x.score} 分` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function ConsolePage({ path }: { path: string }) {
  if (path === "/console") return <Panel />;
  switch (path) {
    case "/console/homework":
      return <HomeworkView />;
    case "/console/courses":
      return <CoursesView />;
    case "/console/gpa":
      return <GpaView />;
    case "/console/focus":
      return <FocusView />;
    default: {
      const id = courseDetailId(path);
      if (id) return <CourseDetail id={id} />;
      return <NotFoundCard />;
    }
  }
}

export default function ConsoleApp({ path }: { path: string }) {
  return (
    <ConsoleShell path={path}>
      <ConsolePage path={path} />
    </ConsoleShell>
  );
}
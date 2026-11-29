"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useIdentity } from "@/components/identity";
import HomeworkView from "@/components/homework-view";
import CoursesView from "@/components/courses-view";
import GpaView from "@/components/gpa-view";
import FocusView from "@/components/focus-view";
import { decodePathSegment } from "./router";
import { fetchList } from "./data";
import TodayView from "./today";
import { shortDate, todayISO } from "./date";
import AccountMenu from "./account-menu";
import ThemeMenu from "./theme-menu";
import { isPopoverOpen } from "./popover-menu";

const NAV = [
  { href: "/console/", label: "今天", key: "/console" },
  { href: "/console/homework/", label: "作业", key: "/console/homework" },
  { href: "/console/courses/", label: "课程", key: "/console/courses" },
  { href: "/console/gpa/", label: "GPA", key: "/console/gpa" },
  { href: "/console/focus/", label: "专注", key: "/console/focus" },
];

const CRUMB_HREF: Record<string, string> = {
  作业: "/console/homework/",
  课程: "/console/courses/",
  GPA: "/console/gpa/",
  专注: "/console/focus/",
};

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

function breadcrumb(path: string): { label: string; href?: string }[] {
  if (path === "/console") {
    return [
      { label: "控制台", href: "/console/" },
      { label: "今天" },
    ];
  }
  const segment = path.split("/")[2] ?? "";
  if (segment === "courses" && courseDetailId(path)) {
    return [
      { label: "控制台", href: "/console/" },
      { label: "课程", href: "/console/courses/" },
      { label: "课程详情" },
    ];
  }
  const map: Record<string, string> = { homework: "作业", courses: "课程", gpa: "GPA", focus: "专注" };
  return [
    { label: "控制台", href: "/console/" },
    { label: map[segment] ?? "未知页面" },
  ];
}

function ConsoleNotice() {
  const { account, ready, invalid, loginHref } = useIdentity();
  if (!ready || account) return null;
  if (invalid) {
    return (
      <p className="p1-notice p1-notice-error" role="alert">
        登录状态校验失败，请刷新页面重试。
      </p>
    );
  }
  return (
    <p className="p1-notice">
      当前为只读示例数据。<a href={loginHref}>登录后可创建与编辑</a>。
    </p>
  );
}

function ConsoleShell({ path, children }: { path: string; children: React.ReactNode }) {
  const crumbs = breadcrumb(path);
  const navRef = useRef<HTMLUListElement>(null);
  const navBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    const btn = navBtnRef.current;
    if (!nav) return;
    const mq = window.matchMedia("(max-width: 59.9375rem)");
    const sync = () => {
      if (mq.matches) {
        nav.setAttribute("popover", "auto");
      } else {
        nav.removeAttribute("popover");
        btn?.setAttribute("aria-expanded", "false");
      }
    };
    sync();
    const onToggle = () => btn?.setAttribute("aria-expanded", isPopoverOpen(nav) ? "true" : "false");
    mq.addEventListener("change", sync);
    nav.addEventListener("toggle", onToggle);
    return () => {
      mq.removeEventListener("change", sync);
      nav.removeEventListener("toggle", onToggle);
    };
  }, []);

  return (
    <div className="p1-console">
      <a className="p1-skip" href="#main-content">
        跳到主要内容
      </a>

      <aside className="p1-rail">
        <div className="p1-rail-head">
          <a className="p1-brand" href="/console/">
            <span className="p1-mark" aria-hidden="true" />
            <span>Novara</span>
          </a>
          <button
            ref={navBtnRef}
            type="button"
            className="p1-nav-btn"
            popoverTarget="console-nav"
            popoverTargetAction="toggle"
            aria-controls="console-nav"
            aria-expanded="false"
          >
            菜单
          </button>
        </div>
        <nav aria-label="控制台">
          <ul ref={navRef} id="console-nav" className="p1-nav-list">
            {NAV.map((item) => (
              <li key={item.href}>
                <a href={item.href} aria-current={isActive(path, item.key) ? "page" : undefined}>
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="p1-rail-foot">
          <p>示例只读，登录后可编辑。</p>
        </div>
      </aside>

      <div className="p1-main-col">
        <header className="p1-topbar">
          <div className="p1-topbar-inner">
            <nav className="p1-crumbs" aria-label="面包屑">
              <ol>
                {crumbs.map((crumb, i) => (
                  <li key={`${crumb.label}-${i}`}>
                    {crumb.href ? (
                      <a href={crumb.href}>{crumb.label}</a>
                    ) : (
                      <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>{crumb.label}</span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
            <div className="p1-topbar-meta">
              <time className="p1-topbar-time mono" dateTime={todayISO()}>
                {shortDate()}
              </time>
              <ThemeMenu />
              <AccountMenu />
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="p1-main">
          <ConsoleNotice />
          <div key={path} className="p1-route">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

function NotFoundCard() {
  return (
    <section className="p1-empty">
      <p className="p1-unknown-code mono">404</p>
      <h1 id="page-title" tabIndex={-1}>
        这个页面不在控制台里
      </h1>
      <p>检查地址，或回到面板继续。</p>
      <div className="p1-empty-links">
        <a className="btn btn-primary" href="/console/">
          返回面板
        </a>
        <a className="btn btn-ghost" href="/">
          回到首页
        </a>
      </div>
    </section>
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

  if (loading) return <p className="p1-loading">课程加载中…</p>;

  if (error) {
    return (
      <section className="p1-empty" role="alert">
        <h1 id="page-title" tabIndex={-1}>
          课程加载失败
        </h1>
        <p>{error}</p>
        <div className="p1-empty-links">
          <button type="button" className="btn btn-primary" onClick={() => void refresh()}>
            重试
          </button>
        </div>
      </section>
    );
  }

  if (!course) return <NotFoundCard />;

  return (
    <div className="space-y-5">
      <a className="p1-notice" href="/console/courses/">
        返回课程
      </a>

      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: course.color }} aria-hidden="true" />
          <h1 id="page-title" tabIndex={-1} className="text-2xl font-bold">
            {course.name}
          </h1>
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
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-3 border-b border-line-soft pb-2 last:border-0 last:pb-0"
                >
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
                <li
                  key={x.id}
                  className="flex items-center justify-between gap-3 border-b border-line-soft pb-2 last:border-0 last:pb-0"
                >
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
  if (path === "/console") return <TodayView />;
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
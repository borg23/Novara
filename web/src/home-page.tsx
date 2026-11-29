"use client";

import { AppLink, useIdentity } from "@/components/identity";
import ThemeToggle from "@/components/theme-toggle";

const MODULES = [
  { title: "作业与考试", body: "待办、逾期、考试记录放在一处，按课程归拢，不再翻聊天记录找截止日期。" },
  { title: "课程与课表", body: "课程信息、上课时间与地点、学分状态，打开就能看到今天要去哪间教室。" },
  { title: "GPA 计算", body: "按学分加权换算 4.0 绩点，估算已获学分与目标完成度。" },
  { title: "专注记录", body: "在面板上开始计时，结束后自动归档到对应作业，回看时间花在哪里。" },
];

const STEPS = [
  { n: "01", title: "打开控制台", body: "无需登录即可浏览一份完整的示例数据，先看它如何组织一天。" },
  { n: "02", title: "用 Qoder 账号登录", body: "登录后写入属于你的课程、作业与考试，数据按账号隔离。" },
  { n: "03", title: "每天只看一页", body: "面板汇总今天要做什么、快到期什么、这周还剩多少专注时间。" },
];

export default function HomePage() {
  const { account, loginHref, ready } = useIdentity();
  const todayLabel = new Date().toLocaleDateString("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
  });

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <AppLink href="/" className="text-lg font-bold tracking-tight">
            Novara
          </AppLink>
          <div className="flex items-center gap-2 text-sm">
            <ThemeToggle />
            <AppLink href="/console/" className="btn-ghost">
              控制台
            </AppLink>
            {ready && !account && (
              <AppLink href={loginHref} className="btn-primary">
                用 Qoder 登录
              </AppLink>
            )}
            {account && <span className="hidden text-muted sm:inline">{account.displayName}</span>}
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div>
            <p className="mb-4 font-mono text-xs uppercase tracking-[0.18em] text-accent-strong">
              Study desk · 作业与课程管理
            </p>
            <h1 className="max-w-xl text-4xl font-bold leading-tight sm:text-5xl">
              把今天的一页，
              <br />
              先排清楚。
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-muted">
              Novara 把作业、课程表、考试与专注记录收进同一张桌面。先看今天要做什么，再决定先做哪一件。
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <AppLink href="/console/" className="btn-primary">
                进入控制台（免登录看示例）
              </AppLink>
              <AppLink href={loginHref} className="btn-ghost">
                用 Qoder 登录
              </AppLink>
            </div>
            <p className="mt-3 text-xs text-faint">
              示例数据只读；登录后写入你自己的课程与作业，账号之间互不可见。
            </p>
          </div>

          <div className="relative">
            <div className="absolute -inset-3 -z-10 rounded-3xl bg-accent-soft/50 blur-2xl" aria-hidden />
            <div className="card overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-line px-5 py-3">
                <div>
                  <p className="text-xs uppercase tracking-widest text-faint">今天的一页</p>
                  <p className="mt-0.5 text-sm font-semibold">{todayLabel}</p>
                </div>
                <span className="badge bg-accent-soft text-accent-strong">示例</span>
              </div>
              <div className="space-y-4 px-5 py-4 text-sm">
                <div className="flex gap-4">
                  <span className="w-14 shrink-0 font-mono text-xs text-faint">08:00</span>
                  <div className="min-w-0 flex-1 border-l-2 border-accent/50 pl-3">
                    <p className="font-medium">高等数学 · 一教 201</p>
                    <p className="text-xs text-muted">08:00–09:40 · 王老师</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <span className="w-14 shrink-0 font-mono text-xs text-faint">今天</span>
                  <div className="min-w-0 flex-1 rounded-xl border border-line-soft bg-surface-soft/70 px-3 py-2">
                    <p className="font-medium">第三章课后习题</p>
                    <p className="text-xs text-muted">高等数学 · 优先度较高</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <span className="w-14 shrink-0 font-mono text-xs text-faint">14:00</span>
                  <div className="min-w-0 flex-1 border-l-2 border-line-strong pl-3">
                    <p className="font-medium">大学英语 · 外语楼 305</p>
                    <p className="text-xs text-muted">14:00–15:40 · 李老师</p>
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-dashed border-line px-3 py-2">
                  <div>
                    <p className="text-xs text-faint">距高等数学期中</p>
                    <p className="font-mono text-lg font-semibold">12 天</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-faint">今日专注</p>
                    <p className="font-mono text-lg font-semibold">1 小时 20 分</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-surface-soft/40">
          <div className="mx-auto max-w-6xl px-4 py-14">
            <h2 className="text-2xl font-bold">三步开始</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {STEPS.map((s) => (
                <div key={s.n} className="card p-5">
                  <p className="font-mono text-xs text-accent-strong">{s.n}</p>
                  <p className="mt-2 font-semibold">{s.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl font-bold">四个模块，一张桌面</h2>
            <AppLink href="/console/" className="text-sm font-medium text-accent-strong underline">
              打开控制台 →
            </AppLink>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {MODULES.map((m) => (
              <div key={m.title} className="card p-5">
                <p className="font-semibold">{m.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted">{m.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16">
          <div className="card flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-lg font-semibold">先看示例，再决定是否登录。</p>
              <p className="mt-1 text-sm text-muted">控制台对匿名访客开放只读样例，写操作始终关闭。</p>
            </div>
            <AppLink href="/console/" className="btn-primary">
              进入控制台
            </AppLink>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface-soft/40">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-faint">
          <span>Novara · 面向学生的作业与课程管理</span>
          <span>示例数据仅用于演示，不代表真实账号内容。</span>
        </div>
      </footer>
    </div>
  );
}
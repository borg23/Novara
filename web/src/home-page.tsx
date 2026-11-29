"use client";

import { useIdentity } from "@/components/identity";
import ThemeToggle from "@/components/theme-toggle";
import { longDate, todayISO } from "./date";

const SAMPLE = [
  { key: "math", time: "08:20", title: "高等数学 · 二阶偏导", meta: "09:55 下课 · 教三 401", marker: "muted", due: false },
  { key: "ds", time: "今天", title: "交「数据结构第 4 章」", meta: "今天截止", marker: "signal", due: true },
  { key: "english", time: "14:00", title: "大学英语 · Unit 7", meta: "15:40 下课 · 外语楼 305", marker: "muted", due: false },
  { key: "review", time: "19:30", title: "复习 · 概率论", meta: "25 分钟", marker: "muted", due: false },
];

const STEPS = [
  { n: "01", title: "连接课程与课表", body: "先把课程、上课时间和地点放进来，今天去哪间教室一眼可见。" },
  { n: "02", title: "把作业放上时间轴", body: "截止日期按先后排开，先做最近的一件，不用翻聊天记录。" },
  { n: "03", title: "开始一次专注", body: "计时结束后自动归档到对应作业，回看时间真正花在哪里。" },
];

const MODULES = [
  { href: "/console/homework/", name: "作业与考试", body: "待办、逾期与考试记录按课程归拢，截止日期排在时间线上。" },
  { href: "/console/courses/", name: "课程与课表", body: "课程信息、上课地点与学分状态，打开就知道今天要去哪。" },
  { href: "/console/gpa/", name: "GPA", body: "按学分加权换算 4.0 绩点，估算已获学分与目标完成度。" },
  { href: "/console/focus/", name: "专注记录", body: "开始计时、结束归档，每天留下一条可回看的时间记录。" },
];

export default function HomePage() {
  const { account, loginHref, ready } = useIdentity();

  return (
    <div className="p1-shell">
      <a className="p1-skip" href="#main-content">
        跳到主要内容
      </a>

      <header className="p1-home-head">
        <div className="p1-wrap p1-home-head-inner">
          <a className="p1-brand" href="/">
            <span className="p1-mark" aria-hidden="true" />
            <span>Novara</span>
          </a>
          <nav className="p1-home-nav" aria-label="主导航">
            <a href="#today">今天</a>
            <a href="#steps">上手</a>
            <a href="#modules">模块</a>
          </nav>
          <div className="p1-home-actions">
            <span className="p1-theme">
              <ThemeToggle />
            </span>
            <a className="btn btn-ghost" href="/console/">
              控制台
            </a>
            {ready && !account && (
              <a className="btn btn-primary" href={loginHref}>
                用 Qoder 登录
              </a>
            )}
            {account && <span className="p1-account-chip">{account.displayName || "已登录"}</span>}
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="p1-home-main p1-route">
        <section className="p1-hero">
          <div className="p1-wrap p1-hero-grid">
            <div>
              <h1 className="p1-display">
                把今天，
                <br />
                排成一条线。
              </h1>
              <p className="p1-lede">
                作业、课程与专注收在同一条时间线上。先看今天的示例，再决定是否登录。
              </p>
              <div className="p1-cta-row">
                <a className="btn btn-primary" href="/console/">
                  进入控制台
                </a>
                <a className="btn btn-ghost" href="#steps">
                  看三步上手
                </a>
              </div>
              <p className="p1-note">示例数据只读；登录后写入你自己的课程与作业，账号之间互不可见。</p>
            </div>

            <aside id="today" className="p1-today-preview" aria-labelledby="today-preview-title">
              <div className="p1-preview-head">
                <h2 id="today-preview-title">今天</h2>
                <time dateTime={todayISO()}>{longDate()}</time>
              </div>
              <ol className="spine">
                {SAMPLE.map((item) => (
                  <li key={item.key} data-marker={item.marker}>
                    <span className="t">{item.time}</span>
                    <span className="n">{item.title}</span>
                    <span className={item.due ? "g p1-due" : "g"}>{item.meta}</span>
                  </li>
                ))}
              </ol>
              <div className="p1-preview-foot">
                <span>示例</span>
                <span className="mono">本周专注 4h 20m</span>
                <span className="mono">待交 2</span>
              </div>
            </aside>
          </div>
        </section>

        <section id="steps" className="p1-section">
          <div className="p1-wrap">
            <div className="p1-section-head">
              <h2>三步开始</h2>
              <p>先看示例，不需要账号也能走完这三步。</p>
            </div>
            <ol className="p1-steps">
              {STEPS.map((step) => (
                <li key={step.n}>
                  <span className="p1-step-n mono">{step.n}</span>
                  <span className="p1-step-t">{step.title}</span>
                  <p className="p1-step-b">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="modules" className="p1-section">
          <div className="p1-wrap">
            <div className="p1-section-head">
              <h2>四个模块，一条时间线</h2>
              <p>不是四张互不相干的卡片，而是同一天里先后发生的事。</p>
            </div>
            <ul className="p1-modules">
              {MODULES.map((mod) => (
                <li key={mod.href}>
                  <a href={mod.href}>
                    <span className="p1-mod-name">{mod.name}</span>
                    <span className="p1-mod-body">{mod.body}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="p1-section">
          <div className="p1-wrap p1-closing">
            <div>
              <h2>先看示例，再决定是否登录。</h2>
              <p>控制台对匿名访客开放只读样例，写操作始终关闭。</p>
            </div>
            <a className="btn btn-primary" href="/console/">
              进入控制台
            </a>
          </div>
        </section>
      </main>

      <footer className="p1-home-foot">
        <div className="p1-wrap">
          <span>Novara · 面向学生的作业与课程管理</span>
          <span>示例数据仅用于演示，不代表真实账号内容。</span>
        </div>
      </footer>
    </div>
  );
}
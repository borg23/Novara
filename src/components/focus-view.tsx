"use client";

import { apiFetch, apiList } from "@/lib/api";
import { useCallback, useEffect, useState } from "react";
import {
  TimerWidget,
  type AssignmentRow,
  type FocusData,
} from "@/components/widgets";

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtLedger(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0 ? `${h}h ${pad2(m)}m` : `${pad2(m)}:${pad2(s)}`;
}

function localDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function todayKey(): string {
  return localDay(new Date().toISOString());
}

async function fetchFocus(): Promise<FocusData> {
  const res = await apiFetch("/focus");
  if (!res.ok) throw new Error("focus");
  const data = (await res.json()) as FocusData;
  if (!Array.isArray(data.records) || !Array.isArray(data.perAssignment)) {
    throw new Error("focus");
  }
  return data;
}

export default function FocusView() {
  const [data, setData] = useState<FocusData | null>(null);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    // 记录与可绑定作业并行取；作业失败只影响下拉选项，不阻断记录展示。
    Promise.allSettled([fetchFocus(), apiList<AssignmentRow>("/assignments", "assignments")]).then(
      ([focusResult, assignmentResult]) => {
        if (!alive) return;
        if (focusResult.status === "fulfilled") {
          setData(focusResult.value);
          setFailed(false);
        } else {
          setFailed(true);
        }
        if (assignmentResult.status === "fulfilled") {
          setAssignments(assignmentResult.value);
        }
      }
    );
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  // 保存成功后只刷新专注数据，让今日账本与计时器同步。
  const refreshFocus = useCallback(async () => {
    try {
      setData(await fetchFocus());
    } catch {
      // 保留当前页面数据，计时组件自身会提示保存结果。
    }
  }, []);

  if (!data) {
    if (failed) {
      return (
        <div className="py-12 text-center text-sm">
          <p className="text-danger">专注数据加载失败</p>
          <button className="btn-ghost mt-3" onClick={() => setReloadKey((k) => k + 1)}>
            重试
          </button>
        </div>
      );
    }
    return <p className="py-12 text-center text-sm text-faint">加载中…</p>;
  }

  const today = todayKey();
  const todayRecords = data.records
    .filter((record) => localDay(record.startedAt) === today)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const allRecords = [...data.records].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const totalSec = data.records.reduce((sum, record) => sum + record.durationSec, 0);

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">专注记录</h1>

      <div className="p1-focus-grid">
        <section className="p1-focus-timer" aria-label="专注计时">
          <TimerWidget
            assignments={assignments}
            todayTotalSec={data.todayTotalSec}
            refresh={refreshFocus}
            variant="focus"
          />
        </section>

        <aside className="p1-focus-ledger" aria-labelledby="focus-ledger-title">
          <p id="focus-ledger-title" className="p1-focus-cap">
            今日记录
          </p>

          {todayRecords.length === 0 ? (
            <div className="p1-ledger-row">
              <span>今天还没有专注记录</span>
              <span className="p1-ledger-dur">—</span>
            </div>
          ) : (
            todayRecords.map((record) => (
              <div key={record.id} className="p1-ledger-row">
                <span className="p1-ledger-title">
                  <span>{record.assignmentTitle ?? "未绑定作业"}</span>
                  <span className="p1-ledger-meta">
                    {fmtTime(record.startedAt)}
                    {record.note ? ` · ${record.note}` : ""}
                  </span>
                </span>
                <span className="p1-ledger-dur">{fmtLedger(record.durationSec)}</span>
              </div>
            ))
          )}

          <div className="p1-ledger-row p1-ledger-total">
            <span>今日合计</span>
            <span className="p1-ledger-dur">{fmtLedger(data.todayTotalSec)}</span>
          </div>

          <p className="p1-focus-cap p1-ledger-cap">累计</p>
          <div className="p1-ledger-row">
            <span>累计专注</span>
            <span className="p1-ledger-dur">{fmtLedger(totalSec)}</span>
          </div>
          <div className="p1-ledger-row">
            <span>记录次数</span>
            <span className="p1-ledger-dur">{data.records.length}</span>
          </div>

          {data.perAssignment.length > 0 && (
            <>
              <p className="p1-focus-cap p1-ledger-cap">按作业（累计）</p>
              {data.perAssignment.map((item) => (
                <div key={item.assignmentId ?? "none"} className="p1-ledger-row">
                  <span className="p1-ledger-title">{item.title ?? "未绑定作业"}</span>
                  <span className="p1-ledger-dur">{fmtLedger(item.totalSec)}</span>
                </div>
              ))}
            </>
          )}

          {allRecords.length > 0 && (
            <details className="p1-ledger-details">
              <summary>全部记录 · {allRecords.length} 条</summary>
              {allRecords.map((record) => (
                <div key={record.id} className="p1-ledger-row">
                  <span className="p1-ledger-title">
                    <span>{record.assignmentTitle ?? "未绑定作业"}</span>
                    <span className="p1-ledger-meta">
                      {fmtTime(record.startedAt)}
                      {record.note ? ` · ${record.note}` : ""}
                    </span>
                  </span>
                  <span className="p1-ledger-dur">{fmtLedger(record.durationSec)}</span>
                </div>
              ))}
            </details>
          )}
        </aside>
      </div>
    </div>
  );
}
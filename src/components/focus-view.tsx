"use client";

import { apiFetch, apiList } from "@/lib/api";
import { useCallback, useEffect, useState } from "react";
import { IfWritable } from "@/components/identity";
import {
  TimerWidget,
  type AssignmentRow,
  type FocusData,
} from "@/components/widgets";

function fmt(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h} 小时 ${m} 分`;
  if (m > 0) return `${m} 分 ${s} 秒`;
  return `${s} 秒`;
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

  // 保存成功后只刷新专注数据，让今日总时长、每项作业与历史记录同步。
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

  const maxSec = Math.max(1, ...data.perAssignment.map((p) => p.totalSec));

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">专注记录</h1>

      <IfWritable>
        <div className="card mb-5 p-4">
          <h2 className="mb-3 text-sm font-semibold text-strong">专注计时</h2>
          <TimerWidget
            assignments={assignments}
            todayTotalSec={data.todayTotalSec}
            refresh={refreshFocus}
          />
        </div>
      </IfWritable>

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <div className="card p-4">
          <p className="text-xs text-muted">今日专注总时长</p>
          <p className="mt-1 text-4xl font-bold">{fmt(data.todayTotalSec)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-muted">累计专注</p>
          <p className="mt-1 text-4xl font-bold">
            {fmt(data.records.reduce((sum, r) => sum + r.durationSec, 0))}
          </p>
          <p className="mt-1 text-xs text-faint">共 {data.records.length} 次记录</p>
        </div>
      </div>

      {data.perAssignment.length > 0 && (
        <div className="card mb-5 p-4">
          <p className="mb-3 text-sm font-semibold">每项作业的专注时长</p>
          <div className="space-y-2">
            {data.perAssignment.map((p) => (
              <div key={p.assignmentId ?? "none"}>
                <div className="mb-0.5 flex justify-between text-xs">
                  <span className="font-medium">{p.title ?? "未绑定作业"}</span>
                  <span className="text-muted">{fmt(p.totalSec)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.max(4, Math.round((p.totalSec / maxSec) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card overflow-x-auto p-4">
        <p className="mb-3 text-sm font-semibold">历史记录</p>
        {data.records.length === 0 ? (
          <p className="py-4 text-center text-sm text-faint">还没有专注记录</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2 pr-2">开始时间</th>
                <th className="py-2 pr-2">时长</th>
                <th className="py-2 pr-2">绑定作业</th>
                <th className="py-2 pr-2">备注</th>
              </tr>
            </thead>
            <tbody>
              {data.records.map((r) => (
                <tr key={r.id} className="border-t border-line-soft">
                  <td className="py-1.5 pr-2 text-muted">{fmtTime(r.startedAt)}</td>
                  <td className="py-1.5 pr-2 font-medium">{fmt(r.durationSec)}</td>
                  <td className="py-1.5 pr-2">{r.assignmentTitle ?? "未绑定"}</td>
                  <td className="py-1.5 pr-2 text-muted">{r.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

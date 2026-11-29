import { apiFetch } from "@/lib/api";

// 匿名只读返回 `{ <key>: [...], readOnly: true }`，登录态返回裸数组；非 2xx 一律抛出，
// 让调用方区分“空数据”和“请求失败”。
export async function fetchList<T>(path: string, key: string): Promise<T[]> {
  const res = await apiFetch(path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as T[] | Record<string, unknown> | null;
  if (Array.isArray(data)) return data as T[];
  const rows = (data as Record<string, unknown> | null)?.[key];
  return Array.isArray(rows) ? (rows as T[]) : [];
}

export async function fetchObject<T>(path: string): Promise<T> {
  const res = await apiFetch(path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}
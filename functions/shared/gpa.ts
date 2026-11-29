/** 将成绩（百分制数字或等级文本）解析为 0-100 分数；无法解析返回 null */
export function parseGrade(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return value >= 0 && value <= 100 ? value : null;
  }
  const s = String(value).trim();
  if (!s) return null;
  const letterMap: Record<string, number> = {
    "A+": 100,
    "A": 95,
    "A-": 90,
    "优秀": 95,
    "优": 95,
    "B+": 85,
    "B": 82,
    "B-": 78,
    "良好": 82,
    "良": 82,
    "C+": 75,
    "C": 72,
    "C-": 68,
    "中等": 72,
    "中": 72,
    "D+": 64,
    "D": 61,
    "及格": 61,
    "合格": 61,
    "通过": 61,
    "F": 50,
    "不及格": 50,
    "不通过": 50,
  };
  const upper = s.toUpperCase();
  if (upper in letterMap) return letterMap[upper];
  const m = s.match(/\d+(\.\d+)?/);
  if (m) {
    const n = parseFloat(m[0]);
    if (n >= 0 && n <= 100) return n;
  }
  return null;
}

/** 百分制 → 4.0 绩点 */
export function scoreToPoints(score: number): number {
  if (score >= 90) return 4.0;
  if (score >= 85) return 3.7;
  if (score >= 82) return 3.3;
  if (score >= 78) return 3.0;
  if (score >= 75) return 2.7;
  if (score >= 72) return 2.3;
  if (score >= 68) return 2.0;
  if (score >= 64) return 1.7;
  if (score >= 60) return 1.0;
  return 0;
}

export interface GpaRow {
  name: string;
  credits: number;
  grade: number | null;
  status: string;
  semester: string;
}

export interface GpaSummary {
  gpa: number | null;
  weighted: number;
  gradedCredits: number;
  earnedCredits: number;
  plannedCredits: number;
  targetCredits: number;
  completion: number | null;
  rows: (GpaRow & { points: number })[];
}

// 纯函数：Next 形态传入 env 目标学分，Function 形态传默认值，避免在 Edge 运行时读 process.env。
export function computeGpa(rows: GpaRow[], targetCredits = 160): GpaSummary {
  let weighted = 0;
  let gradedCredits = 0;
  let earnedCredits = 0;
  let plannedCredits = 0;
  const out: (GpaRow & { points: number })[] = [];
  for (const r of rows) {
    const credits = Number(r.credits) || 0;
    plannedCredits += credits;
    if (r.status === "completed") earnedCredits += credits;
    if (r.grade !== null && credits > 0) {
      const points = scoreToPoints(r.grade);
      weighted += points * credits;
      gradedCredits += credits;
      out.push({ ...r, credits, points });
    }
  }
  const target = Number(targetCredits) || 160;
  return {
    gpa: gradedCredits > 0 ? weighted / gradedCredits : null,
    weighted,
    gradedCredits,
    earnedCredits,
    plannedCredits,
    targetCredits: target,
    completion: target > 0 ? earnedCredits / target : null,
    rows: out,
  };
}
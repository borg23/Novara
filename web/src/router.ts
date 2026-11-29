/** 解码深链中的单个路径段；畸形百分号编码返回 null，由调用方落到 404。 */
export function decodePathSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}
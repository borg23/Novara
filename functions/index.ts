import { application } from "./app.ts";
import { getUser } from "./auth.mjs";
import type { PlatformIdentity } from "./shared/types.ts";
// @ts-ignore 平台在部署时注入该模块，本地不存在、也不得创建或打包。
import { createDatabaseClient } from "./_qoder/backend.mjs";

const db = createDatabaseClient();

const NO_STORE = { "cache-control": "private, no-store" };

Deno.serve(async (request: Request) => {
  let identity: PlatformIdentity | null;
  try {
    const user = getUser(request);
    identity = user ? { qoderUserId: user.user_id, displayName: user.name.trim() } : null;
  } catch {
    // 上下文格式非法是 403，界面不得据此提示「重新登录」（与 401 未登录区分）。
    return Response.json(
      { error: "身份上下文无效，请刷新页面重试" },
      { status: 403, headers: NO_STORE }
    );
  }
  const handle = application({
    db,
    identity,
    now: () => new Date(),
    newId: () => crypto.randomUUID(),
  });
  return handle(request);
});

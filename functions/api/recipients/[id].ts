import { errorJson, run, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";

interface Context { request: Request; env: Env; params: { id: string }; }
export async function onRequestDelete({ request, env, params }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;
  const id = Number(params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return errorJson("Recipient not found.", 404);
  const result = await run(
    env.DB, "DELETE FROM recipients WHERE id = ? AND user_id = ?", [id, session.user.id],
  );
  if (Number(result.meta?.changes ?? 0) === 0) return errorJson("Recipient not found.", 404);
  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

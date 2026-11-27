interface Env {
  DB: D1Database;
  ARREMATE_DB_API_SECRET: string;
}

type StatementInput = { sql: string; params?: unknown[] };

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "POST" || new URL(request.url).pathname !== "/") {
      return json({ error: "Not found" }, 404);
    }
    if (!env.ARREMATE_DB_API_SECRET || request.headers.get("authorization") !== `Bearer ${env.ARREMATE_DB_API_SECRET}`) {
      return json({ error: "Unauthorized" }, 401);
    }
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 160_000) return json({ error: "Request too large" }, 413);

    try {
      const body = await request.json() as {
        action?: string;
        sql?: string;
        params?: unknown[];
        mode?: string;
        statements?: StatementInput[];
      };
      const valid = (statement: StatementInput) =>
        typeof statement.sql === "string" && statement.sql.length > 0 && statement.sql.length <= 24_000 &&
        Array.isArray(statement.params ?? []) && (statement.params?.length ?? 0) <= 100;

      if (body.action === "query") {
        if (!valid({ sql: body.sql ?? "", params: body.params })) return json({ error: "Invalid query" }, 400);
        const statement = env.DB.prepare(body.sql!).bind(...(body.params ?? []) as (string | number | boolean | null | ArrayBuffer)[]);
        if (body.mode === "all") return json({ result: await statement.all() });
        if (body.mode === "first") return json({ result: await statement.first() });
        if (body.mode === "run") return json({ result: await statement.run() });
        return json({ error: "Invalid query mode" }, 400);
      }

      if (body.action === "batch") {
        if (!Array.isArray(body.statements) || body.statements.length < 1 || body.statements.length > 200 || !body.statements.every(valid)) {
          return json({ error: "Invalid batch" }, 400);
        }
        const statements = body.statements.map(({ sql, params = [] }) => env.DB.prepare(sql).bind(...params as (string | number | boolean | null | ArrayBuffer)[]));
        return json({ result: await env.DB.batch(statements) });
      }

      return json({ error: "Invalid action" }, 400);
    } catch {
      return json({ error: "Database operation failed" }, 500);
    }
  },
};

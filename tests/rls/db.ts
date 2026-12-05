import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

const ROOT = join(__dirname, "..", "..");

export function databaseUrl(): string {
  const url = process.env.RLS_TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "Defina RLS_TEST_DATABASE_URL. Ex.: Supabase local -> postgresql://postgres:postgres@127.0.0.1:54322/postgres",
    );
  }
  return url;
}

export async function connect(): Promise<Client> {
  const client = new Client({ connectionString: databaseUrl() });
  await client.connect();
  return client;
}

/**
 * Prepara o banco: se o esquema do Orbe não existir, aplica (stub do auth, se
 * preciso) + migrações + seed. No Supabase local (`supabase db reset`) já está tudo lá.
 */
export async function ensureSchema(client: Client): Promise<void> {
  const { rows } = await client.query<{ ok: boolean }>(
    "select to_regclass('public.profiles') is not null as ok",
  );
  if (rows[0]?.ok) return;

  const { rows: authRows } = await client.query<{ ok: boolean }>(
    "select to_regprocedure('auth.uid()') is not null as ok",
  );
  if (!authRows[0]?.ok) {
    await client.query(readFileSync(join(ROOT, "tests/rls/auth-stub.sql"), "utf8"));
  }

  const dir = join(ROOT, "supabase/migrations");
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await client.query(readFileSync(join(dir, file), "utf8"));
  }
  await client.query(readFileSync(join(ROOT, "supabase/seed.sql"), "utf8"));
}

/** Contexto de uma transação de teste (sempre desfeita no fim). */
export type Db = {
  /** Executa como o aluno `userId` (papel authenticated + JWT com sub). */
  as<T>(userId: string, fn: () => Promise<T>): Promise<T>;
  /** Executa sem login (papel anon). */
  asAnon<T>(fn: () => Promise<T>): Promise<T>;
  /** Executa como o servidor (service_role, ignora RLS). */
  asService<T>(fn: () => Promise<T>): Promise<T>;
  query<R extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<R[]>;
  /** Roda o SQL e devolve a mensagem de erro (ou null se não falhou). */
  error(sql: string, params?: unknown[]): Promise<string | null>;
  /** Cria um usuário (o gatilho cria o perfil na escola padrão). */
  createUser(id: string): Promise<void>;
};

let savepointSeq = 0;

export async function withTransaction(
  client: Client,
  fn: (db: Db) => Promise<void>,
): Promise<void> {
  await client.query("begin");

  const switchTo = async (role: string, claims: Record<string, unknown> | null) => {
    await client.query(`set local role ${role}`);
    await client.query("select set_config('request.jwt.claims', $1, true)", [
      claims ? JSON.stringify(claims) : "",
    ]);
  };
  const runAs = async <T>(
    role: string,
    claims: Record<string, unknown> | null,
    f: () => Promise<T>,
  ) => {
    await switchTo(role, claims);
    try {
      return await f();
    } finally {
      await client.query("reset role");
      await client.query("select set_config('request.jwt.claims', '', true)");
    }
  };

  const db: Db = {
    as: (userId, f) => runAs("authenticated", { sub: userId, role: "authenticated" }, f),
    asAnon: (f) => runAs("anon", { role: "anon" }, f),
    asService: (f) => runAs("service_role", { role: "service_role" }, f),
    async query(sql, params) {
      const res = await client.query(sql, params);
      return res.rows;
    },
    async error(sql, params) {
      const sp = `sp_${++savepointSeq}`;
      await client.query(`savepoint ${sp}`);
      try {
        await client.query(sql, params);
        await client.query(`release savepoint ${sp}`);
        return null;
      } catch (err) {
        await client.query(`rollback to savepoint ${sp}`);
        return err instanceof Error ? err.message : String(err);
      }
    },
    async createUser(id) {
      await client.query("insert into auth.users (id, email) values ($1, $2)", [
        id,
        `${id.slice(0, 8)}@teste.invalid`,
      ]);
    },
  };

  try {
    await fn(db);
  } finally {
    await client.query("rollback");
  }
}

/**
 * Testes de RLS: provam que um aluno não lê nem escreve dados de outro.
 * Cada teste roda numa transação desfeita no fim (o banco não fica sujo).
 * Rodar: RLS_TEST_DATABASE_URL=... npm run test:rls
 */
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, ensureSchema, withTransaction, type Db } from "./db";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

let client: Client;

beforeAll(async () => {
  client = await connect();
  await ensureSchema(client);
});

afterAll(async () => {
  await client?.end();
});

const test = (name: string, fn: (db: Db) => Promise<void>) =>
  it(name, () => withTransaction(client, fn));

/** Ids dos dados do aluno A, criados em todas as tabelas. */
type Fixture = Record<
  | "conversation"
  | "message"
  | "lesson"
  | "session"
  | "deck"
  | "card"
  | "review"
  | "set"
  | "question"
  | "attempt"
  | "material"
  | "usage",
  string
>;

async function one<T>(rows: Promise<Array<Record<string, unknown>>>, key = "id"): Promise<T> {
  const r = await rows;
  if (!r[0]) throw new Error("insert não devolveu linha");
  return r[0][key] as T;
}

/** Cria os dois alunos e um registro de A em cada tabela. */
async function setup(db: Db): Promise<Fixture> {
  await db.createUser(A);
  await db.createUser(B);

  // Coisas que só o servidor grava (service_role).
  const { lesson, usage } = await db.asService(async () => {
    const school = await one<string>(
      db.query("select school_id from profiles where id = $1", [A]),
      "school_id",
    );
    return {
      lesson: await one<string>(
        db.query(
          `insert into lessons (user_id, school_id, request_hash, request, title, script, verified, model)
           values ($1, $2, repeat('a', 64), 'me explica Bhaskara', 'Bhaskara', '{"steps":[]}', true, 'modelo')
           returning id`,
          [A, school],
        ),
      ),
      usage: String(
        await one<number>(
          db.query(
            `insert into ai_usage (user_id, school_id, feature, model, input_tokens, output_tokens)
             values ($1, $2, 'chat', 'modelo', 10, 20) returning id`,
            [A, school],
          ),
        ),
      ),
    };
  });

  return db.as(A, async () => {
    await db.query("update profiles set display_name = 'Ana', grade = 2 where id = $1", [A]);
    await db.query(
      "insert into consents (kind, version) values ('terms', 'v1'), ('privacy', 'v1')",
    );
    const conversation = await one<string>(
      db.query("insert into conversations (title) values ('Dúvidas') returning id"),
    );
    const message = await one<string>(
      db.query(
        "insert into messages (conversation_id, role, content) values ($1, 'user', 'oi') returning id",
        [conversation],
      ),
    );
    const session = await one<string>(
      db.query("insert into study_sessions (kind, lesson_id) values ('lesson', $1) returning id", [
        lesson,
      ]),
    );
    const deck = await one<string>(
      db.query("insert into decks (title) values ('Funções') returning id"),
    );
    const card = await one<string>(
      db.query(
        "insert into cards (deck_id, front, back) values ($1, 'f(x)?', 'resposta') returning id",
        [deck],
      ),
    );
    await db.query("insert into card_states (card_id) values ($1)", [card]);
    const review = await one<string>(
      db.query("insert into reviews (card_id, rating) values ($1, 'good') returning id", [card]),
    );
    const topic = await one<string>(
      db.query("select id from topics where slug = 'equacao-1-grau'"),
    );
    const set = await one<string>(
      db.query(
        "insert into question_sets (topic, level, topic_id) values ('Equações', 'easy', $1) returning id",
        [topic],
      ),
    );
    const question = await one<string>(
      db.query(
        `insert into questions (set_id, statement, options, correct_index, explanation, topic_id)
         values ($1, '2x = 4. Quanto vale x?', '["1","2","3"]', 1, 'x = 4/2 = 2', $2) returning id`,
        [set, topic],
      ),
    );
    const attempt = await one<string>(
      db.query("insert into attempts (question_id, answer) values ($1, 1) returning id", [
        question,
      ]),
    );
    const material = await one<string>(
      db.query(
        "insert into materials (kind, topic, content) values ('summary', 'Equações', '{}') returning id",
      ),
    );
    return {
      conversation,
      message,
      lesson,
      session,
      deck,
      card,
      review,
      set,
      question,
      attempt,
      material,
      usage,
    };
  });
}

/** Tabelas com dados do aluno e a coluna que identifica a linha do fixture. */
const OWNED: Array<{ table: string; key: keyof Fixture | null; idCol: string }> = [
  { table: "conversations", key: "conversation", idCol: "id" },
  { table: "messages", key: "message", idCol: "id" },
  { table: "lessons", key: "lesson", idCol: "id" },
  { table: "study_sessions", key: "session", idCol: "id" },
  { table: "decks", key: "deck", idCol: "id" },
  { table: "cards", key: "card", idCol: "id" },
  { table: "card_states", key: "card", idCol: "card_id" },
  { table: "reviews", key: "review", idCol: "id" },
  { table: "question_sets", key: "set", idCol: "id" },
  { table: "questions", key: "question", idCol: "id" },
  { table: "attempts", key: "attempt", idCol: "id" },
  { table: "materials", key: "material", idCol: "id" },
  { table: "ai_usage", key: "usage", idCol: "id" },
  { table: "consents", key: null, idCol: "id" },
];

async function count(db: Db, sql: string, params?: unknown[]): Promise<number> {
  const rows = await db.query<{ n: string }>(`select count(*) as n from (${sql}) t`, params);
  return Number(rows[0]?.n ?? 0);
}

describe("estrutura", () => {
  test("toda tabela do esquema public tem RLS ativo", async (db) => {
    const rows = await db.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' and not rowsecurity",
    );
    expect(rows.map((r) => r.tablename)).toEqual([]);
  });

  test("toda tabela de negócio tem school_id NOT NULL", async (db) => {
    const rows = await db.query<{ table_name: string }>(
      `select t.table_name from information_schema.tables t
       where t.table_schema = 'public' and t.table_type = 'BASE TABLE' and t.table_name <> 'schools'
         and not exists (
           select 1 from information_schema.columns c
           where c.table_schema = 'public' and c.table_name = t.table_name
             and c.column_name = 'school_id' and c.is_nullable = 'NO')`,
    );
    expect(rows.map((r) => r.table_name)).toEqual([]);
  });

  test("todas as tabelas do aluno estão cobertas por estes testes", async (db) => {
    const rows = await db.query<{ table_name: string }>(
      `select table_name from information_schema.columns
       where table_schema = 'public' and column_name = 'user_id'
         and table_name in (select tablename from pg_tables where schemaname = 'public')`,
    );
    const covered = new Set(OWNED.map((o) => o.table));
    expect(rows.map((r) => r.table_name).filter((t) => !covered.has(t))).toEqual([]);
  });
});

describe("leitura: um aluno não vê dados de outro", () => {
  test("o dono vê os próprios dados", async (db) => {
    await setup(db);
    await db.as(A, async () => {
      for (const { table } of OWNED) {
        expect(await count(db, `select 1 from ${table}`), table).toBeGreaterThan(0);
      }
      expect(await count(db, "select 1 from profiles")).toBe(1);
      expect(await count(db, "select 1 from topic_mastery")).toBe(1);
    });
  });

  test("outro aluno não vê nada do dono, nem buscando pelo id", async (db) => {
    const fx = await setup(db);
    await db.as(B, async () => {
      for (const { table, key, idCol } of OWNED) {
        expect(await count(db, `select 1 from ${table}`), table).toBe(0);
        if (key) {
          expect(
            await count(db, `select 1 from ${table} where ${idCol}::text = $1`, [fx[key]]),
            table,
          ).toBe(0);
        }
      }
      expect(await count(db, "select 1 from profiles where id = $1", [A])).toBe(0);
      expect(await count(db, "select 1 from topic_mastery")).toBe(0);
    });
  });

  test("sem login (anon) não se lê nada", async (db) => {
    await setup(db);
    await db.asAnon(async () => {
      for (const table of [...OWNED.map((o) => o.table), "profiles", "schools", "topics"]) {
        expect(await count(db, `select 1 from ${table}`), table).toBe(0);
      }
      expect(await count(db, "select 1 from topic_mastery")).toBe(0);
    });
  });

  test("aula não verificada fica invisível até para o dono", async (db) => {
    await setup(db);
    await db.asService(() =>
      db.query("update lessons set verified = false where user_id = $1", [A]),
    );
    await db.as(A, async () => {
      expect(await count(db, "select 1 from lessons")).toBe(0);
    });
  });
});

describe("escrita: um aluno não altera dados de outro", () => {
  test("update e delete nos dados do dono não afetam nenhuma linha", async (db) => {
    await setup(db);
    await db.as(B, async () => {
      for (const { table } of OWNED) {
        const updated = await db.query(
          `update ${table} set school_id = school_id where user_id = $1 returning 1`,
          [A],
        );
        expect(updated.length, `update ${table}`).toBe(0);
        const deleted = await db.query(`delete from ${table} where user_id = $1 returning 1`, [A]);
        expect(deleted.length, `delete ${table}`).toBe(0);
      }
      const profile = await db.query(
        "update profiles set display_name = 'Hacker' where id = $1 returning 1",
        [A],
      );
      expect(profile.length).toBe(0);
    });
    // Confere como "servidor" que nada mudou.
    await db.asService(async () => {
      for (const { table } of OWNED) {
        expect(
          await count(db, `select 1 from ${table} where user_id = $1`, [A]),
          table,
        ).toBeGreaterThan(0);
      }
      const [p] = await db.query<{ display_name: string }>(
        "select display_name from profiles where id = $1",
        [A],
      );
      expect(p?.display_name).toBe("Ana");
    });
  });

  test("não dá para criar dados em nome de outro aluno (user_id alheio)", async (db) => {
    const fx = await setup(db);
    await db.as(B, async () => {
      const attempts: Array<[string, string, unknown[]]> = [
        ["conversations", "insert into conversations (user_id, title) values ($1, 'x')", [A]],
        [
          "messages",
          "insert into messages (conversation_id, user_id, role, content) values ($2, $1, 'user', 'x')",
          [A, fx.conversation],
        ],
        ["study_sessions", "insert into study_sessions (user_id, kind) values ($1, 'chat')", [A]],
        ["decks", "insert into decks (user_id, title) values ($1, 'x')", [A]],
        [
          "cards",
          "insert into cards (deck_id, user_id, front, back) values ($2, $1, 'x', 'y')",
          [A, fx.deck],
        ],
        ["card_states", "insert into card_states (card_id, user_id) values ($2, $1)", [A, fx.card]],
        [
          "reviews",
          "insert into reviews (card_id, user_id, rating) values ($2, $1, 'easy')",
          [A, fx.card],
        ],
        [
          "question_sets",
          "insert into question_sets (user_id, topic, level) values ($1, 'x', 'easy')",
          [A],
        ],
        [
          "questions",
          `insert into questions (set_id, user_id, statement, options, correct_index, explanation) values ($2, $1, 'x', '["a","b"]', 0, 'y')`,
          [A, fx.set],
        ],
        [
          "attempts",
          "insert into attempts (question_id, user_id, answer) values ($2, $1, 0)",
          [A, fx.question],
        ],
        [
          "materials",
          "insert into materials (user_id, kind, topic, content) values ($1, 'summary', 'x', '{}')",
          [A],
        ],
        [
          "consents",
          "insert into consents (user_id, kind, version) values ($1, 'terms', 'v2')",
          [A],
        ],
      ];
      for (const [table, sql, params] of attempts) {
        expect(await db.error(sql, params), table).toMatch(/row-level security/);
      }
    });
  });

  test("não dá para pendurar dados próprios nos dados do outro (FK composta)", async (db) => {
    const fx = await setup(db);
    await db.as(B, async () => {
      const attempts: Array<[string, string, unknown[]]> = [
        [
          "messages",
          "insert into messages (conversation_id, role, content) values ($1, 'user', 'x')",
          [fx.conversation],
        ],
        ["cards", "insert into cards (deck_id, front, back) values ($1, 'x', 'y')", [fx.deck]],
        ["card_states", "insert into card_states (card_id) values ($1)", [fx.card]],
        ["reviews", "insert into reviews (card_id, rating) values ($1, 'easy')", [fx.card]],
        [
          "questions",
          `insert into questions (set_id, statement, options, correct_index, explanation) values ($1, 'x', '["a","b"]', 0, 'y')`,
          [fx.set],
        ],
        ["attempts", "insert into attempts (question_id, answer) values ($1, 1)", [fx.question]],
        [
          "study_sessions",
          "insert into study_sessions (kind, lesson_id) values ('lesson', $1)",
          [fx.lesson],
        ],
      ];
      for (const [table, sql, params] of attempts) {
        expect(await db.error(sql, params), table).toMatch(/foreign key/);
      }
    });
  });

  test("aluno não muda a própria escola nem cria perfil", async (db) => {
    await setup(db);
    await db.as(A, async () => {
      expect(
        await db.error("update profiles set school_id = gen_random_uuid() where id = $1", [A]),
      ).toMatch(/permission denied/);
      expect(
        await db.error(
          "insert into profiles (id, school_id) values (gen_random_uuid(), gen_random_uuid())",
        ),
      ).toMatch(/permission denied|row-level security/);
      const ok = await db.query(
        "update profiles set display_name = 'Aninha', grade = 3 where id = $1 returning 1",
        [A],
      );
      expect(ok.length).toBe(1);
    });
  });
});

describe("regras específicas", () => {
  test("aulas e uso de IA só o servidor grava (aluno não burla o limite)", async (db) => {
    await setup(db);
    await db.as(A, async () => {
      expect(
        await db.error(
          `insert into lessons (user_id, school_id, request_hash, request, title, script, verified, model)
           values ($1, public.current_school_id(), repeat('c', 64), 'x', 'x', '{}', true, 'm')`,
          [A],
        ),
      ).toMatch(/row-level security/);
      expect(
        await db.error(
          "insert into ai_usage (user_id, school_id, feature, model) values ($1, public.current_school_id(), 'chat', 'm')",
          [A],
        ),
      ).toMatch(/row-level security/);
      // Nem o uso da aula por voz (só o agente grava, com a service_role).
      expect(
        await db.error(
          "insert into ai_usage (user_id, school_id, feature, model, audio_seconds) values ($1, public.current_school_id(), 'call', 'm', 0)",
          [A],
        ),
      ).toMatch(/row-level security/);
      expect((await db.query("delete from ai_usage returning 1")).length).toBe(0);
      expect((await db.query("update ai_usage set output_tokens = 0 returning 1")).length).toBe(0);
    });
  });

  test("aluno só cria material como rascunho e não se autopublica", async (db) => {
    await setup(db);
    await db.as(A, async () => {
      expect(
        await db.error(
          "insert into materials (kind, topic, content, status) values ('summary', 'x', '{}', 'published')",
        ),
      ).toMatch(/row-level security/);
      expect((await db.query("update materials set status = 'published' returning 1")).length).toBe(
        0,
      );
    });
  });

  test("consentimento é histórico: o aluno não edita nem apaga", async (db) => {
    await setup(db);
    await db.as(A, async () => {
      expect((await db.query("update consents set version = 'v0' returning 1")).length).toBe(0);
      expect((await db.query("delete from consents returning 1")).length).toBe(0);
    });
  });

  test("acerto da questão é calculado pelo banco, não pelo aluno", async (db) => {
    const fx = await setup(db);
    await db.as(A, async () => {
      const [wrong] = await db.query<{ is_correct: boolean }>(
        "insert into attempts (question_id, answer, is_correct) values ($1, 0, true) returning is_correct",
        [fx.question],
      );
      expect(wrong?.is_correct).toBe(false);
      const [right] = await db.query<{ is_correct: boolean }>(
        "insert into attempts (question_id, answer) values ($1, 1) returning is_correct",
        [fx.question],
      );
      expect(right?.is_correct).toBe(true);
    });
  });

  test("trilha: aluno lê os tópicos mas não edita", async (db) => {
    await setup(db);
    await db.as(A, async () => {
      expect(await count(db, "select 1 from topics")).toBe(9);
      expect(
        await db.error(
          "insert into topics (school_id, slug, title) values (public.current_school_id(), 'novo', 'Novo')",
        ),
      ).toMatch(/row-level security/);
      expect((await db.query("update topics set title = 'x' returning 1")).length).toBe(0);
    });
  });

  test("catálogo de aulas: aluno lê só o publicado da escola e não grava", async (db) => {
    await setup(db);
    await db.asService(async () => {
      const school = await one<string>(
        db.query("select school_id from profiles where id = $1", [A]),
        "school_id",
      );
      const other = await one<string>(
        db.query("insert into schools (name, slug) values ('Outra', 'outra') returning id"),
      );
      for (const [schoolId, slug, status] of [
        [school, "publicada", "published"],
        [school, "rascunho", "draft"],
        [other, "de-outra-escola", "published"],
      ] as const) {
        await db.query(
          `insert into catalog_lessons (school_id, slug, track, grade, title, script, status, model)
           values ($1, $2, 'algebra', 1, 'Aula', '{"steps":[]}', $3, 'modelo')`,
          [schoolId, slug, status],
        );
      }
    });
    await db.as(A, async () => {
      const rows = await db.query<{ slug: string }>("select slug from catalog_lessons");
      expect(rows.map((r) => r.slug)).toEqual(["publicada"]);
      expect(
        await db.error(
          `insert into catalog_lessons (school_id, slug, track, grade, title, script, model)
           values (public.current_school_id(), 'minha', 'algebra', 1, 'x', '{}', 'm')`,
        ),
      ).toMatch(/row-level security/);
      expect((await db.query("update catalog_lessons set title = 'x' returning 1")).length).toBe(0);
      expect((await db.query("delete from catalog_lessons returning 1")).length).toBe(0);
    });
    await db.asAnon(async () => {
      expect(await count(db, "select 1 from catalog_lessons")).toBe(0);
    });
  });

  test("excluir a conta apaga todos os dados do aluno (LGPD)", async (db) => {
    await setup(db);
    await db.query("delete from auth.users where id = $1", [A]);
    for (const { table } of OWNED.filter((o) => o.table !== "ai_usage")) {
      expect(await count(db, `select 1 from ${table} where user_id = $1`, [A]), table).toBe(0);
    }
    // Uso de IA fica anônimo (user_id nulo) para a conta de custos.
    expect(await count(db, "select 1 from ai_usage where user_id = $1", [A])).toBe(0);
    expect(await count(db, "select 1 from profiles where id = $1", [A])).toBe(0);
  });
});

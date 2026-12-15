import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const sistema = req.nextUrl.searchParams.get("sistema");
  const conds: string[] = ["k.situacao != 'INATIVO'"];
  const params: unknown[] = [];

  if (sistema && sistema !== "TODOS") {
    if (sistema === "INFRA") {
      conds.push("k.sistema_id IS NULL");
    } else {
      conds.push("s.sigla = ?");
      params.push(sistema);
    }
  }

  const artigos = await query(
    `SELECT k.*, s.sigla AS sistema_sigla, s.nome AS sistema_nome,
            m.nome AS modulo_nome, u.nome AS autor_nome
     FROM base_conhecimento k
     LEFT JOIN sistemas s ON s.id = k.sistema_id
     LEFT JOIN modulos m ON m.id = k.modulo_id
     LEFT JOIN usuarios u ON u.id = k.autor_id
     WHERE ${conds.join(" AND ")}
     ORDER BY k.atualizado_em DESC`,
    params
  );

  return NextResponse.json({ artigos });
}

const createSchema = z.object({
  sistema_id: z.number().int().positive().nullable().optional(),
  modulo_id: z.number().int().positive().nullable().optional(),
  categoria: z.string().min(2).max(80).default("PROCEDIMENTO"),
  titulo: z.string().min(3).max(220),
  resumo: z.string().max(400).nullable().optional(),
  problema: z.string().max(4000).nullable().optional(),
  mensagem_erro: z.string().max(2000).nullable().optional(),
  causa: z.string().max(3000).nullable().optional(),
  solucao: z.string().min(3).max(8000),
  passo_a_passo: z.string().max(8000).nullable().optional(),
  comandos_sql: z.string().max(8000).nullable().optional(),
  sql_destrutivo: z.boolean().default(false),
  versoes_compativeis: z.string().max(120).nullable().optional(),
  situacao: z.enum(["PUBLICADO", "RASCUNHO", "INATIVO"]).default("PUBLICADO"),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }
  const d = parsed.data;
  const destructiveDetected =
    d.sql_destrutivo ||
    Boolean(d.comandos_sql && /\b(DELETE|UPDATE|DROP|TRUNCATE|ALTER)\b/i.test(d.comandos_sql));

  const res = await execute(
    `INSERT INTO base_conhecimento
      (sistema_id, modulo_id, categoria, titulo, resumo, problema, mensagem_erro,
       causa, solucao, passo_a_passo, comandos_sql, sql_destrutivo, versoes_compativeis,
       autor_id, situacao)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.sistema_id || null,
      d.modulo_id || null,
      d.categoria,
      d.titulo.trim(),
      d.resumo || null,
      d.problema || null,
      d.mensagem_erro || null,
      d.causa || null,
      d.solucao.trim(),
      d.passo_a_passo || null,
      d.comandos_sql || null,
      destructiveDetected ? 1 : 0,
      d.versoes_compativeis || null,
      auth.user.id,
      d.situacao,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "INCLUSAO",
    entidade: "BASE_CONHECIMENTO",
    registroId: res.insertId,
    valorNovo: d.titulo.trim(),
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await execute("UPDATE base_conhecimento SET situacao = 'INATIVO' WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}


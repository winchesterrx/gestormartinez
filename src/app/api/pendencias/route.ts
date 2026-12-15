import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const status = req.nextUrl.searchParams.get("status");
  const sistema = req.nextUrl.searchParams.get("sistema");
  const conds: string[] = [];
  const params: unknown[] = [];

  if (status && status !== "TODOS") {
    conds.push("p.status = ?");
    params.push(status);
  }
  if (sistema && sistema !== "TODOS") {
    conds.push("s.sigla = ?");
    params.push(sistema);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";

  const pendencias = await query(
    `SELECT p.*, e.nome AS cliente_nome, s.sigla AS sistema_sigla, s.nome AS sistema_nome,
            m.nome AS modulo_nome, t.nome AS responsavel_nome
     FROM pendencias p
     LEFT JOIN clientes c ON c.id = p.cliente_id
     LEFT JOIN entidades e ON e.id = c.entidade_id
     LEFT JOIN sistemas s ON s.id = p.sistema_id
     LEFT JOIN modulos m ON m.id = p.modulo_id
     LEFT JOIN tecnicos t ON t.id = p.responsavel_id
     ${where}
     ORDER BY FIELD(p.prioridade,'URGENTE','ALTA','NORMAL','BAIXA'), p.prazo ASC, p.data_abertura DESC`,
    params
  );

  return NextResponse.json({ pendencias });
}

const createSchema = z.object({
  cliente_id: z.number().int().positive().nullable().optional(),
  sistema_id: z.number().int().positive().nullable().optional(),
  modulo_id: z.number().int().positive().nullable().optional(),
  categoria: z.string().max(60).default("SUPORTE"),
  titulo: z.string().min(3).max(200),
  descricao: z.string().max(4000).nullable().optional(),
  prioridade: z.enum(["BAIXA", "NORMAL", "ALTA", "URGENTE"]).default("NORMAL"),
  responsavel_id: z.number().int().positive().nullable().optional(),
  prazo: z.string().nullable().optional(),
  status: z
    .enum([
      "ABERTA", "EM_ANALISE", "EM_ANDAMENTO", "AGUARDANDO_CLIENTE",
      "AGUARDANDO_PROGRAMACAO", "AGUARDANDO_VALIDACAO", "CONCLUIDA", "CANCELADA",
    ])
    .default("ABERTA"),
  numero_chamado: z.string().max(60).nullable().optional(),
  observacoes: z.string().max(2000).nullable().optional(),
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
  const res = await execute(
    `INSERT INTO pendencias
      (cliente_id, sistema_id, modulo_id, categoria, titulo, descricao, prioridade,
       responsavel_id, prazo, status, numero_chamado, observacoes, criado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.cliente_id || null,
      d.sistema_id || null,
      d.modulo_id || null,
      d.categoria,
      d.titulo.trim(),
      d.descricao || null,
      d.prioridade,
      d.responsavel_id || null,
      d.prazo || null,
      d.status,
      d.numero_chamado || null,
      d.observacoes || null,
      auth.user.id,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "INCLUSAO",
    entidade: "PENDENCIAS",
    registroId: res.insertId,
    valorNovo: d.titulo.trim(),
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });

  const fields: string[] = [];
  const params: unknown[] = [];

  for (const col of [
    "titulo", "descricao", "prioridade", "responsavel_id",
    "prazo", "status", "numero_chamado", "observacoes", "categoria",
  ]) {
    if (body[col] !== undefined) {
      fields.push(`${col} = ?`);
      params.push(body[col] === "" ? null : body[col]);
    }
  }
  if (body.status === "CONCLUIDA") {
    fields.push("data_conclusao = NOW()");
  }

  if (fields.length > 0) {
    params.push(id);
    await execute(`UPDATE pendencias SET ${fields.join(", ")} WHERE id = ?`, params);
    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "ALTERACAO",
      entidade: "PENDENCIAS",
      registroId: id,
      campo: body.status ? "status" : "dados",
      valorNovo: body.status || "Atualizado",
    });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await execute("DELETE FROM pendencias WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}


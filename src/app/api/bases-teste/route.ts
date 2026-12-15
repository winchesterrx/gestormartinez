import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const bases = await query(`
    SELECT b.*, s.sigla AS sistema_sigla, s.nome AS sistema_nome,
           e.nome AS cliente_referencia_nome, t.nome AS responsavel_nome
    FROM bases_teste b
    JOIN sistemas s ON s.id = b.sistema_id
    LEFT JOIN clientes c ON c.id = b.cliente_referencia_id
    LEFT JOIN entidades e ON e.id = c.entidade_id
    LEFT JOIN tecnicos t ON t.id = b.responsavel_id
    ORDER BY s.ordem ASC, b.nome ASC
  `);

  return NextResponse.json({ bases });
}

const createSchema = z.object({
  nome: z.string().min(2).max(160),
  sistema_id: z.number().int().positive(),
  cliente_referencia_id: z.number().int().positive().nullable().optional(),
  versao_sistema: z.string().max(60).nullable().optional(),
  versao_firebird: z.enum(["5.0", "3.0", "2.5", "NAO_INFORMADO", "A_VERIFICAR"]).default("5.0"),
  ambiente: z.string().max(120).nullable().optional(),
  data_ultima_restauracao: z.string().nullable().optional(),
  data_ultima_atualizacao: z.string().nullable().optional(),
  responsavel_id: z.number().int().positive().nullable().optional(),
  intervalo_dias: z.number().int().min(1).max(365).default(30),
  prazo_revisao: z.string().nullable().optional(),
  observacoes: z.string().max(2000).nullable().optional(),
  situacao: z
    .enum(["ATUALIZADA", "DESATUALIZADA", "A_VERIFICAR", "EM_MANUTENCAO", "INATIVA"])
    .default("ATUALIZADA"),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const d = parsed.data;
  const res = await execute(
    `INSERT INTO bases_teste
      (nome, sistema_id, cliente_referencia_id, versao_sistema, versao_firebird, ambiente,
       data_ultima_restauracao, data_ultima_atualizacao, responsavel_id, intervalo_dias,
       prazo_revisao, observacoes, situacao)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.nome.trim(),
      d.sistema_id,
      d.cliente_referencia_id || null,
      d.versao_sistema || null,
      d.versao_firebird,
      d.ambiente || null,
      d.data_ultima_restauracao || null,
      d.data_ultima_atualizacao || null,
      d.responsavel_id || null,
      d.intervalo_dias,
      d.prazo_revisao || null,
      d.observacoes || null,
      d.situacao,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "INCLUSAO",
    entidade: "BASES_TESTE",
    registroId: res.insertId,
    valorNovo: d.nome.trim(),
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
    "nome", "versao_sistema", "versao_firebird", "ambiente",
    "data_ultima_restauracao", "data_ultima_atualizacao",
    "responsavel_id", "intervalo_dias", "prazo_revisao", "observacoes", "situacao",
  ]) {
    if (body[col] !== undefined) {
      fields.push(`${col} = ?`);
      params.push(body[col] === "" ? null : body[col]);
    }
  }
  if (fields.length > 0) {
    params.push(id);
    await execute(`UPDATE bases_teste SET ${fields.join(", ")} WHERE id = ?`, params);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await execute("DELETE FROM bases_teste WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}


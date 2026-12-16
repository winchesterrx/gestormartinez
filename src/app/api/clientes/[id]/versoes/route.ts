import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, queryOne, withTransaction, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const clienteId = Number(id);

  const versoes = await query(
    `SELECT * FROM clientes_versoes
     WHERE cliente_id = ?
     ORDER BY data_atualizacao DESC, id DESC`,
    [clienteId]
  );

  return NextResponse.json({ versoes });
}

const createSchema = z.object({
  versao_anterior: z.string().max(60).optional().nullable(),
  versao_nova: z.string().min(1, "Informe a nova versão").max(60),
  versao_firebird: z
    .enum(["5.0", "3.0", "2.5", "NAO_INFORMADO", "A_VERIFICAR"])
    .optional()
    .nullable(),
  tecnico_nome: z.string().max(140).optional(),
  observacoes: z.string().max(3000).optional().nullable(),
  data_atualizacao: z.string().min(8),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const clienteId = Number(id);

  const cli = await queryOne<{
    id: number;
    versao_sistema: string | null;
    versao_firebird: string;
    entidade_nome: string;
    sistema_sigla: string;
  }>(
    `SELECT c.id, c.versao_sistema, c.versao_firebird, e.nome AS entidade_nome, s.sigla AS sistema_sigla
     FROM clientes c
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     WHERE c.id = ?`,
    [clienteId]
  );
  if (!cli) {
    return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados de versão inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const verAnterior = d.versao_anterior?.trim() || cli.versao_sistema || "Não informada";
  const verNova = d.versao_nova.trim();
  const tecNome = d.tecnico_nome?.trim() || auth.user.nome;

  const insertId = await withTransaction(async (conn) => {
    const [res] = await conn.execute(
      `INSERT INTO clientes_versoes
        (cliente_id, versao_anterior, versao_nova, versao_firebird, tecnico_nome, usuario_id, observacoes, data_atualizacao)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        clienteId,
        verAnterior,
        verNova,
        d.versao_firebird || cli.versao_firebird,
        tecNome,
        auth.user.id,
        d.observacoes || null,
        d.data_atualizacao,
      ]
    );

    if (d.versao_firebird) {
      await conn.execute(
        `UPDATE clientes
         SET versao_sistema = ?, versao_firebird = ?, data_ultima_revisao = NOW(), atualizado_por = ?, versao = versao + 1
         WHERE id = ?`,
        [verNova, d.versao_firebird, auth.user.id, clienteId]
      );
    } else {
      await conn.execute(
        `UPDATE clientes
         SET versao_sistema = ?, data_ultima_revisao = NOW(), atualizado_por = ?, versao = versao + 1
         WHERE id = ?`,
        [verNova, auth.user.id, clienteId]
      );
    }

    return (res as { insertId: number }).insertId;
  });

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "ATUALIZACAO_VERSAO",
    entidade: "CLIENTES_VERSOES",
    registroId: clienteId,
    clienteNome: cli.entidade_nome,
    sistemaSigla: cli.sistema_sigla,
    campo: "versao_sistema",
    valorAnterior: verAnterior,
    valorNovo: `${verNova}${d.observacoes ? ` (${d.observacoes.slice(0, 120)})` : ""}`,
  });

  return NextResponse.json({ ok: true, id: insertId }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const versaoId = Number(req.nextUrl.searchParams.get("versaoId"));
  if (!versaoId) return NextResponse.json({ error: "versaoId obrigatório." }, { status: 400 });
  await execute("DELETE FROM clientes_versoes WHERE id = ?", [versaoId]);
  return NextResponse.json({ ok: true });
}

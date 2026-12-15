import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, queryOne, withTransaction } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";
import { STATUS_MODULO_LABELS } from "@/lib/utils";

const batchSchema = z.object({
  alteracoes: z
    .array(
      z.object({
        modulo_id: z.number().int().positive(),
        status: z.enum(["UTILIZA", "NAO_UTILIZA", "A_VERIFICAR", "NAO_SE_APLICA"]),
        observacao: z.string().max(255).optional().nullable(),
      })
    )
    .min(1),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const clienteId = Number(id);

  const body = await req.json();
  const parsed = batchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const cli = await queryOne<{
    id: number;
    entidade_nome: string;
    sistema_sigla: string;
  }>(
    `SELECT c.id, e.nome AS entidade_nome, s.sigla AS sistema_sigla
     FROM clientes c
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     WHERE c.id = ?`,
    [clienteId]
  );

  if (!cli) {
    return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 });
  }

  const currentRows = await query<{
    modulo_id: number;
    modulo_nome: string;
    status: string;
  }>(
    `SELECT m.id AS modulo_id, m.nome AS modulo_nome, COALESCE(cm.status, 'A_VERIFICAR') AS status
     FROM modulos m
     LEFT JOIN clientes_modulos cm ON cm.modulo_id = m.id AND cm.cliente_id = ?`,
    [clienteId]
  );
  const currentMap = new Map(currentRows.map((r) => [r.modulo_id, r]));

  await withTransaction(async (conn) => {
    for (const alt of parsed.data.alteracoes) {
      await conn.execute(
        `INSERT INTO clientes_modulos (cliente_id, modulo_id, status, observacao, validado_em, validado_por)
         VALUES (?, ?, ?, ?, NOW(), ?)
         ON DUPLICATE KEY UPDATE
           status = VALUES(status),
           observacao = COALESCE(VALUES(observacao), observacao),
           validado_em = NOW(),
           validado_por = VALUES(validado_por)`,
        [clienteId, alt.modulo_id, alt.status, alt.observacao ?? null, auth.user.id]
      );
    }
    await conn.execute(
      "UPDATE clientes SET atualizado_por = ?, versao = versao + 1 WHERE id = ?",
      [auth.user.id, clienteId]
    );
  });

  for (const alt of parsed.data.alteracoes) {
    const prev = currentMap.get(alt.modulo_id);
    if (!prev || prev.status !== alt.status) {
      await logAudit({
        usuarioId: auth.user.id,
        usuarioNome: auth.user.nome,
        operacao: "ALTERACAO_MODULO",
        entidade: "CLIENTES_MODULOS",
        registroId: clienteId,
        clienteNome: cli.entidade_nome,
        sistemaSigla: cli.sistema_sigla,
        campo: prev?.modulo_nome || `Módulo #${alt.modulo_id}`,
        valorAnterior: prev ? STATUS_MODULO_LABELS[prev.status] || prev.status : "Não definido",
        valorNovo: STATUS_MODULO_LABELS[alt.status] || alt.status,
      });
    }
  }

  return NextResponse.json({ ok: true });
}


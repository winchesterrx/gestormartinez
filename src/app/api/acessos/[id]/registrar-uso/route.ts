import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { queryOne } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("consultar_credenciais");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const acessoId = Number(id);

  let campo = "Dados de acesso";
  let operacao = "COPIA_ACESSO";
  try {
    const body = await req.json();
    if (body?.campo) campo = String(body.campo).slice(0, 80);
    if (body?.operacao) operacao = String(body.operacao).slice(0, 50);
  } catch {
    // opcional
  }

  const row = await queryOne<{
    id: number;
    descricao: string;
    tipo: string;
    entidade_nome: string;
    sistema_sigla: string;
  }>(
    `SELECT a.id, a.descricao, a.tipo, e.nome AS entidade_nome, s.sigla AS sistema_sigla
     FROM acessos a
     JOIN clientes c ON c.id = a.cliente_id
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     WHERE a.id = ?`,
    [acessoId]
  );

  if (!row) {
    return NextResponse.json({ error: "Acesso não encontrado." }, { status: 404 });
  }

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao,
    entidade: "ACESSOS",
    registroId: row.id,
    clienteNome: row.entidade_nome,
    sistemaSigla: row.sistema_sigla,
    campo: `${row.tipo} — ${row.descricao}`,
    valorNovo: `Consultou/copiou: ${campo}`,
  });

  return NextResponse.json({ ok: true });
}

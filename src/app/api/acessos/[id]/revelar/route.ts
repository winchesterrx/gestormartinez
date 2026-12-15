import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { queryOne } from "@/lib/db/pool";
import { decryptSecret } from "@/lib/security/crypto";
import { logAudit } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("revelar_credenciais");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const acessoId = Number(id);

  let acao = "REVELACAO_CREDENCIAL";
  try {
    const body = await req.json();
    if (body?.acao === "COPIA") acao = "COPIA_CREDENCIAL";
  } catch {
    // body opcional
  }

  const row = await queryOne<{
    id: number;
    descricao: string;
    credencial_criptografada: string | null;
    entidade_nome: string;
    sistema_sigla: string;
  }>(
    `SELECT a.id, a.descricao, a.credencial_criptografada,
            e.nome AS entidade_nome, s.sigla AS sistema_sigla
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
  if (!row.credencial_criptografada) {
    return NextResponse.json(
      { error: "Nenhuma credencial cadastrada para este acesso." },
      { status: 404 }
    );
  }

  const credencial = decryptSecret(row.credencial_criptografada);

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: acao,
    entidade: "ACESSOS",
    registroId: row.id,
    clienteNome: row.entidade_nome,
    sistemaSigla: row.sistema_sigla,
    campo: row.descricao,
    valorNovo: "Acesso autorizado registrado (conteúdo omitido por segurança)",
  });

  return NextResponse.json({ credencial });
}


import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { query } from "@/lib/db/pool";

export async function GET(req: NextRequest) {
  const auth = await requireAuth("consultar_credenciais");
  if (auth.error) return auth.error;

  const sistema = req.nextUrl.searchParams.get("sistema");
  const status = req.nextUrl.searchParams.get("status");

  const conds: string[] = ["a.situacao = 'ATIVO'"];
  const params: unknown[] = [];

  if (sistema) {
    conds.push("s.sigla = ?");
    params.push(sistema.toUpperCase());
  }
  if (status) {
    conds.push("a.status_validacao = ?");
    params.push(status);
  }

  const acessos = await query(
    `SELECT a.id, a.cliente_id, c.entidade_id, e.nome AS cliente_nome, e.uf AS cliente_uf,
            s.sigla AS sistema_sigla, s.nome AS sistema_nome,
            a.descricao, a.tipo, a.categoria_link, a.nome_servidor,
            a.ip_interno, a.ip_externo, a.porta, a.host, a.id_remoto, a.usuario_acesso,
            (a.credencial_criptografada IS NOT NULL AND a.credencial_criptografada != '') AS tem_credencial,
            a.url, a.observacoes, a.status_validacao, a.validado_em, a.atualizado_em
     FROM acessos a
     JOIN clientes c ON c.id = a.cliente_id
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     WHERE ${conds.join(" AND ")}
     ORDER BY e.nome ASC, s.ordem ASC, a.id ASC`,
    params
  );

  return NextResponse.json({ acessos });
}


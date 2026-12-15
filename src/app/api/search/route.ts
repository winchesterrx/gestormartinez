import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { query } from "@/lib/db/pool";
import { normalizeText } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const qRaw = req.nextUrl.searchParams.get("q") || "";
  const qNorm = normalizeText(qRaw);
  if (qNorm.length < 2) {
    return NextResponse.json({ clientes: [], artigos: [], pendencias: [] });
  }

  const likeNorm = `%${qNorm}%`;
  const likeRaw = `%${qRaw.trim()}%`;

  const [clientes, artigos, pendencias] = await Promise.all([
    query(
      `SELECT c.id, e.nome AS entidade_nome, e.uf, s.sigla AS sistema_sigla, s.nome AS sistema_nome,
              c.tipo_aplicacao, c.hospedagem, c.versao_firebird, c.situacao
       FROM clientes c
       JOIN entidades e ON e.id = c.entidade_id
       JOIN sistemas s ON s.id = c.sistema_id
       WHERE e.nome_normalizado LIKE ? OR e.nome LIKE ?
       ORDER BY e.nome ASC
       LIMIT 15`,
      [likeNorm, likeRaw]
    ),
    query(
      `SELECT k.id, k.titulo, k.categoria, s.sigla AS sistema_sigla
       FROM base_conhecimento k
       LEFT JOIN sistemas s ON s.id = k.sistema_id
       WHERE k.situacao = 'PUBLICADO'
         AND (k.titulo LIKE ? OR k.resumo LIKE ? OR k.problema LIKE ?)
       ORDER BY k.atualizado_em DESC
       LIMIT 10`,
      [likeRaw, likeRaw, likeRaw]
    ),
    query(
      `SELECT p.id, p.titulo, p.status, p.prioridade, e.nome AS cliente_nome, s.sigla AS sistema_sigla
       FROM pendencias p
       LEFT JOIN clientes c ON c.id = p.cliente_id
       LEFT JOIN entidades e ON e.id = c.entidade_id
       LEFT JOIN sistemas s ON s.id = p.sistema_id
       WHERE p.titulo LIKE ? OR p.numero_chamado LIKE ?
       ORDER BY p.data_abertura DESC
       LIMIT 10`,
      [likeRaw, likeRaw]
    ),
  ]);

  return NextResponse.json({ clientes, artigos, pendencias });
}


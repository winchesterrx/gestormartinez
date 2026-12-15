import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { query } from "@/lib/db/pool";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const entidades = await query(
    `SELECT e.id, e.nome, e.uf, e.codigo_ibge, e.tipo, e.situacao,
            GROUP_CONCAT(s.sigla ORDER BY s.ordem SEPARATOR ', ') AS sistemas_vinculados
     FROM entidades e
     LEFT JOIN clientes c ON c.entidade_id = e.id AND c.situacao = 'ATIVO'
     LEFT JOIN sistemas s ON s.id = c.sistema_id
     GROUP BY e.id
     ORDER BY e.nome ASC`
  );

  return NextResponse.json({ entidades });
}


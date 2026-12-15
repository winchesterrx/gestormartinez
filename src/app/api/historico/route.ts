import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { query } from "@/lib/db/pool";

export async function GET(req: NextRequest) {
  const auth = await requireAuth("consultar_auditoria");
  if (auth.error) return auth.error;

  const entidade = req.nextUrl.searchParams.get("entidade");
  const sistema = req.nextUrl.searchParams.get("sistema");
  const usuario = req.nextUrl.searchParams.get("usuario");

  const conds: string[] = [];
  const params: unknown[] = [];

  if (entidade && entidade !== "TODOS") {
    conds.push("entidade = ?");
    params.push(entidade);
  }
  if (sistema && sistema !== "TODOS") {
    conds.push("sistema_sigla = ?");
    params.push(sistema);
  }
  if (usuario) {
    conds.push("usuario_nome LIKE ?");
    params.push(`%${usuario.trim()}%`);
  }

  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const registros = await query(
    `SELECT id, usuario_nome, operacao, entidade, registro_id, cliente_nome,
            sistema_sigla, campo, valor_anterior, valor_novo, origem, criado_em
     FROM historico
     ${where}
     ORDER BY criado_em DESC
     LIMIT 300`,
    params
  );

  return NextResponse.json({ registros });
}


import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { query } from "@/lib/db/pool";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const sistemas = await query(
    "SELECT id, sigla, nome, nome_completo, descricao, icone, cor, ordem FROM sistemas WHERE ativo = 1 ORDER BY ordem ASC"
  );
  const modulos = await query(
    "SELECT id, sistema_id, nome, nome_curto, descricao, grupo, ordem, ativo FROM modulos ORDER BY sistema_id ASC, ordem ASC, id ASC"
  );

  return NextResponse.json({ sistemas, modulos });
}


import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { isValidHttpUrl } from "@/lib/utils";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const atalhos = await query(
    "SELECT * FROM atalhos WHERE ativo = 1 ORDER BY ordem ASC, id ASC"
  );
  return NextResponse.json({ atalhos });
}

const schema = z.object({
  titulo: z.string().min(2).max(140),
  descricao: z.string().max(255).nullable().optional(),
  url: z.string().min(4).max(500),
  icone: z.string().max(40).default("external-link"),
  categoria: z.string().max(60).default("GERAL"),
  ordem: z.number().int().default(10),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth("gerenciar_usuarios");
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados do atalho inválidos." }, { status: 400 });
  }
  const d = parsed.data;
  if (!isValidHttpUrl(d.url)) {
    return NextResponse.json({ error: "URL inválida. Use http:// ou https://" }, { status: 400 });
  }
  if (/state=|code_challenge=|nonce=/i.test(d.url)) {
    return NextResponse.json(
      { error: "Não utilize URLs temporárias de autenticação OpenID Connect. Informe o endereço permanente." },
      { status: 400 }
    );
  }

  const res = await execute(
    "INSERT INTO atalhos (titulo, descricao, url, icone, categoria, ordem) VALUES (?, ?, ?, ?, ?, ?)",
    [d.titulo.trim(), d.descricao || null, d.url.trim(), d.icone, d.categoria, d.ordem]
  );
  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth("gerenciar_usuarios");
  if (auth.error) return auth.error;

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await execute("DELETE FROM atalhos WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}


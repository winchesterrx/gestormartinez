import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

function parsePassos(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((s) => String(s).trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const rows = await query<{
    id: number;
    titulo: string;
    categoria: "AVISO" | "ORIENTACAO";
    conteudo: string | null;
    passos_json: string | null;
    imagem_url: string | null;
    tipo: "INFO" | "ALERTA" | "URGENTE" | "SUCESSO";
    fixado: number;
    ativo: number;
    autor_nome: string;
    criado_em: string;
  }>(
    `SELECT id, titulo, categoria, conteudo, passos_json, imagem_url, tipo, fixado, ativo, autor_nome, criado_em
     FROM avisos
     WHERE ativo = 1
     ORDER BY fixado DESC, criado_em DESC
     LIMIT 30`
  );

  const avisos = rows.map((r) => ({
    ...r,
    categoria: r.categoria || "AVISO",
    passos: parsePassos(r.passos_json),
  }));

  return NextResponse.json({ avisos });
}

const createAvisoSchema = z.object({
  titulo: z.string().min(2, "Informe o título").max(180),
  categoria: z.enum(["AVISO", "ORIENTACAO"]).default("AVISO"),
  conteudo: z.string().max(4000).optional().nullable(),
  passos: z.array(z.string().max(1000)).max(50).optional().default([]),
  imagem_url: z.string().max(2_500_000).optional().nullable(),
  tipo: z.enum(["INFO", "ALERTA", "URGENTE", "SUCESSO"]).default("INFO"),
  fixado: z.boolean().default(false),
});

function validateImageUrl(url?: string | null): boolean {
  if (!url || url.trim() === "") return true;
  const val = url.trim();
  return (
    /^https?:\/\//i.test(val) ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val)
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && auth.user.perfil !== "LIDER") {
    return NextResponse.json(
      { error: "Apenas Administradores ou Líderes podem publicar avisos e orientações." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const parsed = createAvisoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (!validateImageUrl(d.imagem_url)) {
    return NextResponse.json(
      { error: "Imagem inválida. Use uma URL http(s) ou envie PNG, JPG, WEBP ou GIF." },
      { status: 400 }
    );
  }

  const cleanPassos = (d.passos || []).map((s) => s.trim()).filter(Boolean);

  const res = await execute(
    `INSERT INTO avisos (titulo, categoria, conteudo, passos_json, imagem_url, tipo, fixado, autor_id, autor_nome)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.titulo.trim(),
      d.categoria,
      d.conteudo?.trim() || null,
      cleanPassos.length > 0 ? JSON.stringify(cleanPassos) : null,
      d.imagem_url?.trim() || null,
      d.tipo,
      d.fixado ? 1 : 0,
      auth.user.id,
      auth.user.nome,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: d.categoria === "ORIENTACAO" ? "PUBLICACAO_ORIENTACAO" : "PUBLICACAO_AVISO",
    entidade: "AVISOS",
    registroId: res.insertId,
    valorNovo: `${d.titulo.trim()}${cleanPassos.length ? ` (${cleanPassos.length} passos)` : ""}`,
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && auth.user.perfil !== "LIDER") {
    return NextResponse.json(
      { error: "Sem permissão para editar avisos ou orientações." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });

  const parsed = createAvisoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (!validateImageUrl(d.imagem_url)) {
    return NextResponse.json({ error: "Imagem inválida." }, { status: 400 });
  }

  const cleanPassos = (d.passos || []).map((s) => s.trim()).filter(Boolean);

  await execute(
    `UPDATE avisos
     SET titulo = ?, categoria = ?, conteudo = ?, passos_json = ?, imagem_url = ?, tipo = ?, fixado = ?
     WHERE id = ?`,
    [
      d.titulo.trim(),
      d.categoria,
      d.conteudo?.trim() || null,
      cleanPassos.length > 0 ? JSON.stringify(cleanPassos) : null,
      d.imagem_url?.trim() || null,
      d.tipo,
      d.fixado ? 1 : 0,
      id,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "ALTERACAO_AVISO",
    entidade: "AVISOS",
    registroId: id,
    valorNovo: d.titulo.trim(),
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && auth.user.perfil !== "LIDER") {
    return NextResponse.json(
      { error: "Sem permissão para remover avisos." },
      { status: 403 }
    );
  }

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });

  await execute("UPDATE avisos SET ativo = 0 WHERE id = ?", [id]);

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "REMOCAO_AVISO",
    entidade: "AVISOS",
    registroId: id,
  });

  return NextResponse.json({ ok: true });
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const avisos = await query(
    `SELECT id, titulo, conteudo, imagem_url, tipo, fixado, ativo, autor_nome, criado_em
     FROM avisos
     WHERE ativo = 1
     ORDER BY fixado DESC, criado_em DESC
     LIMIT 30`
  );

  return NextResponse.json({ avisos });
}

const createAvisoSchema = z.object({
  titulo: z.string().min(2, "Informe o título do aviso").max(180),
  conteudo: z.string().max(4000).optional().nullable(),
  imagem_url: z.string().max(2_500_000).optional().nullable(), // URL ou data:image/... até ~1.8MB
  tipo: z.enum(["INFO", "ALERTA", "URGENTE", "SUCESSO"]).default("INFO"),
  fixado: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && auth.user.perfil !== "LIDER") {
    return NextResponse.json(
      { error: "Apenas Administradores ou Líderes podem publicar avisos no dashboard." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const parsed = createAvisoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados do aviso inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (d.imagem_url && d.imagem_url.trim() !== "") {
    const val = d.imagem_url.trim();
    const valid =
      /^https?:\/\//i.test(val) ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val);
    if (!valid) {
      return NextResponse.json(
        { error: "Imagem inválida. Use uma URL http(s) ou envie PNG, JPG, WEBP ou GIF." },
        { status: 400 }
      );
    }
  }

  const res = await execute(
    `INSERT INTO avisos (titulo, conteudo, imagem_url, tipo, fixado, autor_id, autor_nome)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      d.titulo.trim(),
      d.conteudo?.trim() || null,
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
    operacao: "PUBLICACAO_AVISO",
    entidade: "AVISOS",
    registroId: res.insertId,
    valorNovo: d.titulo.trim(),
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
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

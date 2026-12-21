import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { query, queryOne, execute } from "@/lib/db/pool";
import { notifyTecnicos } from "@/lib/notifications";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const pendId = Number(id);

  const eventos = await query(
    `SELECT id, pendencia_id, usuario_nome, tipo, mensagem, criado_em
     FROM pendencias_timeline
     WHERE pendencia_id = ?
     ORDER BY criado_em DESC, id DESC`,
    [pendId]
  );

  return NextResponse.json({ eventos });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const pendId = Number(id);
  const body = await req.json();
  const mensagem = String(body.mensagem || "").trim();
  if (!mensagem) {
    return NextResponse.json({ error: "Escreva um comentário ou atualização." }, { status: 400 });
  }

  const pend = await queryOne<{
    id: number;
    titulo: string;
    responsavel_id: number | null;
    participantes_json: string | null;
  }>("SELECT id, titulo, responsavel_id, participantes_json FROM pendencias WHERE id = ?", [
    pendId,
  ]);
  if (!pend) {
    return NextResponse.json({ error: "Pendência não encontrada." }, { status: 404 });
  }

  const res = await execute(
    `INSERT INTO pendencias_timeline (pendencia_id, usuario_id, usuario_nome, tipo, mensagem)
     VALUES (?, ?, ?, 'COMENTARIO', ?)`,
    [pendId, auth.user.id, auth.user.nome, mensagem.slice(0, 2000)]
  );

  // Notifica os demais técnicos vinculados à pendência
  const tecIds: number[] = [];
  if (pend.responsavel_id) tecIds.push(pend.responsavel_id);
  if (pend.participantes_json) {
    try {
      const arr = JSON.parse(pend.participantes_json) as { id: number }[];
      for (const p of arr) tecIds.push(p.id);
    } catch {
      // ignora
    }
  }

  await notifyTecnicos({
    tecnicoIds: tecIds,
    excludeUsuarioId: auth.user.id,
    tipo: "PENDENCIA_ATUALIZADA",
    titulo: `Novo comentário em: ${pend.titulo}`,
    mensagem: `${auth.user.nome}: "${mensagem.slice(0, 140)}"`,
    referenciaId: pendId,
    targetView: "agenda",
    criadoPorNome: auth.user.nome,
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

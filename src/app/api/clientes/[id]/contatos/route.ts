import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

const contatoSchema = z.object({
  nome: z.string().min(2).max(140),
  cargo: z.string().max(100).optional().nullable(),
  setor: z.string().max(100).optional().nullable(),
  telefone: z.string().max(40).optional().nullable(),
  whatsapp: z.string().max(40).optional().nullable(),
  email: z.string().max(160).optional().nullable(),
  observacoes: z.string().max(1000).optional().nullable(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const clienteId = Number(id);
  const body = await req.json();
  const parsed = contatoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados do contato inválidos." }, { status: 400 });
  }
  const d = parsed.data;
  const res = await execute(
    `INSERT INTO contatos (cliente_id, nome, cargo, setor, telefone, whatsapp, email, observacoes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clienteId,
      d.nome.trim(),
      d.cargo || null,
      d.setor || null,
      d.telefone || null,
      d.whatsapp || null,
      d.email || null,
      d.observacoes || null,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "INCLUSAO",
    entidade: "CONTATOS",
    registroId: clienteId,
    valorNovo: d.nome.trim(),
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const contatoId = Number(req.nextUrl.searchParams.get("contatoId"));
  if (!contatoId) {
    return NextResponse.json({ error: "contatoId obrigatório." }, { status: 400 });
  }
  await execute("DELETE FROM contatos WHERE id = ?", [contatoId]);
  return NextResponse.json({ ok: true });
}


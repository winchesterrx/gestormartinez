import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

const ramalSchema = z.object({
  nome: z.string().min(1, "Informe o nome").max(120),
  setor: z.string().min(1, "Informe o setor/grupo").max(100),
  ramal: z.string().min(1, "Informe o número do ramal").max(40),
  grupo_posicao: z.enum(["TOPO", "SETOR", "RODAPE"]).default("SETOR"),
  ordem: z.number().int().min(0).max(999).default(0),
  observacao: z.string().max(200).nullable().optional(),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const ramais = await query<{
    id: number;
    nome: string;
    setor: string;
    ramal: string;
    grupo_posicao: "TOPO" | "SETOR" | "RODAPE";
    ordem: number;
    observacao: string | null;
  }>(`
    SELECT id, nome, setor, ramal, grupo_posicao, ordem, observacao
    FROM ramais
    ORDER BY
      FIELD(grupo_posicao, 'TOPO', 'SETOR', 'RODAPE'),
      ordem ASC,
      setor ASC,
      nome ASC
  `);

  return NextResponse.json({ ramais });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && !auth.user.permissoes.gerenciar_usuarios) {
    return NextResponse.json(
      { error: "Apenas administradores podem gerenciar ramais." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const parsed = ramalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados do ramal inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const res = await execute(
    `INSERT INTO ramais (nome, setor, ramal, grupo_posicao, ordem, observacao)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [d.nome.trim(), d.setor.trim(), d.ramal.trim(), d.grupo_posicao, d.ordem, d.observacao || null]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "INCLUSAO_RAMAL",
    entidade: "RAMAIS",
    registroId: res.insertId,
    valorNovo: `${d.nome.trim()} — ${d.setor.trim()} (Ramal ${d.ramal.trim()})`,
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && !auth.user.permissoes.gerenciar_usuarios) {
    return NextResponse.json(
      { error: "Apenas administradores podem gerenciar ramais." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });

  const parsed = ramalSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const fields: string[] = [];
  const params: unknown[] = [];
  const d = parsed.data;

  if (d.nome !== undefined) {
    fields.push("nome = ?");
    params.push(d.nome.trim());
  }
  if (d.setor !== undefined) {
    fields.push("setor = ?");
    params.push(d.setor.trim());
  }
  if (d.ramal !== undefined) {
    fields.push("ramal = ?");
    params.push(d.ramal.trim());
  }
  if (d.grupo_posicao !== undefined) {
    fields.push("grupo_posicao = ?");
    params.push(d.grupo_posicao);
  }
  if (d.ordem !== undefined) {
    fields.push("ordem = ?");
    params.push(d.ordem);
  }
  if (d.observacao !== undefined) {
    fields.push("observacao = ?");
    params.push(d.observacao || null);
  }

  if (fields.length > 0) {
    params.push(id);
    await execute(`UPDATE ramais SET ${fields.join(", ")} WHERE id = ?`, params);
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && !auth.user.permissoes.gerenciar_usuarios) {
    return NextResponse.json(
      { error: "Apenas administradores podem excluir ramais." },
      { status: 403 }
    );
  }

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });

  await execute("DELETE FROM ramais WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}

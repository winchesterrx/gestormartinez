import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const rows = await query<{
    id: number;
    cliente_id: number;
    cliente_nome: string;
    cliente_uf: string;
    sistema_sigla: string;
    titulo: string;
    objetivo: string;
    data_saida: string;
    data_retorno: string | null;
    horario_saida: string | null;
    veiculo: string | null;
    equipe_json: string;
    orientacoes: string | null;
    status: string;
    criado_por_nome: string;
    criado_em: string;
  }>(`
    SELECT v.*, e.nome AS cliente_nome, e.uf AS cliente_uf, s.sigla AS sistema_sigla
    FROM viagens v
    JOIN clientes c ON c.id = v.cliente_id
    JOIN entidades e ON e.id = c.entidade_id
    JOIN sistemas s ON s.id = c.sistema_id
    WHERE v.status != 'CANCELADA'
    ORDER BY v.data_saida ASC, v.id DESC
  `);

  const viagens = rows.map((r) => {
    let equipe: { id: number; nome: string }[] = [];
    try {
      equipe = JSON.parse(r.equipe_json || "[]");
    } catch {
      equipe = [];
    }
    return { ...r, equipe };
  });

  return NextResponse.json({ viagens });
}

const viagemSchema = z.object({
  cliente_id: z.number().int().positive("Selecione o cliente/município"),
  titulo: z.string().min(2, "Informe um título para a viagem").max(180),
  objetivo: z.string().max(120).default("VISITA_PRESENCIAL"),
  data_saida: z.string().min(8, "Informe a data de saída"),
  data_retorno: z.string().nullable().optional(),
  horario_saida: z.string().max(20).nullable().optional(),
  veiculo: z.string().max(120).nullable().optional(),
  equipe: z
    .array(z.object({ id: z.number().int().positive(), nome: z.string().min(1) }))
    .min(1, "Selecione pelo menos 1 membro da equipe para a viagem"),
  orientacoes: z.string().max(4000).nullable().optional(),
  status: z.enum(["AGENDADA", "EM_ANDAMENTO", "CONCLUIDA", "CANCELADA"]).default("AGENDADA"),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && auth.user.perfil !== "LIDER") {
    return NextResponse.json(
      { error: "Apenas o Líder ou Administrador pode agendar viagens da equipe." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const parsed = viagemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados da viagem inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const res = await execute(
    `INSERT INTO viagens
      (cliente_id, titulo, objetivo, data_saida, data_retorno, horario_saida,
       veiculo, equipe_json, orientacoes, status, criado_por, criado_por_nome)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.cliente_id,
      d.titulo.trim(),
      d.objetivo,
      d.data_saida,
      d.data_retorno || null,
      d.horario_saida || null,
      d.veiculo || null,
      JSON.stringify(d.equipe),
      d.orientacoes || null,
      d.status,
      auth.user.id,
      auth.user.nome,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "AGENDAMENTO_VIAGEM",
    entidade: "VIAGENS",
    registroId: res.insertId,
    valorNovo: `${d.titulo.trim()} (${d.data_saida}) — Equipe: ${d.equipe.map((m) => m.nome).join(", ")}`,
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && auth.user.perfil !== "LIDER") {
    return NextResponse.json(
      { error: "Apenas o Líder ou Administrador pode alterar viagens." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });

  const fields: string[] = [];
  const params: unknown[] = [];

  for (const col of [
    "cliente_id", "titulo", "objetivo", "data_saida", "data_retorno",
    "horario_saida", "veiculo", "orientacoes", "status",
  ]) {
    if (body[col] !== undefined) {
      fields.push(`${col} = ?`);
      params.push(body[col] === "" ? null : body[col]);
    }
  }
  if (Array.isArray(body.equipe)) {
    fields.push("equipe_json = ?");
    params.push(JSON.stringify(body.equipe));
  }

  if (fields.length > 0) {
    params.push(id);
    await execute(`UPDATE viagens SET ${fields.join(", ")} WHERE id = ?`, params);
    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "ALTERACAO_VIAGEM",
      entidade: "VIAGENS",
      registroId: id,
      valorNovo: body.titulo || body.status || "Viagem atualizada",
    });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && auth.user.perfil !== "LIDER") {
    return NextResponse.json(
      { error: "Apenas o Líder ou Administrador pode cancelar viagens." },
      { status: 403 }
    );
  }

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await execute("DELETE FROM viagens WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}

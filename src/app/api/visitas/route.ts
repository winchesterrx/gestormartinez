import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const visitas = await query(`
    SELECT v.*, e.nome AS cliente_nome, s.sigla AS sistema_sigla, t.nome AS tecnico_nome
    FROM visitas_treinamentos v
    JOIN clientes c ON c.id = v.cliente_id
    JOIN entidades e ON e.id = c.entidade_id
    LEFT JOIN sistemas s ON s.id = COALESCE(v.sistema_id, c.sistema_id)
    LEFT JOIN tecnicos t ON t.id = v.tecnico_id
    ORDER BY v.data_atividade DESC, v.id DESC
  `);

  return NextResponse.json({ visitas });
}

const createSchema = z.object({
  cliente_id: z.number().int().positive(),
  sistema_id: z.number().int().positive().nullable().optional(),
  tecnico_id: z.number().int().positive().nullable().optional(),
  tipo_atividade: z
    .enum(["VISITA_TECNICA", "TREINAMENTO", "IMPLANTACAO", "ACOMPANHAMENTO", "SUPORTE_LOCAL", "REUNIAO"])
    .default("VISITA_TECNICA"),
  modalidade: z.enum(["PRESENCIAL", "REMOTO", "HIBRIDO"]).default("PRESENCIAL"),
  data_atividade: z.string().min(8),
  modulos_envolvidos: z.string().max(255).nullable().optional(),
  descricao: z.string().min(3).max(4000),
  participantes: z.string().max(1000).nullable().optional(),
  orientacoes: z.string().max(3000).nullable().optional(),
  pendencias_identificadas: z.string().max(2000).nullable().optional(),
  necessita_retorno: z.boolean().default(false),
  proximo_acompanhamento: z.string().nullable().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }
  const d = parsed.data;
  const res = await execute(
    `INSERT INTO visitas_treinamentos
      (cliente_id, sistema_id, tecnico_id, tipo_atividade, modalidade, data_atividade,
       modulos_envolvidos, descricao, participantes, orientacoes, pendencias_identificadas,
       necessita_retorno, proximo_acompanhamento)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.cliente_id,
      d.sistema_id || null,
      d.tecnico_id || auth.user.tecnicoId || null,
      d.tipo_atividade,
      d.modalidade,
      d.data_atividade,
      d.modulos_envolvidos || null,
      d.descricao.trim(),
      d.participantes || null,
      d.orientacoes || null,
      d.pendencias_identificadas || null,
      d.necessita_retorno ? 1 : 0,
      d.proximo_acompanhamento || null,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "INCLUSAO",
    entidade: "VISITAS_TREINAMENTOS",
    registroId: res.insertId,
    valorNovo: `${d.tipo_atividade} (${d.data_atividade})`,
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });

  const fields: string[] = [];
  const params: unknown[] = [];
  for (const col of [
    "cliente_id", "tecnico_id", "tipo_atividade", "modalidade",
    "data_atividade", "modulos_envolvidos", "descricao",
    "participantes", "orientacoes", "pendencias_identificadas",
    "necessita_retorno", "proximo_acompanhamento",
  ]) {
    if (body[col] !== undefined) {
      fields.push(`${col} = ?`);
      if (col === "necessita_retorno") {
        params.push(body[col] ? 1 : 0);
      } else {
        params.push(body[col] === "" ? null : body[col]);
      }
    }
  }

  if (fields.length > 0) {
    params.push(id);
    await execute(`UPDATE visitas_treinamentos SET ${fields.join(", ")} WHERE id = ?`, params);
    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "ALTERACAO",
      entidade: "VISITAS_TREINAMENTOS",
      registroId: id,
      valorNovo: body.data_atividade ? `Data: ${body.data_atividade}` : "Visita atualizada",
    });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await execute("DELETE FROM visitas_treinamentos WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}


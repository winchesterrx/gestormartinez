import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const tecnicos = await query(`
    SELECT
      t.*,
      (SELECT COUNT(*) FROM clientes c WHERE c.tecnico_responsavel_id = t.id AND c.situacao = 'ATIVO') AS total_clientes,
      (SELECT COUNT(*) FROM pendencias p WHERE p.responsavel_id = t.id AND p.status NOT IN ('CONCLUIDA','CANCELADA')) AS pendencias_abertas,
      (SELECT COUNT(*) FROM pendencias p WHERE p.responsavel_id = t.id AND p.status = 'CONCLUIDA') AS pendencias_concluidas,
      (SELECT COUNT(*) FROM visitas_treinamentos v WHERE v.tecnico_id = t.id) AS total_visitas
    FROM tecnicos t
    ORDER BY t.situacao ASC, t.nome ASC
  `);

  return NextResponse.json({ tecnicos });
}

const createTecSchema = z.object({
  nome: z.string().min(2).max(140),
  email: z.string().email().optional().or(z.literal("")).nullable(),
  telefone: z.string().max(40).optional().nullable(),
  cargo: z.string().max(100).optional().nullable(),
  especialidades: z.string().max(1000).optional().nullable(),
  sistemas_atendidos: z.string().max(100).optional().nullable(),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth("gerenciar_usuarios");
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createTecSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados do técnico inválidos." }, { status: 400 });
  }
  const d = parsed.data;
  const res = await execute(
    `INSERT INTO tecnicos (nome, email, telefone, cargo, especialidades, sistemas_atendidos)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      d.nome.trim(),
      d.email || null,
      d.telefone || null,
      d.cargo || "Técnico de Suporte",
      d.especialidades || null,
      d.sistemas_atendidos || "SIS, SIE, SAS, SBB",
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "INCLUSAO",
    entidade: "TECNICOS",
    registroId: res.insertId,
    valorNovo: d.nome.trim(),
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}


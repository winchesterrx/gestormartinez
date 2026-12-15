import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { queryOne, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

const createModuloSchema = z.object({
  sistema_sigla: z.enum(["SIS", "SIE", "SAS", "SBB"]),
  nome: z.string().min(2).max(120),
  nome_curto: z.string().max(50).optional().nullable(),
  descricao: z.string().max(255).optional().nullable(),
  grupo: z.string().max(60).optional().nullable(),
  ordem: z.number().int().min(1).max(999).default(50),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth("gerenciar_modulos");
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createModuloSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  // Restrição explícita: não recriar SISWEB como módulo na Saúde
  if (d.sistema_sigla === "SIS" && d.nome.trim().toUpperCase() === "SISWEB") {
    return NextResponse.json(
      { error: "SISWEB representa o tipo de aplicação (Web) e não deve ser cadastrado como módulo." },
      { status: 400 }
    );
  }

  const sys = await queryOne<{ id: number }>(
    "SELECT id FROM sistemas WHERE sigla = ?",
    [d.sistema_sigla]
  );
  if (!sys) return NextResponse.json({ error: "Sistema inválido." }, { status: 404 });

  const res = await execute(
    `INSERT INTO modulos (sistema_id, nome, nome_curto, descricao, grupo, ordem)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      sys.id,
      d.nome.trim(),
      d.nome_curto?.trim() || d.nome.trim().slice(0, 24),
      d.descricao || null,
      d.grupo || "Geral",
      d.ordem,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "INCLUSAO_MODULO",
    entidade: "MODULOS",
    registroId: res.insertId,
    sistemaSigla: d.sistema_sigla,
    valorNovo: d.nome.trim(),
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}


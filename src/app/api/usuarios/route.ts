import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { hashPassword } from "@/lib/security/crypto";
import { defaultPermissionsForRole } from "@/lib/security/permissions";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireAuth("gerenciar_usuarios");
  if (auth.error) return auth.error;

  const usuarios = await query(`
    SELECT u.id, u.tecnico_id, t.nome AS tecnico_nome, u.nome, u.login, u.email,
           u.perfil, u.permissoes_json, u.situacao, u.ultimo_acesso, u.criado_em
    FROM usuarios u
    LEFT JOIN tecnicos t ON t.id = u.tecnico_id
    ORDER BY u.nome ASC
  `);

  return NextResponse.json({ usuarios });
}

const createUserSchema = z.object({
  tecnico_id: z.number().int().positive().nullable().optional(),
  nome: z.string().min(2).max(140),
  login: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/, "Login inválido"),
  email: z.string().email().optional().or(z.literal("")).nullable(),
  senha: z.string().min(8, "A senha deve ter no mínimo 8 caracteres"),
  perfil: z.enum(["ADMIN", "LIDER", "TECNICO", "CONSULTA"]),
  permissoes: z.record(z.string(), z.boolean()).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth("gerenciar_usuarios");
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const loginClean = d.login.trim().toLowerCase();
  const perms = { ...defaultPermissionsForRole(d.perfil), ...(d.permissoes || {}) };

  try {
    const res = await execute(
      `INSERT INTO usuarios (tecnico_id, nome, login, email, senha_hash, perfil, permissoes_json, situacao)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ATIVO')`,
      [
        d.tecnico_id || null,
        d.nome.trim(),
        loginClean,
        d.email || null,
        hashPassword(d.senha),
        d.perfil,
        JSON.stringify(perms),
      ]
    );

    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "INCLUSAO_USUARIO",
      entidade: "USUARIOS",
      registroId: res.insertId,
      valorNovo: `${d.nome.trim()} (${loginClean} - ${d.perfil})`,
    });

    return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "ER_DUP_ENTRY") {
      return NextResponse.json({ error: "Este login já está em uso." }, { status: 409 });
    }
    throw err;
  }
}


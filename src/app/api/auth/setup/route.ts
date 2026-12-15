import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { queryOne, execute } from "@/lib/db/pool";
import { hashPassword } from "@/lib/security/crypto";
import { setSessionCookie } from "@/lib/security/auth";
import { defaultPermissionsForRole } from "@/lib/security/permissions";
import { logAudit } from "@/lib/audit";

const setupSchema = z.object({
  nome: z.string().min(3, "Informe o nome completo").max(140),
  login: z
    .string()
    .min(3, "Login deve ter ao menos 3 caracteres")
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/, "Login deve conter apenas letras, números, ponto, hífen ou sublinhado"),
  email: z.string().email("E-mail inválido").optional().or(z.literal("")),
  senha: z.string().min(8, "A senha deve ter no mínimo 8 caracteres"),
});

export async function POST(req: NextRequest) {
  try {
    const existing = await queryOne<{ total: number }>(
      "SELECT COUNT(*) AS total FROM usuarios"
    );
    if (existing && Number(existing.total) > 0) {
      return NextResponse.json(
        { error: "A configuração inicial já foi concluída. Faça login normalmente." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = setupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Dados inválidos" },
        { status: 400 }
      );
    }

    const { nome, login, email, senha } = parsed.data;
    const loginClean = login.trim().toLowerCase();

    // Tenta vincular ao técnico existente (ex: Abner Fontes) ou cria registro de técnico
    let tecnico = await queryOne<{ id: number }>(
      "SELECT id FROM tecnicos WHERE LOWER(nome) = LOWER(?)",
      [nome.trim()]
    );
    if (!tecnico) {
      const resTec = await execute(
        "INSERT INTO tecnicos (nome, email, cargo, sistemas_atendidos) VALUES (?, ?, ?, ?)",
        [nome.trim(), email || null, "Líder do Setor / Administrador", "SIS, SIE, SAS, SBB"]
      );
      tecnico = { id: resTec.insertId };
    }

    const senhaHash = hashPassword(senha);
    const permissoes = defaultPermissionsForRole("ADMIN");

    const resUser = await execute(
      `INSERT INTO usuarios (tecnico_id, nome, login, email, senha_hash, perfil, permissoes_json, situacao, ultimo_acesso)
       VALUES (?, ?, ?, ?, ?, 'ADMIN', ?, 'ATIVO', NOW())`,
      [
        tecnico.id,
        nome.trim(),
        loginClean,
        email || null,
        senhaHash,
        JSON.stringify(permissoes),
      ]
    );

    await setSessionCookie({
      id: resUser.insertId,
      login: loginClean,
      nome: nome.trim(),
      perfil: "ADMIN",
      tecnicoId: tecnico.id,
    });

    await logAudit({
      usuarioId: resUser.insertId,
      usuarioNome: nome.trim(),
      operacao: "CONFIGURACAO_INICIAL",
      entidade: "USUARIOS",
      registroId: resUser.insertId,
      campo: "perfil",
      valorNovo: "ADMIN",
    });

    return NextResponse.json({ ok: true, id: resUser.insertId });
  } catch (err) {
    console.error("[AUTH SETUP]", err);
    return NextResponse.json(
      { error: "Erro ao criar conta administrativa inicial." },
      { status: 500 }
    );
  }
}


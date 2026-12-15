import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { queryOne, execute } from "@/lib/db/pool";
import { verifyPassword } from "@/lib/security/crypto";
import { setSessionCookie } from "@/lib/security/auth";
import { Perfil } from "@/lib/security/permissions";
import { logAudit } from "@/lib/audit";

const loginSchema = z.object({
  login: z.string().min(1, "Informe o usuário"),
  senha: z.string().min(1, "Informe a senha"),
});

interface DbLoginUser {
  id: number;
  tecnico_id: number | null;
  nome: string;
  login: string;
  senha_hash: string;
  perfil: Perfil;
  situacao: "ATIVO" | "INATIVO" | "BLOQUEADO";
  tentativas_login: number;
  bloqueado_ate: Date | null;
}

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Credenciais inválidas." },
        { status: 400 }
      );
    }

    const loginClean = parsed.data.login.trim().toLowerCase();
    const user = await queryOne<DbLoginUser>(
      `SELECT id, tecnico_id, nome, login, senha_hash, perfil, situacao, tentativas_login, bloqueado_ate
       FROM usuarios WHERE LOWER(login) = ?`,
      [loginClean]
    );

    if (!user) {
      await logAudit({
        usuarioNome: loginClean,
        operacao: "LOGIN_FALHA",
        entidade: "AUTENTICACAO",
        valorNovo: "Usuário não encontrado",
      });
      return NextResponse.json(
        { error: "Usuário ou senha inválidos." },
        { status: 401 }
      );
    }

    if (user.situacao === "INATIVO") {
      return NextResponse.json(
        { error: "Esta conta está inativa. Procure o administrador." },
        { status: 403 }
      );
    }

    if (user.situacao === "BLOQUEADO") {
      return NextResponse.json(
        { error: "Esta conta está bloqueada. Procure o administrador." },
        { status: 403 }
      );
    }

    if (user.bloqueado_ate && new Date(user.bloqueado_ate) > new Date()) {
      return NextResponse.json(
        {
          error: `Conta temporariamente bloqueada por excesso de tentativas. Aguarde alguns minutos.`,
        },
        { status: 429 }
      );
    }

    const valid = verifyPassword(parsed.data.senha, user.senha_hash);
    if (!valid) {
      const nextAttempts = (user.tentativas_login || 0) + 1;
      if (nextAttempts >= MAX_ATTEMPTS) {
        await execute(
          `UPDATE usuarios SET tentativas_login = ?, bloqueado_ate = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE id = ?`,
          [nextAttempts, LOCK_MINUTES, user.id]
        );
      } else {
        await execute(
          `UPDATE usuarios SET tentativas_login = ? WHERE id = ?`,
          [nextAttempts, user.id]
        );
      }

      await logAudit({
        usuarioId: user.id,
        usuarioNome: user.nome,
        operacao: "LOGIN_FALHA",
        entidade: "AUTENTICACAO",
        registroId: user.id,
        valorNovo: `Tentativa ${nextAttempts}/${MAX_ATTEMPTS}`,
      });

      return NextResponse.json(
        { error: "Usuário ou senha inválidos." },
        { status: 401 }
      );
    }

    await execute(
      `UPDATE usuarios SET tentativas_login = 0, bloqueado_ate = NULL, ultimo_acesso = NOW() WHERE id = ?`,
      [user.id]
    );

    await setSessionCookie({
      id: user.id,
      login: user.login,
      nome: user.nome,
      perfil: user.perfil,
      tecnicoId: user.tecnico_id,
    });

    await logAudit({
      usuarioId: user.id,
      usuarioNome: user.nome,
      operacao: "LOGIN_SUCESSO",
      entidade: "AUTENTICACAO",
      registroId: user.id,
    });

    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        nome: user.nome,
        login: user.login,
        perfil: user.perfil,
      },
    });
  } catch (err) {
    console.error("[AUTH LOGIN]", err);
    return NextResponse.json(
      { error: "Erro interno ao autenticar." },
      { status: 500 }
    );
  }
}


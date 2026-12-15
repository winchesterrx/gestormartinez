import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db/pool";
import { verifySession, signSession } from "@/lib/security/crypto";
import {
  Perfil,
  Permissoes,
  resolvePermissions,
} from "@/lib/security/permissions";

export const SESSION_COOKIE_NAME = "cm_session";
const SESSION_DURATION_MS = 1000 * 60 * 60 * 12; // 12 horas

export interface AuthenticatedUser {
  id: number;
  tecnicoId: number | null;
  nome: string;
  login: string;
  email: string | null;
  perfil: Perfil;
  permissoes: Permissoes;
  situacao: string;
}

interface DbUserRow {
  id: number;
  tecnico_id: number | null;
  nome: string;
  login: string;
  email: string | null;
  perfil: Perfil;
  permissoes_json: string | Partial<Permissoes> | null;
  situacao: string;
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = verifySession(token);
  if (!payload) return null;

  const row = await queryOne<DbUserRow>(
    `SELECT id, tecnico_id, nome, login, email, perfil, permissoes_json, situacao
     FROM usuarios WHERE id = ?`,
    [payload.uid]
  );

  if (!row || row.situacao !== "ATIVO") return null;

  return {
    id: row.id,
    tecnicoId: row.tecnico_id,
    nome: row.nome,
    login: row.login,
    email: row.email,
    perfil: row.perfil,
    permissoes: resolvePermissions(row.perfil, row.permissoes_json),
    situacao: row.situacao,
  };
}

export async function setSessionCookie(user: {
  id: number;
  login: string;
  nome: string;
  perfil: Perfil;
  tecnicoId: number | null;
}) {
  const token = signSession({
    uid: user.id,
    login: user.login,
    nome: user.nome,
    perfil: user.perfil,
    tecnicoId: user.tecnicoId,
    exp: Date.now() + SESSION_DURATION_MS,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_DURATION_MS / 1000),
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function requireAuth(
  permission?: keyof Permissoes
): Promise<
  | { user: AuthenticatedUser; error?: undefined }
  | { user?: undefined; error: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Sessão expirada ou não autenticada." },
        { status: 401 }
      ),
    };
  }
  if (permission && !user.permissoes[permission]) {
    return {
      error: NextResponse.json(
        { error: "Você não possui permissão para realizar esta operação." },
        { status: 403 }
      ),
    };
  }
  return { user };
}


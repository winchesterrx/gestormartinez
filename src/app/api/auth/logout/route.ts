import { NextResponse } from "next/server";
import { clearSessionCookie, getCurrentUser } from "@/lib/security/auth";
import { logAudit } from "@/lib/audit";

export async function POST() {
  const user = await getCurrentUser();
  if (user) {
    await logAudit({
      usuarioId: user.id,
      usuarioNome: user.nome,
      operacao: "LOGOUT",
      entidade: "AUTENTICACAO",
      registroId: user.id,
    });
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}


import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { queryOne, execute } from "@/lib/db/pool";
import { hashPassword, verifyPassword } from "@/lib/security/crypto";
import { logAudit } from "@/lib/audit";

const schema = z.object({
  senhaAtual: z.string().min(1),
  novaSenha: z.string().min(8, "A nova senha deve ter no mínimo 8 caracteres"),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos" },
      { status: 400 }
    );
  }

  const row = await queryOne<{ senha_hash: string }>(
    "SELECT senha_hash FROM usuarios WHERE id = ?",
    [auth.user.id]
  );
  if (!row || !verifyPassword(parsed.data.senhaAtual, row.senha_hash)) {
    return NextResponse.json(
      { error: "A senha atual está incorreta." },
      { status: 400 }
    );
  }

  await execute("UPDATE usuarios SET senha_hash = ? WHERE id = ?", [
    hashPassword(parsed.data.novaSenha),
    auth.user.id,
  ]);

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "ALTERACAO_SENHA",
    entidade: "USUARIOS",
    registroId: auth.user.id,
  });

  return NextResponse.json({ ok: true });
}


import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { execute } from "@/lib/db/pool";
import { hashPassword } from "@/lib/security/crypto";
import { logAudit } from "@/lib/audit";

const patchUserSchema = z.object({
  nome: z.string().min(2).max(140).optional(),
  email: z.string().email().optional().or(z.literal("")).nullable(),
  perfil: z.enum(["ADMIN", "LIDER", "TECNICO", "CONSULTA"]).optional(),
  situacao: z.enum(["ATIVO", "INATIVO", "BLOQUEADO"]).optional(),
  permissoes: z.record(z.string(), z.boolean()).optional(),
  nova_senha: z.string().min(8).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("gerenciar_usuarios");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const userId = Number(id);
  const body = await req.json();
  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const fields: string[] = [];
  const params: unknown[] = [];

  if (d.nome !== undefined) {
    fields.push("nome = ?");
    params.push(d.nome.trim());
  }
  if (d.email !== undefined) {
    fields.push("email = ?");
    params.push(d.email || null);
  }
  if (d.perfil !== undefined) {
    fields.push("perfil = ?");
    params.push(d.perfil);
  }
  if (d.situacao !== undefined) {
    fields.push("situacao = ?");
    params.push(d.situacao);
    if (d.situacao === "ATIVO") {
      fields.push("tentativas_login = 0, bloqueado_ate = NULL");
    }
  }
  if (d.permissoes !== undefined) {
    fields.push("permissoes_json = ?");
    params.push(JSON.stringify(d.permissoes));
  }
  if (d.nova_senha) {
    fields.push("senha_hash = ?");
    params.push(hashPassword(d.nova_senha));
    fields.push("tentativas_login = 0, bloqueado_ate = NULL");
  }

  if (fields.length > 0) {
    params.push(userId);
    await execute(`UPDATE usuarios SET ${fields.join(", ")} WHERE id = ?`, params);
  }

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: d.nova_senha ? "REDEFINICAO_SENHA" : "ALTERACAO_USUARIO",
    entidade: "USUARIOS",
    registroId: userId,
    valorNovo: d.nova_senha
      ? "Senha redefinida pelo administrador (tentativas zeradas)"
      : d.situacao
        ? `Situação: ${d.situacao}`
        : "Cadastro/permissões atualizados",
  });

  return NextResponse.json({ ok: true, senhaAlterada: Boolean(d.nova_senha) });
}


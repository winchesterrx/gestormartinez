import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute, withTransaction } from "@/lib/db/pool";
import { hashPassword } from "@/lib/security/crypto";
import { defaultPermissionsForRole } from "@/lib/security/permissions";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const canSeeTeamAccess =
    auth.user.perfil === "ADMIN" ||
    Boolean(auth.user.permissoes.ver_acessos_equipe) ||
    Boolean(auth.user.permissoes.gerenciar_usuarios);

  const rows = await query<{
    id: number;
    usuario_id: number | null;
    usuario_login: string | null;
    usuario_perfil: string | null;
    usuario_situacao: string | null;
    usuario_permissoes: string | null;
    usuario_ultimo_acesso: string | null;
    [key: string]: unknown;
  }>(`
    SELECT
      t.*,
      u.id AS usuario_id,
      u.login AS usuario_login,
      u.perfil AS usuario_perfil,
      u.situacao AS usuario_situacao,
      u.permissoes_json AS usuario_permissoes,
      u.ultimo_acesso AS usuario_ultimo_acesso,
      (SELECT COUNT(*) FROM clientes c WHERE c.tecnico_responsavel_id = t.id AND c.situacao = 'ATIVO') AS total_clientes,
      (SELECT COUNT(*) FROM pendencias p WHERE p.responsavel_id = t.id AND p.status NOT IN ('CONCLUIDA','CANCELADA')) AS pendencias_abertas,
      (SELECT COUNT(*) FROM pendencias p WHERE p.responsavel_id = t.id AND p.status = 'CONCLUIDA') AS pendencias_concluidas,
      (SELECT COUNT(*) FROM visitas_treinamentos v WHERE v.tecnico_id = t.id) AS total_visitas
    FROM tecnicos t
    LEFT JOIN usuarios u ON u.tecnico_id = t.id
    ORDER BY t.situacao ASC, t.nome ASC
  `);

  const tecnicos = rows.map((r) => {
    const isSelf = r.usuario_id === auth.user.id || r.id === auth.user.tecnicoId;
    if (canSeeTeamAccess || isSelf) return r;
    return {
      ...r,
      usuario_id: null,
      usuario_login: null,
      usuario_perfil: null,
      usuario_situacao: null,
      usuario_permissoes: null,
      usuario_ultimo_acesso: null,
    };
  });

  return NextResponse.json({ tecnicos, canSeeTeamAccess });
}

const createTecSchema = z.object({
  nome: z.string().min(2, "Informe o nome completo").max(140),
  email: z.string().email("E-mail inválido").optional().or(z.literal("")).nullable(),
  telefone: z.string().max(40).optional().nullable(),
  cargo: z.string().max(100).optional().nullable(),
  especialidades: z.string().max(1000).optional().nullable(),
  sistemas_atendidos: z.string().max(100).optional().nullable(),
  // Dados de acesso unificados (obrigatórios ao criar técnico com login)
  criar_usuario: z.boolean().default(true),
  login: z
    .string()
    .min(3, "Login deve ter ao menos 3 caracteres")
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/, "Login deve conter apenas letras, números, ponto, hífen ou sublinhado")
    .optional(),
  senha: z.string().min(8, "A senha deve ter no mínimo 8 caracteres").optional(),
  perfil: z.enum(["ADMIN", "LIDER", "TECNICO", "CONSULTA"]).default("TECNICO"),
  permissoes: z.record(z.string(), z.boolean()).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth("gerenciar_usuarios");
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createTecSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados do técnico inválidos." },
      { status: 400 }
    );
  }
  const d = parsed.data;

  if (d.criar_usuario) {
    if (!d.login || !d.senha) {
      return NextResponse.json(
        { error: "Informe o login e a senha inicial (mínimo 8 caracteres) do técnico." },
        { status: 400 }
      );
    }
  }

  try {
    const result = await withTransaction(async (conn) => {
      const [resTec] = await conn.execute(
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
      const tecnicoId = (resTec as { insertId: number }).insertId;

      let usuarioId: number | null = null;
      if (d.criar_usuario && d.login && d.senha) {
        const loginClean = d.login.trim().toLowerCase();
        const perms = {
          ...defaultPermissionsForRole(d.perfil),
          ...(d.permissoes || {}),
        };
        const [resUser] = await conn.execute(
          `INSERT INTO usuarios (tecnico_id, nome, login, email, senha_hash, perfil, permissoes_json, situacao)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'ATIVO')`,
          [
            tecnicoId,
            d.nome.trim(),
            loginClean,
            d.email || null,
            hashPassword(d.senha),
            d.perfil,
            JSON.stringify(perms),
          ]
        );
        usuarioId = (resUser as { insertId: number }).insertId;
      }

      return { tecnicoId, usuarioId };
    });

    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "INCLUSAO_TECNICO_USUARIO",
      entidade: "TECNICOS",
      registroId: result.tecnicoId,
      valorNovo: d.criar_usuario
        ? `${d.nome.trim()} (login: ${d.login?.toLowerCase()} | perfil: ${d.perfil})`
        : d.nome.trim(),
    });

    return NextResponse.json(
      { ok: true, id: result.tecnicoId, usuario_id: result.usuarioId },
      { status: 201 }
    );
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: "Já existe um técnico com este nome ou um usuário com este login." },
        { status: 409 }
      );
    }
    console.error("[POST TECNICOS]", err);
    return NextResponse.json(
      { error: "Erro ao cadastrar técnico e usuário." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth("gerenciar_usuarios");
  if (auth.error) return auth.error;

  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "ID do técnico obrigatório." }, { status: 400 });

  const emailClean =
    body.email !== undefined
      ? String(body.email || "").trim().toLowerCase() || null
      : undefined;

  if (emailClean && !emailClean.includes("@")) {
    return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 });
  }

  const fields: string[] = [];
  const params: unknown[] = [];
  if (emailClean !== undefined) {
    fields.push("email = ?");
    params.push(emailClean);
  }
  if (body.cargo !== undefined) {
    fields.push("cargo = ?");
    params.push(String(body.cargo || "").trim() || null);
  }
  if (body.sistemas_atendidos !== undefined) {
    fields.push("sistemas_atendidos = ?");
    params.push(String(body.sistemas_atendidos || "").trim() || null);
  }

  if (fields.length > 0) {
    params.push(id);
    await execute(`UPDATE tecnicos SET ${fields.join(", ")} WHERE id = ?`, params);
  }

  // Sincroniza o mesmo e-mail na conta de usuário vinculada ao técnico
  if (emailClean !== undefined) {
    await execute("UPDATE usuarios SET email = ? WHERE tecnico_id = ?", [emailClean, id]);
  }

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "ALTERACAO_TECNICO",
    entidade: "TECNICOS",
    registroId: id,
    valorNovo: emailClean !== undefined ? `E-mail: ${emailClean || "removido"}` : "Dados atualizados",
  });

  return NextResponse.json({ ok: true });
}

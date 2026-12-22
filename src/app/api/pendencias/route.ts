import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, queryOne, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";
import { notifyTecnicos } from "@/lib/notifications";
import { sendPendenciaEmailToTeam } from "@/lib/mailer";

interface RawPendencia {
  id: number;
  cliente_id: number | null;
  sistema_id: number | null;
  modulo_id: number | null;
  categoria: string;
  titulo: string;
  descricao: string | null;
  prioridade: string;
  responsavel_id: number | null;
  data_abertura: string;
  prazo: string | null;
  status: string;
  numero_chamado: string | null;
  publica: number;
  participantes_json: string | null;
  observacoes: string | null;
  criado_por: number | null;
  cliente_nome: string | null;
  sistema_sigla: string | null;
  sistema_nome: string | null;
  modulo_nome: string | null;
  responsavel_nome: string | null;
  total_eventos?: number;
}

function parseParticipantes(raw: string | null): { id: number; nome: string }[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const status = req.nextUrl.searchParams.get("status");
  const sistema = req.nextUrl.searchParams.get("sistema");
  const conds: string[] = [];
  const params: unknown[] = [];

  if (status && status !== "TODOS") {
    conds.push("p.status = ?");
    params.push(status);
  }
  if (sistema && sistema !== "TODOS") {
    conds.push("s.sigla = ?");
    params.push(sistema);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";

  const rows = await query<RawPendencia>(
    `SELECT p.*, e.nome AS cliente_nome, s.sigla AS sistema_sigla, s.nome AS sistema_nome,
            m.nome AS modulo_nome, t.nome AS responsavel_nome,
            (SELECT COUNT(*) FROM pendencias_timeline pt WHERE pt.pendencia_id = p.id) AS total_eventos
     FROM pendencias p
     LEFT JOIN clientes c ON c.id = p.cliente_id
     LEFT JOIN entidades e ON e.id = c.entidade_id
     LEFT JOIN sistemas s ON s.id = p.sistema_id
     LEFT JOIN modulos m ON m.id = p.modulo_id
     LEFT JOIN tecnicos t ON t.id = p.responsavel_id
     ${where}
     ORDER BY FIELD(p.prioridade,'URGENTE','ALTA','NORMAL','BAIXA'), p.prazo ASC, p.data_abertura DESC`,
    params
  );

  const isLeaderOrAdmin = auth.user.perfil === "ADMIN" || auth.user.perfil === "LIDER";

  const pendencias = rows
    .map((r) => ({
      ...r,
      publica: Boolean(r.publica),
      participantes: parseParticipantes(r.participantes_json),
    }))
    .filter((p) => {
      // Admin e Líder veem TODAS as pendências da equipe toda
      if (isLeaderOrAdmin) return true;
      // Técnico vê: suas próprias (responsável), onde está vinculado como participante, criadas por ele ou marcadas como públicas
      if (p.publica) return true;
      if (p.criado_por === auth.user.id) return true;
      if (auth.user.tecnicoId && p.responsavel_id === auth.user.tecnicoId) return true;
      if (
        auth.user.tecnicoId &&
        p.participantes.some((part) => part.id === auth.user.tecnicoId)
      ) {
        return true;
      }
      return false;
    });

  return NextResponse.json({ pendencias });
}

const createSchema = z.object({
  cliente_id: z.number().int().positive().nullable().optional(),
  sistema_id: z.number().int().positive().nullable().optional(),
  modulo_id: z.number().int().positive().nullable().optional(),
  categoria: z.string().max(60).default("SUPORTE"),
  titulo: z.string().min(3, "Informe o título da pendência").max(200),
  descricao: z.string().max(4000).nullable().optional(),
  prioridade: z.enum(["BAIXA", "NORMAL", "ALTA", "URGENTE"]).default("NORMAL"),
  responsavel_id: z.number().int().positive().nullable().optional(),
  participantes: z
    .array(z.object({ id: z.number().int().positive(), nome: z.string().min(1) }))
    .default([]),
  publica: z.boolean().default(false),
  prazo: z.string().nullable().optional(),
  status: z
    .enum([
      "ABERTA", "EM_ANALISE", "EM_ANDAMENTO", "AGUARDANDO_CLIENTE",
      "AGUARDANDO_PROGRAMACAO", "AGUARDANDO_VALIDACAO", "CONCLUIDA", "CANCELADA",
    ])
    .default("ABERTA"),
  numero_chamado: z.string().max(60).nullable().optional(),
  observacoes: z.string().max(2000).nullable().optional(),
  notificar_email: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }
  const d = parsed.data;

  // Se técnico comum criar sem escolher responsável, assume ele mesmo
  const respId = d.responsavel_id ?? auth.user.tecnicoId ?? null;

  const res = await execute(
    `INSERT INTO pendencias
      (cliente_id, sistema_id, modulo_id, categoria, titulo, descricao, prioridade,
       responsavel_id, prazo, status, numero_chamado, publica, participantes_json, observacoes, criado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.cliente_id || null,
      d.sistema_id || null,
      d.modulo_id || null,
      d.categoria,
      d.titulo.trim(),
      d.descricao || null,
      d.prioridade,
      respId,
      d.prazo || null,
      d.status,
      d.numero_chamado || null,
      d.publica ? 1 : 0,
      d.participantes.length > 0 ? JSON.stringify(d.participantes) : null,
      d.observacoes || null,
      auth.user.id,
    ]
  );

  const pendId = res.insertId;

  // Registra criação na Linha do Tempo
  const extraParts =
    d.participantes.length > 0
      ? ` • Equipe vinculada: ${d.participantes.map((p) => p.nome).join(", ")}`
      : "";
  const visTxt = d.publica ? " • Visibilidade: Pública para toda equipe" : "";
  await execute(
    `INSERT INTO pendencias_timeline (pendencia_id, usuario_id, usuario_nome, tipo, mensagem)
     VALUES (?, ?, ?, 'CRIACAO', ?)`,
    [
      pendId,
      auth.user.id,
      auth.user.nome,
      `Criou a pendência "${d.titulo.trim()}"${extraParts}${visTxt}.`,
    ]
  );

  // Dispara notificações individuais para responsável + participantes vinculados!
  const targetTecIds: number[] = [];
  if (respId) targetTecIds.push(respId);
  for (const p of d.participantes) targetTecIds.push(p.id);

  await notifyTecnicos({
    tecnicoIds: targetTecIds,
    excludeUsuarioId: auth.user.id,
    tipo: "NOVA_PENDENCIA",
    titulo: `Nova pendência atribuída: ${d.titulo.trim()}`,
    mensagem: `Criada por ${auth.user.nome} • Prioridade: ${d.prioridade}${
      d.prazo ? ` • Prazo: ${d.prazo}` : ""
    }`,
    referenciaId: pendId,
    targetView: "agenda",
    criadoPorNome: auth.user.nome,
  });

  // Dispara e-mail apenas se o checkbox "notificar_email" estiver marcado,
  // e NUNCA envia para o próprio usuário que criou a pendência!
  const emailTecIds = Array.from(
    new Set(targetTecIds.filter((tid) => tid !== auth.user.tecnicoId))
  );
  if (d.notificar_email && emailTecIds.length > 0) {
    let cliInfo: { nome: string; sigla: string } | null = null;
    if (d.cliente_id) {
      cliInfo = await queryOne<{ nome: string; sigla: string }>(
        `SELECT e.nome, s.sigla FROM clientes c
         JOIN entidades e ON e.id = c.entidade_id
         JOIN sistemas s ON s.id = c.sistema_id
         WHERE c.id = ?`,
        [d.cliente_id]
      );
    }
    await sendPendenciaEmailToTeam({
      tecnicoIds: emailTecIds,
      titulo: d.titulo.trim(),
      descricao: d.descricao || null,
      prioridade: d.prioridade,
      status: d.status,
      prazo: d.prazo || null,
      clienteNome: cliInfo?.nome || null,
      sistemaSigla: cliInfo?.sigla || null,
      numeroChamado: d.numero_chamado || null,
      criadoPorNome: auth.user.nome,
      isUpdate: false,
    });
  }

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "INCLUSAO",
    entidade: "PENDENCIAS",
    registroId: pendId,
    valorNovo: d.titulo.trim(),
  });

  return NextResponse.json({ ok: true, id: pendId }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });

  const current = await queryOne<RawPendencia>(
    "SELECT * FROM pendencias WHERE id = ?",
    [id]
  );
  if (!current) {
    return NextResponse.json({ error: "Pendência não encontrada." }, { status: 404 });
  }

  const fields: string[] = [];
  const params: unknown[] = [];

  for (const col of [
    "titulo", "descricao", "prioridade", "responsavel_id",
    "prazo", "status", "numero_chamado", "observacoes", "categoria",
    "cliente_id", "sistema_id",
  ]) {
    if (body[col] !== undefined) {
      fields.push(`${col} = ?`);
      params.push(body[col] === "" ? null : body[col]);
    }
  }
  if (body.publica !== undefined) {
    fields.push("publica = ?");
    params.push(body.publica ? 1 : 0);
  }
  if (Array.isArray(body.participantes)) {
    fields.push("participantes_json = ?");
    params.push(body.participantes.length > 0 ? JSON.stringify(body.participantes) : null);
  }
  if (body.status === "CONCLUIDA") {
    fields.push("data_conclusao = NOW()");
  }

  if (fields.length > 0) {
    params.push(id);
    await execute(`UPDATE pendencias SET ${fields.join(", ")} WHERE id = ?`, params);

    // Monta resumo detalhado de TUDO o que o usuário editou para registrar na Linha do Tempo
    const changes: string[] = [];
    if (body.status && body.status !== current.status) {
      changes.push(
        `Status: ${current.status.replace(/_/g, " ")} → ${String(body.status).replace(/_/g, " ")}`
      );
    }
    if (body.titulo !== undefined && String(body.titulo).trim() !== current.titulo) {
      changes.push(`Título: "${current.titulo}" → "${String(body.titulo).trim()}"`);
    }
    if (body.prioridade !== undefined && body.prioridade !== current.prioridade) {
      changes.push(`Prioridade: ${current.prioridade} → ${body.prioridade}`);
    }
    const oldPrazo = current.prazo ? String(current.prazo).slice(0, 10) : null;
    const newPrazo = body.prazo === "" ? null : body.prazo ? String(body.prazo).slice(0, 10) : oldPrazo;
    if (body.prazo !== undefined && newPrazo !== oldPrazo) {
      changes.push(`Prazo: ${oldPrazo || "sem prazo"} → ${newPrazo || "sem prazo"}`);
    }
    if (body.descricao !== undefined && (body.descricao || null) !== (current.descricao || null)) {
      changes.push("Descrição atualizada");
    }
    if (
      body.numero_chamado !== undefined &&
      (body.numero_chamado || null) !== (current.numero_chamado || null)
    ) {
      changes.push(`Chamado Fiorilli: ${body.numero_chamado || "removido"}`);
    }
    if (
      body.responsavel_id !== undefined &&
      Number(body.responsavel_id || 0) !== Number(current.responsavel_id || 0)
    ) {
      const novoTec = body.responsavel_id
        ? await queryOne<{ nome: string }>("SELECT nome FROM tecnicos WHERE id = ?", [
            Number(body.responsavel_id),
          ])
        : null;
      changes.push(`Responsável → ${novoTec?.nome || "Sem responsável"}`);
    }
    if (body.publica !== undefined && Boolean(body.publica) !== Boolean(current.publica)) {
      changes.push(body.publica ? "Visibilidade → Pública" : "Visibilidade → Privada");
    }
    if (Array.isArray(body.participantes)) {
      const oldParts = parseParticipantes(current.participantes_json)
        .map((p) => p.nome)
        .sort()
        .join(", ");
      const newParts = body.participantes
        .map((p: { nome: string }) => p.nome)
        .sort()
        .join(", ");
      if (oldParts !== newParts) {
        changes.push(`Participantes → ${newParts || "nenhum"}`);
      }
    }

    if (changes.length > 0) {
      const tipoEvento =
        body.status && body.status !== current.status && changes.length === 1
          ? "STATUS"
          : "EDICAO";
      await execute(
        `INSERT INTO pendencias_timeline (pendencia_id, usuario_id, usuario_nome, tipo, mensagem)
         VALUES (?, ?, ?, ?, ?)`,
        [
          id,
          auth.user.id,
          auth.user.nome,
          tipoEvento,
          `Alterou: ${changes.join(" • ")}.`,
        ]
      );
    }

    // Notifica responsável e participantes se houve mudança relevante
    const targetTecIds: number[] = [];
    const newResp = body.responsavel_id !== undefined ? Number(body.responsavel_id) : current.responsavel_id;
    if (newResp) targetTecIds.push(newResp);
    const parts: { id: number; nome: string }[] = Array.isArray(body.participantes)
      ? body.participantes
      : parseParticipantes(current.participantes_json);
    for (const p of parts) targetTecIds.push(p.id);

    if (changes.length > 0) {
      await notifyTecnicos({
        tecnicoIds: targetTecIds,
        excludeUsuarioId: auth.user.id,
        tipo: "PENDENCIA_ATUALIZADA",
        titulo: `Pendência editada: ${body.titulo || current.titulo}`,
        mensagem: `${auth.user.nome} alterou: ${changes.join(" • ")}`,
        referenciaId: id,
        targetView: "agenda",
        criadoPorNome: auth.user.nome,
      });

      const emailTecIds = Array.from(
        new Set(targetTecIds.filter((tid) => tid !== auth.user.tecnicoId))
      );
      if (Boolean(body.notificar_email) && emailTecIds.length > 0) {
        await sendPendenciaEmailToTeam({
          tecnicoIds: emailTecIds,
          titulo: body.titulo || current.titulo,
          descricao: body.descricao !== undefined ? body.descricao : current.descricao,
          prioridade: body.prioridade || current.prioridade,
          status: String(body.status || current.status),
          prazo: body.prazo !== undefined ? body.prazo : current.prazo,
          numeroChamado:
            body.numero_chamado !== undefined ? body.numero_chamado : current.numero_chamado,
          criadoPorNome: auth.user.nome,
          isUpdate: true,
        });
      }
    }

    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "ALTERACAO",
      entidade: "PENDENCIAS",
      registroId: id,
      campo: body.status ? "status" : "dados",
      valorNovo: changes.join(" | ") || "Atualizado",
    });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await execute("DELETE FROM pendencias WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}

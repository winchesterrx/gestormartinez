import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";

export interface NotificacaoItem {
  id: string;
  dbId?: number;
  referenciaId?: number | null;
  tipoRef?: "PENDENCIA" | "VIAGEM" | "VISITA" | "BASE" | "ACESSO";
  categoria: "PESSOAL" | "PENDENCIA" | "BASE_TESTE" | "VISITA_RETORNO" | "ACESSO";
  severidade: "URGENTE" | "ALERTA" | "INFO";
  titulo: string;
  detalhe: string;
  dataRef: string | null;
  targetView: "agenda" | "pendencias" | "bases-teste" | "acessos" | "visitas";
}

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const [pessoais, pendencias, bases, retornos, acessos] = await Promise.all([
      query<{
        id: number;
        tipo: string;
        titulo: string;
        mensagem: string | null;
        referencia_id: number | null;
        target_view: string;
        criado_por_nome: string | null;
        criado_em: string;
      }>(
        `SELECT id, tipo, titulo, mensagem, referencia_id, target_view, criado_por_nome, criado_em
         FROM notificacoes_usuario
         WHERE lida = 0
           AND (usuario_id = ? OR (? IS NOT NULL AND tecnico_id = ?))
         ORDER BY criado_em DESC
         LIMIT 30`,
        [auth.user.id, auth.user.tecnicoId, auth.user.tecnicoId]
      ),
      query<{
        id: number;
        titulo: string;
        prazo: string | null;
        prioridade: string;
        responsavel_id: number | null;
        publica: number;
        participantes_json: string | null;
        cliente_nome: string | null;
        responsavel_nome: string | null;
        atualizado_em: string;
      }>(`
        SELECT p.id, p.titulo, p.prazo, p.prioridade, p.responsavel_id, p.publica, p.participantes_json,
               e.nome AS cliente_nome, t.nome AS responsavel_nome, p.atualizado_em
        FROM pendencias p
        LEFT JOIN clientes c ON c.id = p.cliente_id
        LEFT JOIN entidades e ON e.id = c.entidade_id
        LEFT JOIN tecnicos t ON t.id = p.responsavel_id
        WHERE p.status NOT IN ('CONCLUIDA','CANCELADA')
          AND (
            (p.prazo IS NOT NULL AND p.prazo <= DATE_ADD(CURDATE(), INTERVAL 1 DAY))
            OR p.atualizado_em <= DATE_SUB(NOW(), INTERVAL 3 DAY)
          )
        ORDER BY p.prazo ASC, p.atualizado_em ASC
        LIMIT 30
      `),
      query<{
        id: number;
        nome: string;
        sistema_sigla: string;
        situacao: string;
        prazo_revisao: string | null;
      }>(`
        SELECT b.id, b.nome, s.sigla AS sistema_sigla, b.situacao, b.prazo_revisao
        FROM bases_teste b
        JOIN sistemas s ON s.id = b.sistema_id
        WHERE b.situacao IN ('DESATUALIZADA','A_VERIFICAR')
           OR (b.prazo_revisao IS NOT NULL AND b.prazo_revisao <= CURDATE())
        ORDER BY b.prazo_revisao ASC
        LIMIT 15
      `),
      query<{
        id: number;
        cliente_nome: string;
        proximo_acompanhamento: string;
        tecnico_nome: string | null;
        tipo_atividade: string;
      }>(`
        SELECT v.id, e.nome AS cliente_nome, v.proximo_acompanhamento, t.nome AS tecnico_nome, v.tipo_atividade
        FROM visitas_treinamentos v
        JOIN clientes c ON c.id = v.cliente_id
        JOIN entidades e ON e.id = c.entidade_id
        LEFT JOIN tecnicos t ON t.id = v.tecnico_id
        WHERE v.proximo_acompanhamento IS NOT NULL
          AND v.proximo_acompanhamento <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)
        ORDER BY v.proximo_acompanhamento ASC
        LIMIT 15
      `),
      auth.user.permissoes.consultar_credenciais
        ? query<{
            id: number;
            descricao: string;
            cliente_nome: string;
            sistema_sigla: string;
            status_validacao: string;
          }>(`
            SELECT a.id, a.descricao, e.nome AS cliente_nome, s.sigla AS sistema_sigla, a.status_validacao
            FROM acessos a
            JOIN clientes c ON c.id = a.cliente_id
            JOIN entidades e ON e.id = c.entidade_id
            JOIN sistemas s ON s.id = c.sistema_id
            WHERE a.situacao = 'ATIVO'
              AND a.status_validacao IN ('DESATUALIZADO','INDISPONIVEL')
            ORDER BY a.atualizado_em DESC
            LIMIT 15
          `)
        : Promise.resolve([]),
    ]);

    const todayStr = new Date().toISOString().slice(0, 10);
    const isLeaderOrAdmin = auth.user.perfil === "ADMIN" || auth.user.perfil === "LIDER";
    const items: NotificacaoItem[] = [];

    // 1. Notificações pessoais (nova viagem / pendência atribuída / comentário)
    for (const n of pessoais) {
      const tipoRef: NotificacaoItem["tipoRef"] = n.tipo.includes("PENDENCIA")
        ? "PENDENCIA"
        : n.tipo.includes("VIAGEM")
          ? "VIAGEM"
          : undefined;
      items.push({
        id: `usr-${n.id}`,
        dbId: n.id,
        referenciaId: n.referencia_id || null,
        tipoRef,
        categoria: "PESSOAL",
        severidade: n.tipo.includes("VIAGEM") ? "URGENTE" : "ALERTA",
        titulo: n.titulo,
        detalhe: n.mensagem || (n.criado_por_nome ? `Por ${n.criado_por_nome}` : "Notificação"),
        dataRef: String(n.criado_em).slice(0, 10),
        targetView: (n.target_view as NotificacaoItem["targetView"]) || "agenda",
      });
    }

    // 2. Pendências vencidas, vencendo ou paradas sem movimentação há 3+ dias (lembrete diário!)
    const nowMs = Date.now();
    for (const p of pendencias) {
      if (!isLeaderOrAdmin) {
        const isMine =
          Boolean(p.publica) ||
          (auth.user.tecnicoId && p.responsavel_id === auth.user.tecnicoId) ||
          (auth.user.tecnicoId &&
            p.participantes_json &&
            p.participantes_json.includes(`"id":${auth.user.tecnicoId}`));
        if (!isMine) continue;
      }
      const prazoStr = p.prazo ? String(p.prazo).slice(0, 10) : null;
      const vencida = Boolean(prazoStr && prazoStr < todayStr);
      const venceEmBreve = Boolean(prazoStr && !vencida && prazoStr <= new Date(nowMs + 86400000).toISOString().slice(0, 10));
      const daysStale = Math.floor((nowMs - new Date(p.atualizado_em).getTime()) / 86400000);

      let tituloNotif = "";
      let sev: NotificacaoItem["severidade"] = "ALERTA";
      if (vencida) {
        tituloNotif = `Pendência vencida: ${p.titulo}`;
        sev = "URGENTE";
      } else if (venceEmBreve) {
        tituloNotif = `Pendência vence hoje/amanhã: ${p.titulo}`;
        sev = "ALERTA";
      } else if (daysStale >= 3) {
        tituloNotif = `Sem movimentação há ${daysStale} dias: ${p.titulo}`;
        sev = daysStale >= 7 ? "URGENTE" : "ALERTA";
      } else {
        continue;
      }

      items.push({
        id: `pend-${p.id}`,
        referenciaId: p.id,
        tipoRef: "PENDENCIA",
        categoria: "PENDENCIA",
        severidade: sev,
        titulo: tituloNotif,
        detalhe: [p.cliente_nome || "Interna", p.responsavel_nome || "Sem resp."].join(" • "),
        dataRef: prazoStr,
        targetView: "agenda",
      });
    }

    for (const b of bases) {
      items.push({
        id: `base-${b.id}`,
        categoria: "BASE_TESTE",
        severidade: b.situacao === "DESATUALIZADA" ? "ALERTA" : "INFO",
        titulo: `Base de teste requer atenção: ${b.nome} (${b.sistema_sigla})`,
        detalhe: `Situação: ${b.situacao}`,
        dataRef: b.prazo_revisao ? String(b.prazo_revisao).slice(0, 10) : null,
        targetView: "bases-teste",
      });
    }

    for (const r of retornos) {
      const dt = String(r.proximo_acompanhamento).slice(0, 10);
      items.push({
        id: `ret-${r.id}`,
        categoria: "VISITA_RETORNO",
        severidade: dt <= todayStr ? "ALERTA" : "INFO",
        titulo: `Retorno agendado: ${r.cliente_nome}`,
        detalhe: `${r.tipo_atividade.replace(/_/g, " ")} • Técnico: ${r.tecnico_nome || "—"}`,
        dataRef: dt,
        targetView: "agenda",
      });
    }

    for (const a of acessos) {
      items.push({
        id: `ac-${a.id}`,
        categoria: "ACESSO",
        severidade: a.status_validacao === "INDISPONIVEL" ? "URGENTE" : "ALERTA",
        titulo: `Acesso ${a.status_validacao.toLowerCase()}: ${a.cliente_nome} (${a.sistema_sigla})`,
        detalhe: a.descricao,
        dataRef: null,
        targetView: "acessos",
      });
    }

    return NextResponse.json({
      total: items.length,
      pessoaisNaoLidas: pessoais.length,
      urgentes: items.filter((i) => i.severidade === "URGENTE").length,
      notificacoes: items,
    });
  } catch (err) {
    console.error("[NOTIFICACOES]", err);
    return NextResponse.json({ total: 0, pessoaisNaoLidas: 0, urgentes: 0, notificacoes: [] });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  if (body.marcarTodas) {
    await execute(
      `UPDATE notificacoes_usuario SET lida = 1
       WHERE usuario_id = ? OR (? IS NOT NULL AND tecnico_id = ?)`,
      [auth.user.id, auth.user.tecnicoId, auth.user.tecnicoId]
    );
    return NextResponse.json({ ok: true });
  }

  const dbId = Number(body.dbId);
  if (dbId) {
    await execute(
      `UPDATE notificacoes_usuario SET lida = 1
       WHERE id = ? AND (usuario_id = ? OR (? IS NOT NULL AND tecnico_id = ?))`,
      [dbId, auth.user.id, auth.user.tecnicoId, auth.user.tecnicoId]
    );
  }
  return NextResponse.json({ ok: true });
}

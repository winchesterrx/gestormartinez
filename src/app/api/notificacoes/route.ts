import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { query } from "@/lib/db/pool";

export interface NotificacaoItem {
  id: string;
  categoria: "PENDENCIA" | "BASE_TESTE" | "VISITA_RETORNO" | "ACESSO";
  severidade: "URGENTE" | "ALERTA" | "INFO";
  titulo: string;
  detalhe: string;
  dataRef: string | null;
  targetView: "agenda" | "pendencias" | "bases-teste" | "acessos";
}

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const [pendencias, bases, retornos, acessos] = await Promise.all([
      query<{
        id: number;
        titulo: string;
        prazo: string;
        prioridade: string;
        cliente_nome: string | null;
        responsavel_nome: string | null;
      }>(`
        SELECT p.id, p.titulo, p.prazo, p.prioridade, e.nome AS cliente_nome, t.nome AS responsavel_nome
        FROM pendencias p
        LEFT JOIN clientes c ON c.id = p.cliente_id
        LEFT JOIN entidades e ON e.id = c.entidade_id
        LEFT JOIN tecnicos t ON t.id = p.responsavel_id
        WHERE p.status NOT IN ('CONCLUIDA','CANCELADA')
          AND p.prazo IS NOT NULL
          AND p.prazo <= DATE_ADD(CURDATE(), INTERVAL 1 DAY)
        ORDER BY p.prazo ASC
        LIMIT 25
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
    const items: NotificacaoItem[] = [];

    for (const p of pendencias) {
      const prazoStr = String(p.prazo).slice(0, 10);
      const vencida = prazoStr < todayStr;
      items.push({
        id: `pend-${p.id}`,
        categoria: "PENDENCIA",
        severidade: vencida ? "URGENTE" : "ALERTA",
        titulo: `${vencida ? "Pendência vencida" : "Pendência vence hoje/amanhã"}: ${p.titulo}`,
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
      urgentes: items.filter((i) => i.severidade === "URGENTE").length,
      notificacoes: items,
    });
  } catch (err) {
    console.error("[NOTIFICACOES]", err);
    return NextResponse.json({ total: 0, urgentes: 0, notificacoes: [] });
  }
}

import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { query, queryOne } from "@/lib/db/pool";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const kpi = await queryOne<Record<string, number>>(`
      SELECT
        (SELECT COUNT(DISTINCT entidade_id) FROM clientes WHERE situacao = 'ATIVO') AS municipios_unicos,
        (SELECT COUNT(*) FROM clientes) AS total_vinculos,
        (SELECT COUNT(*) FROM clientes WHERE situacao = 'ATIVO') AS clientes_ativos,
        (SELECT COUNT(*) FROM clientes WHERE situacao = 'INATIVO') AS clientes_inativos,
        (SELECT COUNT(*) FROM clientes WHERE situacao = 'ATIVO' AND tipo_aplicacao = 'WEB') AS sistemas_web,
        (SELECT COUNT(*) FROM clientes WHERE situacao = 'ATIVO' AND tipo_aplicacao = 'DESKTOP') AS sistemas_desktop,
        (SELECT COUNT(*) FROM clientes WHERE situacao = 'ATIVO' AND hospedagem = 'SERVIDOR_PROPRIO') AS servidor_proprio,
        (SELECT COUNT(*) FROM clientes WHERE situacao = 'ATIVO' AND hospedagem = 'DATA_CENTER_FIORILLI') AS data_center,
        (SELECT COUNT(*) FROM clientes WHERE situacao = 'ATIVO' AND versao_firebird = '5.0') AS fb_50,
        (SELECT COUNT(*) FROM clientes WHERE situacao = 'ATIVO' AND versao_firebird = '3.0') AS fb_30,
        (SELECT COUNT(*) FROM clientes WHERE situacao = 'ATIVO' AND versao_firebird = '2.5') AS fb_25,
        (SELECT COUNT(*) FROM clientes WHERE situacao = 'ATIVO' AND versao_firebird IN ('NAO_INFORMADO','A_VERIFICAR')) AS fb_nao_informado,
        (SELECT COUNT(*) FROM acessos WHERE situacao = 'ATIVO' AND status_validacao IN ('A_VERIFICAR','DESATUALIZADO')) AS acessos_pendentes,
        (SELECT COUNT(*) FROM pendencias WHERE status NOT IN ('CONCLUIDA','CANCELADA')) AS pendencias_abertas,
        (SELECT COUNT(*) FROM pendencias WHERE status NOT IN ('CONCLUIDA','CANCELADA') AND prazo IS NOT NULL AND prazo < CURDATE()) AS pendencias_vencidas,
        (SELECT COUNT(*) FROM bases_teste WHERE situacao IN ('DESATUALIZADA','A_VERIFICAR') OR (prazo_revisao IS NOT NULL AND prazo_revisao < CURDATE())) AS bases_teste_atencao
    `);

    const sistemas = await query(`
      SELECT
        s.id, s.sigla, s.nome, s.nome_completo, s.descricao, s.icone, s.cor, s.ordem,
        COUNT(CASE WHEN c.situacao = 'ATIVO' THEN 1 END) AS total_ativos,
        COUNT(CASE WHEN c.situacao = 'INATIVO' THEN 1 END) AS total_inativos,
        COUNT(CASE WHEN c.situacao = 'ATIVO' AND c.tipo_aplicacao = 'WEB' THEN 1 END) AS total_web,
        COUNT(CASE WHEN c.situacao = 'ATIVO' AND c.tipo_aplicacao = 'DESKTOP' THEN 1 END) AS total_desktop,
        COUNT(CASE WHEN c.situacao = 'ATIVO' AND c.hospedagem = 'DATA_CENTER_FIORILLI' THEN 1 END) AS total_datacenter,
        COUNT(CASE WHEN c.situacao = 'ATIVO' AND c.hospedagem = 'SERVIDOR_PROPRIO' THEN 1 END) AS total_proprio
      FROM sistemas s
      LEFT JOIN clientes c ON c.sistema_id = s.id
      WHERE s.ativo = 1
      GROUP BY s.id
      ORDER BY s.ordem ASC
    `);

    const tecnicos = await query(`
      SELECT
        t.id, t.nome, t.cargo, t.email, t.sistemas_atendidos, t.situacao,
        (SELECT COUNT(*) FROM clientes c WHERE c.tecnico_responsavel_id = t.id AND c.situacao = 'ATIVO') AS total_clientes,
        (SELECT COUNT(*) FROM pendencias p WHERE p.responsavel_id = t.id AND p.status NOT IN ('CONCLUIDA','CANCELADA')) AS pendencias_abertas
      FROM tecnicos t
      WHERE t.situacao = 'ATIVO'
      ORDER BY t.id ASC
    `);

    const atalhos = await query(`
      SELECT id, titulo, descricao, url, icone, categoria, ordem
      FROM atalhos
      WHERE ativo = 1
      ORDER BY ordem ASC, id ASC
    `);

    const rotinaCfg = await queryOne<{ valor: string }>(
      "SELECT valor FROM configuracoes WHERE chave = 'mensagem_rotina_diaria'"
    );

    const avisosRaw = await query<{
      id: number;
      titulo: string;
      categoria: "AVISO" | "ORIENTACAO";
      conteudo: string | null;
      passos_json: string | null;
      imagem_url: string | null;
      tipo: string;
      fixado: number;
      autor_nome: string;
      criado_em: string;
    }>(`
      SELECT id, titulo, categoria, conteudo, passos_json, imagem_url, tipo, fixado, autor_nome, criado_em
      FROM avisos
      WHERE ativo = 1
      ORDER BY fixado DESC, criado_em DESC
      LIMIT 24
    `);

    const avisos = avisosRaw.map((a) => {
      let passos: string[] = [];
      if (a.passos_json) {
        try {
          const p = JSON.parse(a.passos_json);
          if (Array.isArray(p)) passos = p.map((s) => String(s)).filter(Boolean);
        } catch {
          passos = [];
        }
      }
      return {
        ...a,
        categoria: a.categoria || "AVISO",
        passos,
      };
    });

    const orientacoesKbRaw = await query<{
      id: number;
      titulo: string;
      categoria: string;
      resumo: string | null;
      passos_json: string | null;
      sistema_sigla: string | null;
      autor_nome: string | null;
      atualizado_em: string;
    }>(`
      SELECT k.id, k.titulo, k.categoria, k.resumo, k.passos_json,
             s.sigla AS sistema_sigla, u.nome AS autor_nome, k.atualizado_em
      FROM base_conhecimento k
      LEFT JOIN sistemas s ON s.id = k.sistema_id
      LEFT JOIN usuarios u ON u.id = k.autor_id
      WHERE k.situacao != 'INATIVO' AND k.tipo_registro = 'ORIENTACAO'
      ORDER BY k.atualizado_em DESC
      LIMIT 20
    `);

    const orientacoesKb = orientacoesKbRaw.map((o) => {
      let totalPassos = 0;
      if (o.passos_json) {
        try {
          const arr = JSON.parse(o.passos_json);
          if (Array.isArray(arr)) totalPassos = arr.length;
        } catch {
          totalPassos = 0;
        }
      }
      return {
        id: o.id,
        titulo: o.titulo,
        categoria: o.categoria,
        resumo: o.resumo,
        sistema_sigla: o.sistema_sigla,
        autor_nome: o.autor_nome,
        atualizado_em: o.atualizado_em,
        total_passos: totalPassos,
      };
    });

    return NextResponse.json({
      kpi: kpi || {},
      sistemas,
      tecnicos,
      atalhos,
      avisos,
      orientacoesKb,
      mensagemRotina:
        rotinaCfg?.valor ||
        "Verifique diariamente o Webmail e o Gestor Fiorilli. Mantenha as bases de teste atualizadas.",
    });
  } catch (err) {
    console.error("[DASHBOARD]", err);
    return NextResponse.json(
      { error: "Erro ao carregar indicadores do dashboard." },
      { status: 500 }
    );
  }
}


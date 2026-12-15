import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";
import { query, withTransaction, execute } from "@/lib/db/pool";
import { normalizeText, isValidHttpUrl } from "@/lib/utils";
import { encryptSecret } from "@/lib/security/crypto";
import { logAudit } from "@/lib/audit";

const IGNORED_ENTITY_NAMES = new Set([
  "servidores sie",
  "servidores sis",
  "servidores sas",
  "servidores sbb",
  "todos servidores",
  "servidores",
]);

interface ParsedClientItem {
  nome: string;
  uf: string;
  sistemaSigla: "SIS" | "SIE" | "SAS" | "SBB";
  tipoAplicacao: "WEB" | "DESKTOP" | "HIBRIDO" | "A_VERIFICAR";
  hospedagem: "SERVIDOR_PROPRIO" | "DATA_CENTER_FIORILLI" | "A_VERIFICAR";
  versaoFirebird: "5.0" | "3.0" | "2.5" | "NAO_INFORMADO" | "A_VERIFICAR";
  observacoes?: string;
  modulos: Record<string, "UTILIZA" | "NAO_UTILIZA" | "A_VERIFICAR" | "NAO_SE_APLICA">;
  acessos: {
    descricao: string;
    tipo: string;
    id_remoto?: string;
    ip_externo?: string;
    porta?: string;
    usuario_acesso?: string;
    credencial?: string;
    url?: string;
    observacoes?: string;
  }[];
  alerta?: string;
}

function mapSystemKey(key: string): "SIS" | "SIE" | "SAS" | "SBB" | null {
  const k = normalizeText(key);
  if (k.includes("saude") || k === "sis" || k.includes("sisweb")) return "SIS";
  if (k.includes("ensino") || k === "sie" || k.includes("sieweb")) return "SIE";
  if (k.includes("social") || k === "sas" || k.includes("sasweb")) return "SAS";
  if (k.includes("biblioteca") || k === "sbb") return "SBB";
  return null;
}

function parseTipo(val: unknown): "WEB" | "DESKTOP" | "HIBRIDO" | "A_VERIFICAR" {
  const s = normalizeText(String(val || ""));
  if (s.includes("hibrido")) return "HIBRIDO";
  if (s.includes("web")) return "WEB";
  if (s.includes("desk")) return "DESKTOP";
  return "A_VERIFICAR";
}

function parseHosp(val: unknown): "SERVIDOR_PROPRIO" | "DATA_CENTER_FIORILLI" | "A_VERIFICAR" {
  const s = normalizeText(String(val || ""));
  if (s.includes("data center") || s.includes("datacenter") || s.includes("fiorilli")) {
    return "DATA_CENTER_FIORILLI";
  }
  if (s.includes("proprio") || s.includes("local") || s.includes("prefeitura")) {
    return "SERVIDOR_PROPRIO";
  }
  return "A_VERIFICAR";
}

function parseFb(val: unknown): "5.0" | "3.0" | "2.5" | "NAO_INFORMADO" | "A_VERIFICAR" {
  const s = normalizeText(String(val || ""));
  if (s.includes("5.0") || s === "5") return "5.0";
  if (s.includes("3.0") || s === "3") return "3.0";
  if (s.includes("2.5")) return "2.5";
  if (s.includes("verificar") || s.includes("exceto")) return "A_VERIFICAR";
  return "NAO_INFORMADO";
}

function parseModStatus(val: unknown): "UTILIZA" | "NAO_UTILIZA" | "A_VERIFICAR" | "NAO_SE_APLICA" {
  if (val === true) return "UTILIZA";
  if (val === false) return "NAO_UTILIZA";
  const s = normalizeText(String(val || ""));
  if (["sim", "s", "yes", "true", "1", "utiliza", "ok"].includes(s)) return "UTILIZA";
  if (["nao", "n", "no", "false", "0", "nao utiliza"].includes(s)) return "NAO_UTILIZA";
  if (s.includes("nao se aplica") || s === "na" || s === "n/a") return "NAO_SE_APLICA";
  return "A_VERIFICAR";
}

function extractPortalDataFromHtml(html: string): {
  items: ParsedClientItem[];
  rejeitados: string[];
} {
  const items: ParsedClientItem[] = [];
  const rejeitados: string[] = [];

  // Tenta extrair objeto JSON de PORTAL_DATA = { ... };
  const match = html.match(/(?:const|let|var)\s+PORTAL_DATA\s*=\s*(\{[\s\S]*?\})\s*;/);
  if (!match) {
    return { items, rejeitados: ["Não foi encontrado o bloco PORTAL_DATA no HTML enviado."] };
  }

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(match[1]);
  } catch {
    return {
      items,
      rejeitados: [
        "O bloco PORTAL_DATA não está em JSON estrito. Exporte como JSON válido ou ajuste as aspas.",
      ],
    };
  }

  for (const [sysKey, sysVal] of Object.entries(data)) {
    const sigla = mapSystemKey(sysKey);
    if (!sigla || !sysVal || typeof sysVal !== "object") continue;

    const list = Array.isArray(sysVal)
      ? sysVal
      : Array.isArray((sysVal as Record<string, unknown>).clientes)
        ? ((sysVal as Record<string, unknown>).clientes as unknown[])
        : [];

    for (const raw of list) {
      if (!raw || typeof raw !== "object") continue;
      const r = raw as Record<string, unknown>;
      const nome = String(r.nome || r.municipio || r.cidade || "").trim();
      if (!nome) continue;

      if (IGNORED_ENTITY_NAMES.has(normalizeText(nome))) {
        rejeitados.push(`Ignorado arquivo consolidado como município: "${nome}" (${sigla})`);
        continue;
      }

      const modulos: Record<string, "UTILIZA" | "NAO_UTILIZA" | "A_VERIFICAR" | "NAO_SE_APLICA"> = {};
      if (r.modulos && typeof r.modulos === "object") {
        for (const [mKey, mVal] of Object.entries(r.modulos as Record<string, unknown>)) {
          if (normalizeText(mKey) === "sisweb") continue; // Nunca recriar SISWEB como módulo
          modulos[mKey] = parseModStatus(mVal);
        }
      }

      const acessos: ParsedClientItem["acessos"] = [];
      const acObj = (r.acesso || r.acessos) as Record<string, unknown> | undefined;
      if (acObj && typeof acObj === "object" && !Array.isArray(acObj)) {
        if (acObj.anydesk || acObj.anydeskId) {
          acessos.push({
            descricao: "AnyDesk Principal (Importado)",
            tipo: "ANYDESK",
            id_remoto: String(acObj.anydesk || acObj.anydeskId || ""),
            credencial: acObj.senhaAnydesk ? String(acObj.senhaAnydesk) : undefined,
          });
        }
        if (acObj.rdp || acObj.areaRemota || acObj.ipExterno) {
          acessos.push({
            descricao: "Área Remota / Servidor (Importado)",
            tipo: "RDP",
            ip_externo: String(acObj.ipExterno || acObj.rdp || acObj.areaRemota || ""),
            credencial: acObj.senhaRdp ? String(acObj.senhaRdp) : undefined,
          });
        }
        if (acObj.link && isValidHttpUrl(String(acObj.link))) {
          acessos.push({
            descricao: `Link ${sigla}Web (Importado)`,
            tipo: sigla === "SIS" ? "SISWEB" : sigla === "SIE" ? "SIEWEB" : sigla === "SAS" ? "SASWEB" : "SBB",
            url: String(acObj.link),
          });
        }
      }

      const allNo =
        Object.keys(modulos).length > 0 &&
        Object.values(modulos).every((v) => v === "NAO_UTILIZA");

      items.push({
        nome,
        uf: String(r.uf || "SP").toUpperCase().slice(0, 2),
        sistemaSigla: sigla,
        tipoAplicacao: parseTipo(r.tipo || r.tipoAplicacao),
        hospedagem: parseHosp(r.hospedagem),
        versaoFirebird: parseFb(r.firebird || r.versaoFirebird),
        observacoes: r.obs || r.observacoes ? String(r.obs || r.observacoes) : undefined,
        modulos,
        acessos,
        alerta: allNo
          ? "Todos os módulos marcados como NÃO — sinalizado para conferência manual."
          : undefined,
      });
    }
  }

  return { items, rejeitados };
}

function extractBookmarksFromHtml(html: string): {
  links: { pasta: string; titulo: string; url: string; sistemaSigla: "SIS" | "SIE" | "SAS" | "SBB" | null }[];
} {
  const links: { pasta: string; titulo: string; url: string; sistemaSigla: "SIS" | "SIE" | "SAS" | "SBB" | null }[] = [];
  let currentFolder = "Geral";

  const lines = html.split(/\r?\n/);
  for (const line of lines) {
    const h3 = line.match(/<H3[^>]*>([^<]+)<\/H3>/i);
    if (h3) {
      currentFolder = h3[1].trim();
      continue;
    }
    const a = line.match(/<A[^>]*HREF="([^"]+)"[^>]*>([^<]+)<\/A>/i);
    if (a) {
      const url = a[1].trim();
      const titulo = a[2].trim();
      if (!isValidHttpUrl(url)) continue;
      const sigla = mapSystemKey(currentFolder);
      if (sigla) {
        links.push({ pasta: currentFolder, titulo, url, sistemaSigla: sigla });
      }
    }
  }
  return { links };
}

export async function GET() {
  const auth = await requireAuth("realizar_importacoes");
  if (auth.error) return auth.error;

  const historico = await query(
    "SELECT id, arquivo_origem, tipo_importacao, usuario_nome, total_registros, registros_importados, duplicidades, divergencias, rejeitados, resultado, criado_em FROM importacoes ORDER BY criado_em DESC LIMIT 30"
  );
  return NextResponse.json({ importacoes: historico });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth("realizar_importacoes");
  if (auth.error) return auth.error;

  const body = await req.json();
  const modo: "preview" | "executar" = body.modo === "executar" ? "executar" : "preview";
  const tipo: "HTML_LEGADO" | "FAVORITOS" =
    body.tipo === "FAVORITOS" ? "FAVORITOS" : "HTML_LEGADO";
  const arquivoNome = String(body.arquivoNome || "arquivo_enviado.html").slice(0, 200);
  const conteudo = String(body.conteudo || "");

  if (!conteudo.trim()) {
    return NextResponse.json({ error: "Conteúdo do arquivo está vazio." }, { status: 400 });
  }

  if (tipo === "FAVORITOS") {
    const { links } = extractBookmarksFromHtml(conteudo);
    if (modo === "preview") {
      return NextResponse.json({
        tipo,
        total: links.length,
        links: links.slice(0, 200),
      });
    }

    let importados = 0;
    let duplicidades = 0;
    let rejeitados = 0;

    const clientesExistentes = await query<{
      id: number;
      nome_normalizado: string;
      sigla: string;
    }>(
      `SELECT c.id, e.nome_normalizado, s.sigla
       FROM clientes c
       JOIN entidades e ON e.id = c.entidade_id
       JOIN sistemas s ON s.id = c.sistema_id`
    );

    for (const lk of links) {
      if (!lk.sistemaSigla) {
        rejeitados++;
        continue;
      }
      const normTitle = normalizeText(lk.titulo);
      const matched = clientesExistentes.find(
        (c) => c.sigla === lk.sistemaSigla && normTitle.includes(c.nome_normalizado)
      );
      if (!matched) {
        rejeitados++;
        continue;
      }
      const existsUrl = await query(
        "SELECT id FROM acessos WHERE cliente_id = ? AND url = ?",
        [matched.id, lk.url]
      );
      if (existsUrl.length > 0) {
        duplicidades++;
        continue;
      }
      await execute(
        `INSERT INTO acessos (cliente_id, descricao, tipo, categoria_link, url, status_validacao)
         VALUES (?, ?, 'LINK_WEB', 'SISTEMA_WEB', ?, 'A_VERIFICAR')`,
        [matched.id, lk.titulo.slice(0, 180), lk.url]
      );
      importados++;
    }

    await execute(
      `INSERT INTO importacoes (arquivo_origem, tipo_importacao, usuario_id, usuario_nome, total_registros, registros_importados, duplicidades, rejeitados, resultado)
       VALUES (?, 'FAVORITOS', ?, ?, ?, ?, ?, ?, 'CONCLUIDA')`,
      [arquivoNome, auth.user.id, auth.user.nome, links.length, importados, duplicidades, rejeitados]
    );

    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "IMPORTACAO",
      entidade: "IMPORTACOES",
      valorNovo: `Favoritos (${arquivoNome}): ${importados} importados, ${duplicidades} duplicados, ${rejeitados} sem correspondência`,
    });

    return NextResponse.json({
      ok: true,
      resumo: { total: links.length, importados, duplicidades, rejeitados },
    });
  }

  // HTML_LEGADO (PORTAL_DATA)
  const { items, rejeitados } = extractPortalDataFromHtml(conteudo);
  if (modo === "preview") {
    return NextResponse.json({
      tipo,
      total: items.length,
      alertas: items.filter((i) => i.alerta).length,
      rejeitados,
      itens: items.slice(0, 200).map((i) => ({
        nome: i.nome,
        uf: i.uf,
        sistemaSigla: i.sistemaSigla,
        tipoAplicacao: i.tipoAplicacao,
        hospedagem: i.hospedagem,
        versaoFirebird: i.versaoFirebird,
        qtdModulos: Object.keys(i.modulos).length,
        qtdAcessos: i.acessos.length,
        alerta: i.alerta,
      })),
    });
  }

  let importados = 0;
  let duplicidades = 0;
  let divergencias = 0;

  const sysRows = await query<{ id: number; sigla: string }>("SELECT id, sigla FROM sistemas");
  const sysMap = new Map(sysRows.map((s) => [s.sigla, s.id]));
  const modRows = await query<{ id: number; sistema_id: number; nome: string }>(
    "SELECT id, sistema_id, nome FROM modulos"
  );

  await withTransaction(async (conn) => {
    for (const item of items) {
      const sysId = sysMap.get(item.sistemaSigla);
      if (!sysId) continue;

      const norm = normalizeText(item.nome);
      const [entRows] = await conn.execute(
        "SELECT id FROM entidades WHERE nome_normalizado = ? AND uf = ?",
        [norm, item.uf]
      );
      let entId = (entRows as { id: number }[])[0]?.id;
      if (!entId) {
        const [ins] = await conn.execute(
          "INSERT INTO entidades (nome, nome_normalizado, uf) VALUES (?, ?, ?)",
          [item.nome, norm, item.uf]
        );
        entId = (ins as { insertId: number }).insertId;
      }

      const [cliRows] = await conn.execute(
        "SELECT id FROM clientes WHERE entidade_id = ? AND sistema_id = ?",
        [entId, sysId]
      );
      if ((cliRows as unknown[]).length > 0) {
        duplicidades++;
        continue;
      }

      if (item.alerta) divergencias++;

      const [insCli] = await conn.execute(
        `INSERT INTO clientes
          (entidade_id, sistema_id, tipo_aplicacao, hospedagem, versao_firebird,
           observacoes, origem_dados, precisa_revisao, atualizado_por)
         VALUES (?, ?, ?, ?, ?, ?, 'IMPORTACAO_HTML', ?, ?)`,
        [
          entId,
          sysId,
          item.tipoAplicacao,
          item.hospedagem,
          item.versaoFirebird,
          item.observacoes || null,
          item.alerta ? 1 : 0,
          auth.user.id,
        ]
      );
      const clienteId = (insCli as { insertId: number }).insertId;

      for (const [mName, status] of Object.entries(item.modulos)) {
        const mNorm = normalizeText(mName);
        const mod = modRows.find(
          (m) => m.sistema_id === sysId && normalizeText(m.nome) === mNorm
        );
        if (mod) {
          await conn.execute(
            `INSERT IGNORE INTO clientes_modulos (cliente_id, modulo_id, status, validado_em, validado_por)
             VALUES (?, ?, ?, NOW(), ?)`,
            [clienteId, mod.id, status, auth.user.id]
          );
        }
      }

      for (const ac of item.acessos) {
        const enc = ac.credencial ? encryptSecret(ac.credencial) : null;
        await conn.execute(
          `INSERT INTO acessos (cliente_id, descricao, tipo, ip_externo, id_remoto, usuario_acesso, credencial_criptografada, url, status_validacao)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'A_VERIFICAR')`,
          [
            clienteId,
            ac.descricao,
            ac.tipo,
            ac.ip_externo || null,
            ac.id_remoto || null,
            ac.usuario_acesso || null,
            enc,
            ac.url || null,
          ]
        );
      }

      importados++;
    }
  });

  await execute(
    `INSERT INTO importacoes
      (arquivo_origem, tipo_importacao, usuario_id, usuario_nome, total_registros,
       registros_importados, duplicidades, divergencias, rejeitados, resultado)
     VALUES (?, 'HTML_LEGADO', ?, ?, ?, ?, ?, ?, ?, 'CONCLUIDA')`,
    [
      arquivoNome,
      auth.user.id,
      auth.user.nome,
      items.length,
      importados,
      duplicidades,
      divergencias,
      rejeitados.length,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "IMPORTACAO",
    entidade: "IMPORTACOES",
    valorNovo: `HTML Legado (${arquivoNome}): ${importados} importados, ${duplicidades} duplicados`,
  });

  return NextResponse.json({
    ok: true,
    resumo: {
      total: items.length,
      importados,
      duplicidades,
      divergencias,
      rejeitados: rejeitados.length,
    },
  });
}


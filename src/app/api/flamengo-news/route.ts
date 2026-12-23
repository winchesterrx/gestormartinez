import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/security/auth";

export interface FlamengoNewsItem {
  id: string;
  titulo: string;
  link: string;
  fonte: string;
  publicadoEm: string;
}

export interface FlamengoMatchInfo {
  adversario: string;
  placar?: string;
  mandante: boolean;
  dataIso: string;
  dataLabel: string;
  competicao?: string;
  resultado?: "V" | "E" | "D";
}

export interface FlamengoFeedPayload {
  atualizadoEm: string;
  classificacao: string | null;
  proximoJogo: FlamengoMatchInfo | null;
  ultimoJogo: FlamengoMatchInfo | null;
  noticias: FlamengoNewsItem[];
}

// Cache leve em memória (10 min) para respostas instantâneas
let memoryCache: { expiresAt: number; data: FlamengoFeedPayload } | null = null;

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(re);
  return m ? decodeHtmlEntities(m[1]) : "";
}

function parseGoogleNewsRss(xml: string): FlamengoNewsItem[] {
  const items: FlamengoNewsItem[] = [];
  const seen = new Set<string>();
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];

  for (const raw of itemMatches) {
    const rawTitle = extractTag(raw, "title");
    const link = extractTag(raw, "link");
    const pubDate = extractTag(raw, "pubDate");
    let fonte = extractTag(raw, "source");

    if (!rawTitle || !link) continue;

    // Remove sufixo " - Nome do Portal" duplicado no Google News
    let titulo = rawTitle;
    if (fonte && titulo.endsWith(` - ${fonte}`)) {
      titulo = titulo.slice(0, -(fonte.length + 3)).trim();
    } else {
      const dashIdx = titulo.lastIndexOf(" - ");
      if (dashIdx > 25) {
        if (!fonte) fonte = titulo.slice(dashIdx + 3).trim();
        titulo = titulo.slice(0, dashIdx).trim();
      }
    }

    const key = titulo.toLowerCase().slice(0, 60);
    if (seen.has(key)) continue;
    seen.add(key);

    let iso = new Date().toISOString();
    if (pubDate) {
      const parsed = new Date(pubDate);
      if (!Number.isNaN(parsed.getTime())) iso = parsed.toISOString();
    }

    items.push({
      id: `${items.length}-${key.slice(0, 18)}`,
      titulo,
      link,
      fonte: fonte || "Notícias",
      publicadoEm: iso,
    });

    if (items.length >= 10) break;
  }

  return items.sort(
    (a, b) => new Date(b.publicadoEm).getTime() - new Date(a.publicadoEm).getTime()
  );
}

function formatDateSaoPaulo(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return "";
  }
}

function translateStanding(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const m = raw.match(/^(\d+)(?:st|nd|rd|th)\s+in\s+(.+)$/i);
  if (!m) return raw;
  const pos = m[1];
  const league = m[2]
    .replace(/Brazilian Serie A/i, "Brasileirão Série A")
    .replace(/Copa Libertadores/i, "Libertadores");
  return `${pos}º · ${league}`;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CentralMartinez/1.0)" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 5000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CentralMartinez/1.0)" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const force = searchParams.get("force") === "1";

  if (!force && memoryCache && memoryCache.expiresAt > Date.now()) {
    return NextResponse.json(memoryCache.data);
  }

  const [rssXml, teamJson, scheduleJson] = await Promise.all([
    fetchTextWithTimeout(
      "https://news.google.com/rss/search?q=Flamengo+futebol&hl=pt-BR&gl=BR&ceid=BR:pt-419"
    ),
    fetchJsonWithTimeout(
      "https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/teams/819"
    ),
    fetchJsonWithTimeout(
      "https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/teams/819/schedule"
    ),
  ]);

  const noticias = rssXml ? parseGoogleNewsRss(rssXml) : [];
  const classificacao = translateStanding(teamJson?.team?.standingSummary);

  // Próximo jogo (via team.nextEvent)
  let proximoJogo: FlamengoMatchInfo | null = null;
  try {
    const ev = teamJson?.team?.nextEvent?.[0];
    const comp = ev?.competitions?.[0];
    const competitors = comp?.competitors || [];
    const fla = competitors.find((c: { team?: { id?: string; abbreviation?: string } }) =>
      String(c.team?.id) === "819" || c.team?.abbreviation === "FLA"
    );
    const opp = competitors.find((c: { team?: { id?: string; abbreviation?: string } }) =>
      String(c.team?.id) !== "819" && c.team?.abbreviation !== "FLA"
    );
    if (ev?.date && opp?.team) {
      proximoJogo = {
        adversario: opp.team.shortDisplayName || opp.team.displayName || "Adversário",
        mandante: fla?.homeAway === "home",
        dataIso: ev.date,
        dataLabel: formatDateSaoPaulo(ev.date),
        competicao: ev?.season?.displayName || "Brasileirão",
      };
    }
  } catch {
    // ignora
  }

  // Último jogo concluído (via schedule)
  let ultimoJogo: FlamengoMatchInfo | null = null;
  try {
    const events = Array.isArray(scheduleJson?.events) ? scheduleJson.events : [];
    const completed = events
      .filter((e: { competitions?: { status?: { type?: { completed?: boolean } } }[] }) =>
        Boolean(e.competitions?.[0]?.status?.type?.completed)
      )
      .sort(
        (a: { date?: string }, b: { date?: string }) =>
          new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
      );
    const last = completed[0];
    if (last) {
      const comp = last.competitions?.[0];
      const competitors = comp?.competitors || [];
      const fla = competitors.find((c: { team?: { id?: string; abbreviation?: string } }) =>
        String(c.team?.id) === "819" || c.team?.abbreviation === "FLA"
      );
      const opp = competitors.find((c: { team?: { id?: string; abbreviation?: string } }) =>
        String(c.team?.id) !== "819" && c.team?.abbreviation !== "FLA"
      );
      if (fla && opp?.team) {
        const flaScore = Number(fla.score?.value ?? fla.score?.displayValue ?? 0);
        const oppScore = Number(opp.score?.value ?? opp.score?.displayValue ?? 0);
        const resultado: "V" | "E" | "D" =
          flaScore > oppScore ? "V" : flaScore < oppScore ? "D" : "E";
        const isHome = fla.homeAway === "home";
        ultimoJogo = {
          adversario: opp.team.shortDisplayName || opp.team.displayName || "Adversário",
          placar: isHome ? `FLA ${flaScore} × ${oppScore}` : `${oppScore} × ${flaScore} FLA`,
          mandante: isHome,
          dataIso: last.date,
          dataLabel: formatDateSaoPaulo(last.date),
          resultado,
        };
      }
    }
  } catch {
    // ignora
  }

  const payload: FlamengoFeedPayload = {
    atualizadoEm: new Date().toISOString(),
    classificacao,
    proximoJogo,
    ultimoJogo,
    noticias,
  };

  if (noticias.length > 0 || proximoJogo || ultimoJogo) {
    memoryCache = {
      expiresAt: Date.now() + 10 * 60 * 1000,
      data: payload,
    };
  }

  return NextResponse.json(payload);
}

"use client";

import React, { useEffect, useState } from "react";
import {
  HeartPulse,
  GraduationCap,
  Users,
  BookOpen,
  Server,
  Cloud,
  Database,
  AlertTriangle,
  ClipboardList,
  KeyRound,
  Building2,
  ArrowRight,
  Megaphone,
  Plus,
  Trash2,
  Pin,
  Image as ImageIcon,
  X,
  Upload,
  ListChecks,
  Edit3,
  Check,
  ChevronRight,
  CalendarDays,
  Search,
  BookMarked,
  Clock,
  ExternalLink,
  RefreshCw,
  Trophy,
  ChevronDown,
  ChevronUp,
  Newspaper,
} from "lucide-react";
import type {
  ActiveView,
  AtalhoItem,
  AvisoItem,
  SistemaItem,
  TecnicoItem,
  UserSession,
} from "@/types";
import type { FlamengoFeedPayload } from "@/app/api/flamengo-news/route";
import { formatDateTimeBR } from "@/lib/utils";
import { cachedFetch, getCached, invalidateCache } from "@/lib/clientCache";
import { isAbnerUser } from "@/lib/flamengoTheme";
import { DashboardSkeleton } from "./LoadingSkeletons";

interface DashboardProps {
  user: UserSession;
  refreshKey?: number;
  flamengoTheme?: boolean;
  onToggleFlamengoTheme?: () => void;
  onNavigate: (view: ActiveView) => void;
  onSelectTecnico: (tecId: number) => void;
  onOpenNewClient: (defaultSigla?: "SIS" | "SIE" | "SAS" | "SBB") => void;
  onOpenOrientacao?: (target: number | "NEW") => void;
}

interface OrientacaoKbResumo {
  id: number;
  titulo: string;
  categoria: string;
  resumo: string | null;
  sistema_sigla: string | null;
  autor_nome: string | null;
  atualizado_em: string;
  total_passos: number;
}

interface DashboardData {
  kpi: Record<string, number>;
  sistemas: SistemaItem[];
  tecnicos: TecnicoItem[];
  atalhos: AtalhoItem[];
  avisos: AvisoItem[];
  orientacoesKb?: OrientacaoKbResumo[];
  mensagemRotina: string;
}

const SYS_PHOTO: Record<string, string> = {
  SIS: "/images/sys-saude.jpg",
  SIE: "/images/sys-ensino.jpg",
  SAS: "/images/sys-social.jpg",
  SBB: "/images/sys-biblioteca.jpg",
};

const SYS_ICON: Record<string, React.ReactNode> = {
  SIS: <HeartPulse className="w-4 h-4" />,
  SIE: <GraduationCap className="w-4 h-4" />,
  SAS: <Users className="w-4 h-4" />,
  SBB: <BookOpen className="w-4 h-4" />,
};

const SYS_VISUAL: Record<
  string,
  { color: string; maskBg: string; softBadge: string }
> = {
  SIS: {
    color: "#0D9488",
    maskBg: "rgba(13, 148, 136, 0.52)",
    softBadge: "bg-teal-100 text-teal-800",
  },
  SIE: {
    color: "#2563EB",
    maskBg: "rgba(37, 99, 235, 0.50)",
    softBadge: "bg-blue-100 text-blue-800",
  },
  SAS: {
    color: "#D97706",
    maskBg: "rgba(217, 119, 6, 0.52)",
    softBadge: "bg-amber-100 text-amber-800",
  },
  SBB: {
    color: "#7C3AED",
    maskBg: "rgba(124, 58, 237, 0.52)",
    softBadge: "bg-purple-100 text-purple-800",
  },
};

const AVATAR_SOLIDS = [
  "#0F294A",
  "#0D9488",
  "#2563EB",
  "#D97706",
  "#4F46E5",
  "#0284C7",
  "#7C3AED",
];

function getGreetingByHour(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

function getTodayLabelPT(): string {
  const txt = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

const AVISO_STYLES: Record<
  AvisoItem["tipo"],
  { border: string; bg: string; badge: string; label: string; accentHex: string }
> = {
  INFO: {
    border: "border-sky-200",
    bg: "bg-sky-50/60",
    badge: "bg-[#0284C7] text-white",
    label: "Informativo",
    accentHex: "#0284C7",
  },
  ALERTA: {
    border: "border-amber-300",
    bg: "bg-amber-50/70",
    badge: "bg-amber-500 text-white",
    label: "Atenção",
    accentHex: "#D97706",
  },
  URGENTE: {
    border: "border-red-300",
    bg: "bg-red-50/70",
    badge: "bg-red-600 text-white",
    label: "Urgente",
    accentHex: "#DC2626",
  },
  SUCESSO: {
    border: "border-emerald-300",
    bg: "bg-emerald-50/70",
    badge: "bg-emerald-600 text-white",
    label: "Novidade",
    accentHex: "#059669",
  },
};

function formatRelativeTimePT(iso: string): string {
  try {
    const diffMs = Date.now() - new Date(iso).getTime();
    if (Number.isNaN(diffMs) || diffMs < 0) return "Agora";
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 1) return "Agora";
    if (mins < 60) return `há ${mins} min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `há ${hours} h`;
    const days = Math.floor(hours / 24);
    if (days === 1) return "Ontem";
    return `há ${days} dias`;
  } catch {
    return "";
  }
}

export function DashboardView({
  user,
  refreshKey,
  flamengoTheme = false,
  onToggleFlamengoTheme,
  onNavigate,
  onSelectTecnico,
  onOpenNewClient,
  onOpenOrientacao,
}: DashboardProps) {
  const isAbner = isAbnerUser(user);
  const flaActive = isAbner && flamengoTheme;

  const [data, setData] = useState<DashboardData | null>(() =>
    getCached<DashboardData>("/api/dashboard")
  );
  const [loading, setLoading] = useState(() => !getCached("/api/dashboard"));

  // Feed exclusivo de notícias e jogos do Flamengo (somente carregado para abner.fontes)
  const [flaFeed, setFlaFeed] = useState<FlamengoFeedPayload | null>(() =>
    flaActive ? getCached<FlamengoFeedPayload>("/api/flamengo-news") : null
  );
  const [flaLoading, setFlaLoading] = useState(false);
  const [flaExpanded, setFlaExpanded] = useState(false);
  const [flaCollapsed, setFlaCollapsed] = useState(false);

  async function loadFlamengoFeed(force = false) {
    if (!flaActive) return;
    setFlaLoading(true);
    try {
      const url = force ? "/api/flamengo-news?force=1" : "/api/flamengo-news";
      if (force) invalidateCache("/api/flamengo-news");
      const res = await cachedFetch<FlamengoFeedPayload>(url, { force });
      if (res) setFlaFeed(res);
    } catch {
      // ignora silenciosamente se rede externa oscilar
    } finally {
      setFlaLoading(false);
    }
  }

  useEffect(() => {
    if (flaActive) {
      loadFlamengoFeed(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flaActive]);

  // Modal de Novo/Editar Aviso ou Orientação Passo a Passo (Admin / Líder)
  const canPostAviso = user.perfil === "ADMIN" || user.perfil === "LIDER";
  const [orientSearch, setOrientSearch] = useState("");
  const [showAvisoModal, setShowAvisoModal] = useState(false);
  const [editingAvisoId, setEditingAvisoId] = useState<number | null>(null);
  const [avCategoria, setAvCategoria] = useState<"AVISO" | "ORIENTACAO">("AVISO");
  const [avTitulo, setAvTitulo] = useState("");
  const [avConteudo, setAvConteudo] = useState("");
  const [avPassos, setAvPassos] = useState<string[]>(["", ""]);
  const [avTipo, setAvTipo] = useState<AvisoItem["tipo"]>("INFO");
  const [avFixado, setAvFixado] = useState(false);
  const [avImagem, setAvImagem] = useState("");
  const [avSaving, setAvSaving] = useState(false);
  const [avError, setAvError] = useState<string | null>(null);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  // Modal de Leitura Interativa da Orientação (Passo a Passo com check visual)
  const [readingAviso, setReadingAviso] = useState<AvisoItem | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  // Subtextos rotativos animados no Hero de boas-vindas (ciclo limpo sem vazamento)
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [phraseExiting, setPhraseExiting] = useState(false);

  useEffect(() => {
    let swapTimer: ReturnType<typeof setTimeout> | undefined;
    const holdTimer = setTimeout(() => {
      setPhraseExiting(true);
      swapTimer = setTimeout(() => {
        setPhraseIdx((prev) => prev + 1);
        setPhraseExiting(false);
      }, 330);
    }, 4500);

    return () => {
      clearTimeout(holdTimer);
      if (swapTimer) clearTimeout(swapTimer);
    };
  }, [phraseIdx]);

  function openNewMuralItem(cat: "AVISO" | "ORIENTACAO") {
    setEditingAvisoId(null);
    setAvCategoria(cat);
    setAvTitulo("");
    setAvConteudo("");
    setAvPassos(cat === "ORIENTACAO" ? ["", "", ""] : []);
    setAvTipo("INFO");
    setAvFixado(false);
    setAvImagem("");
    setAvError(null);
    setShowAvisoModal(true);
  }

  function openEditMuralItem(av: AvisoItem) {
    setEditingAvisoId(av.id);
    setAvCategoria(av.categoria || (av.passos && av.passos.length > 0 ? "ORIENTACAO" : "AVISO"));
    setAvTitulo(av.titulo);
    setAvConteudo(av.conteudo || "");
    setAvPassos(av.passos && av.passos.length > 0 ? [...av.passos] : [""]);
    setAvTipo(av.tipo);
    setAvFixado(Boolean(av.fixado));
    setAvImagem(av.imagem_url || "");
    setAvError(null);
    setShowAvisoModal(true);
  }

  function openReader(av: AvisoItem) {
    setReadingAviso(av);
    setCheckedSteps({});
  }

  async function loadDashboard(force = false) {
    try {
      const d = await cachedFetch<DashboardData>("/api/dashboard", { force });
      if (d) setData(d);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard(Boolean(refreshKey));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      setAvError("A imagem deve ter no máximo 1,5 MB.");
      return;
    }
    setAvError(null);
    const reader = new FileReader();
    reader.onload = () => setAvImagem(String(reader.result || ""));
    reader.readAsDataURL(file);
  }

  async function handlePublishAviso(e: React.FormEvent) {
    e.preventDefault();
    setAvError(null);
    const cleanPassos =
      avCategoria === "ORIENTACAO"
        ? avPassos.map((p) => p.trim()).filter(Boolean)
        : [];
    if (avCategoria === "ORIENTACAO" && cleanPassos.length === 0) {
      setAvError("Adicione pelo menos 1 passo na orientação.");
      return;
    }
    setAvSaving(true);
    try {
      const res = await fetch("/api/avisos", {
        method: editingAvisoId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingAvisoId || undefined,
          categoria: avCategoria,
          titulo: avTitulo,
          conteudo: avConteudo || null,
          passos: cleanPassos,
          imagem_url: avImagem || null,
          tipo: avTipo,
          fixado: avFixado,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setAvError(d.error || "Erro ao publicar.");
        return;
      }
      setEditingAvisoId(null);
      setAvTitulo("");
      setAvConteudo("");
      setAvPassos(["", ""]);
      setAvImagem("");
      setAvTipo("INFO");
      setAvFixado(false);
      setShowAvisoModal(false);
      invalidateCache("/api/dashboard");
      await loadDashboard(true);
    } finally {
      setAvSaving(false);
    }
  }

  async function handleDeleteAviso(id: number) {
    if (!confirm("Remover este aviso do mural do suporte?")) return;
    await fetch(`/api/avisos?id=${id}`, { method: "DELETE" });
    invalidateCache("/api/dashboard");
    await loadDashboard(true);
  }

  if (loading || !data) {
    return <DashboardSkeleton />;
  }

  const k = data.kpi;
  const avisosAll = data.avisos || [];
  const onlyAvisos = avisosAll.filter(
    (av) => av.categoria !== "ORIENTACAO" && (!av.passos || av.passos.length === 0)
  );
  const legacyOrientacoes = avisosAll.filter(
    (av) => av.categoria === "ORIENTACAO" || (av.passos && av.passos.length > 0)
  );
  const orientacoesKb = data.orientacoesKb || [];
  const totalOrientacoes = orientacoesKb.length + legacyOrientacoes.length;
  const hasUrgentAviso = onlyAvisos.some((a) => a.tipo === "URGENTE");
  const orientQuery = orientSearch.trim().toLowerCase();
  const filteredOrientKb = orientQuery
    ? orientacoesKb.filter(
        (o) =>
          o.titulo.toLowerCase().includes(orientQuery) ||
          o.categoria.toLowerCase().includes(orientQuery) ||
          (o.sistema_sigla || "").toLowerCase().includes(orientQuery)
      )
    : orientacoesKb;
  const filteredLegacyOrient = orientQuery
    ? legacyOrientacoes.filter((av) => av.titulo.toLowerCase().includes(orientQuery))
    : legacyOrientacoes;
  const firstName = user.nome.trim().split(/\s+/)[0] || user.nome;

  const topFlaHeadline =
    flaActive && flaFeed?.noticias?.[0]?.titulo
      ? `Mengão ao vivo: ${flaFeed.noticias[0].titulo}`
      : null;

  const rotatingPhrases = [
    ...(topFlaHeadline ? [topFlaHeadline] : []),
    data.mensagemRotina,
    `${k.municipios_unicos ?? 0} municípios únicos e ${k.clientes_ativos ?? 0} vínculos ativos centralizados sob gestão do setor.`,
    "Consulte acessos protegidos, módulos por prefeitura e guias passo a passo em um único lugar.",
    "Acompanhe viagens, encaixes da equipe e pendências no Radar sem perder nenhum prazo.",
    (k.pendencias_abertas ?? 0) > 0
      ? `Há ${k.pendencias_abertas} pendência(s) aberta(s) no setor — acompanhe no Calendário ou no Radar.`
      : "Tudo em dia! Nenhuma pendência em atraso no momento.",
  ];
  const activePhraseIdx = phraseIdx % rotatingPhrases.length;

  return (
    <div className="space-y-6 pb-16">
      {/* CAPA FOTOGRÁFICA DE BOAS-VINDAS (Tema Exclusivo Flamengo com Estádio + Escudo + Máscara para abner.fontes) */}
      <section
        className={`relative overflow-hidden rounded-2xl border shadow-sm min-h-[218px] ${
          flaActive ? "border-[#C8102E]/40" : "border-slate-200"
        }`}
      >
        {/* Faixa superior fina Rubro-Negra (exclusiva do tema Flamengo) */}
        {flaActive && (
          <div className="relative z-20 flex h-1.5 w-full">
            <div className="w-1/2 bg-[#C8102E]" />
            <div className="w-1/2 bg-[#111115]" />
          </div>
        )}

        {/* Fotografia de fundo */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={flaActive ? "/images/hero-flamengo.jpg" : "/images/hero-escritorio.jpg"}
          alt={
            flaActive
              ? "Estádio Rubro-Negro — Central de Gestão Técnica"
              : "Central de Gestão Técnica Martinez & Carvalho"
          }
          className="absolute inset-0 w-full h-full object-cover object-center"
        />

        {/* Máscara fotográfica por cima da imagem */}
        {flaActive ? (
          <>
            {/* Máscara Rubro-Negra (carmesim + preto fosco para contraste nítido e clima de estádio) */}
            <div
              className="absolute inset-0"
              style={{ backgroundColor: "rgba(150, 12, 28, 0.36)" }}
            />
            <div
              className="absolute inset-0"
              style={{ backgroundColor: "rgba(10, 8, 10, 0.56)" }}
            />
            {/* Escudo oficial em marca d'água discreta no fundo à direita */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/flamengo-escudo.png"
              alt=""
              aria-hidden="true"
              className="pointer-events-none select-none hidden md:block absolute right-10 -bottom-6 w-48 h-48 object-contain opacity-[0.14]"
            />
          </>
        ) : (
          <div className="absolute inset-0 bg-[#0B1524]/60" />
        )}

        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 min-h-[212px]">
          {/* Esquerda: Escudo (só Abner) + Título principal fixo + subtextos animados */}
          <div className="space-y-3.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-200">
              <span>Fiorilli | Martinez &amp; Carvalho</span>
              <span className="text-slate-400">·</span>
              <span>{getTodayLabelPT()}</span>
              {flaActive && (
                <>
                  <span className="text-red-400">·</span>
                  <span className="text-red-300 font-bold">Nação Rubro-Negra</span>
                </>
              )}
            </div>

            <div className="flex items-start gap-4">
              {flaActive && (
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#111115]/85 border border-red-500/45 p-2 flex items-center justify-center shrink-0 shadow-lg mt-0.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/flamengo-escudo.png"
                    alt="Escudo Clube de Regatas do Flamengo"
                    className="w-full h-full object-contain drop-shadow"
                  />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
                  {getGreetingByHour()}, {firstName}.
                </h1>

                {/* Subtexto animado (entra e sai trocando frases reais da operação e manchete do Mengão) */}
                <div
                  className={`mt-2.5 pl-3 border-l-2 min-h-[24px] flex items-center overflow-hidden ${
                    flaActive ? "border-[#E11D48]" : "border-sky-400"
                  }`}
                >
                  <p
                    key={activePhraseIdx}
                    className={`text-xs sm:text-sm text-slate-100 font-normal leading-relaxed ${
                      phraseExiting ? "cm-phrase-exit" : "cm-phrase-enter"
                    }`}
                  >
                    {rotatingPhrases[activePhraseIdx]}
                  </p>
                </div>
              </div>
            </div>

            {/* Botão direto para Agenda + Indicadores das frases + Toggle discreto para o Abner */}
            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate("agenda")}
                className={
                  flaActive
                    ? "inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold bg-[#C8102E] hover:bg-[#A60D26] text-white shadow-sm transition-colors"
                    : "cm-hero-cta inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold shadow-sm transition-colors"
                }
              >
                <CalendarDays className="w-3.5 h-3.5" />
                Abrir Agenda &amp; Viagens
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              {isAbner && onToggleFlamengoTheme && (
                <button
                  type="button"
                  onClick={onToggleFlamengoTheme}
                  className="cm-hero-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-[11px] font-semibold hover:bg-black/80 transition-colors"
                  title="Alternar entre Tema Exclusivo Flamengo e Tema Padrão"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/flamengo-escudo.png"
                    alt=""
                    className="w-3.5 h-3.5 object-contain"
                  />
                  {flaActive ? "Tema Padrão" : "Ativar Tema Flamengo"}
                </button>
              )}

              <div className="flex items-center gap-1.5">
                {rotatingPhrases.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setPhraseExiting(false);
                      setPhraseIdx(idx);
                    }}
                    title={`Frase ${idx + 1}`}
                    className={`h-1 rounded-full transition-all duration-300 ${
                      idx === activePhraseIdx
                        ? flaActive
                          ? "w-6 bg-[#E11D48]"
                          : "w-6 bg-white"
                        : "w-2 bg-white/35 hover:bg-white/65"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Direita: Faixa sólida de números do setor */}
          <div
            className={`cm-hero-panel rounded-xl border divide-x divide-white/15 grid grid-cols-3 shrink-0 overflow-hidden ${
              flaActive ? "border-red-500/35" : "border-white/15"
            }`}
          >
            <button
              type="button"
              onClick={() => onNavigate("SIS")}
              className="px-4 sm:px-5 py-3 text-left hover:bg-white/10 transition-colors"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                Municípios
              </p>
              <p className="text-2xl font-bold text-white tabular-nums mt-0.5">
                {k.municipios_unicos ?? 0}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("acessos")}
              className="px-4 sm:px-5 py-3 text-left hover:bg-white/10 transition-colors"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                Vínculos
              </p>
              <p className="text-2xl font-bold text-white tabular-nums mt-0.5">
                {k.clientes_ativos ?? 0}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("pendencias")}
              className="px-4 sm:px-5 py-3 text-left hover:bg-white/10 transition-colors"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                Pendências
                {(k.pendencias_abertas ?? 0) > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </p>
              <p className="text-2xl font-bold text-white tabular-nums mt-0.5">
                {k.pendencias_abertas ?? 0}
              </p>
            </button>
          </div>
        </div>
      </section>

      {/* PAINEL EXCLUSIVO: NOTÍCIAS & JOGOS DO FLAMENGO AO VIVO (Somente para abner.fontes!) */}
      {flaActive && (
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="h-1 w-full bg-[#C8102E]" />
          <div className="bg-[#111115] text-white px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <div className="flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/flamengo-escudo.png"
                  alt="Flamengo"
                  className="w-7 h-7 object-contain shrink-0"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-extrabold tracking-tight text-white">
                      Central do Mengão
                    </h2>
                    <span className="px-2 py-0.5 rounded bg-[#C8102E] text-white text-[9.5px] font-extrabold uppercase tracking-wider">
                      Ao vivo
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Notícias em tempo real e agenda do Flamengo — painel exclusivo do líder
                  </p>
                </div>
              </div>

              {/* Pílulas de Classificação + Último / Próximo Jogo da API ESPN */}
              <div className="flex flex-wrap items-center gap-2">
                {flaFeed?.classificacao && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 text-[11px] font-bold text-amber-300">
                    <Trophy className="w-3.5 h-3.5" />
                    {flaFeed.classificacao}
                  </span>
                )}
                {flaFeed?.ultimoJogo && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 text-[11px] text-slate-200">
                    <span
                      className={`w-4 h-4 rounded text-[9.5px] font-extrabold inline-flex items-center justify-center ${
                        flaFeed.ultimoJogo.resultado === "V"
                          ? "bg-emerald-600 text-white"
                          : flaFeed.ultimoJogo.resultado === "D"
                            ? "bg-red-600 text-white"
                            : "bg-amber-500 text-slate-950"
                      }`}
                    >
                      {flaFeed.ultimoJogo.resultado}
                    </span>
                    <span className="font-bold">{flaFeed.ultimoJogo.placar}</span>
                    <span className="text-slate-400">vs {flaFeed.ultimoJogo.adversario}</span>
                  </span>
                )}
                {flaFeed?.proximoJogo && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#C8102E]/25 border border-[#C8102E]/50 text-[11px] text-red-100">
                    <span className="font-bold text-red-300">Próx.:</span>
                    <span className="font-semibold">
                      {flaFeed.proximoJogo.mandante
                        ? `FLA × ${flaFeed.proximoJogo.adversario}`
                        : `${flaFeed.proximoJogo.adversario} × FLA`}
                    </span>
                    <span className="text-red-200/80">· {flaFeed.proximoJogo.dataLabel}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => loadFlamengoFeed(true)}
                disabled={flaLoading}
                title="Atualizar notícias do Flamengo"
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${flaLoading ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline">Atualizar</span>
              </button>
              <button
                type="button"
                onClick={() => setFlaCollapsed((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
              >
                {flaCollapsed ? (
                  <>
                    Expandir <ChevronDown className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    Ocultar <ChevronUp className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>

          {!flaCollapsed && (
            <div className="p-4 space-y-3">
              {flaLoading && (!flaFeed || flaFeed.noticias.length === 0) ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 animate-pulse">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-24 rounded-xl bg-slate-100" />
                  ))}
                </div>
              ) : flaFeed && flaFeed.noticias.length > 0 ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                    {flaFeed.noticias
                      .slice(0, flaExpanded ? 8 : 4)
                      .map((item) => (
                        <a
                          key={item.id}
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group rounded-xl border border-slate-200 hover:border-[#C8102E] bg-slate-50/70 hover:bg-red-50/30 transition-all overflow-hidden flex items-stretch"
                        >
                          <div className="w-1 shrink-0 bg-[#C8102E]" />
                          <div className="p-3 flex-1 min-w-0 flex flex-col justify-between gap-2">
                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <span className="font-extrabold uppercase tracking-wide text-[#C8102E] truncate">
                                {item.fonte}
                              </span>
                              <span className="text-slate-400 shrink-0">
                                {formatRelativeTimePT(item.publicadoEm)}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-slate-900 group-hover:text-[#C8102E] leading-snug line-clamp-3 transition-colors">
                              {item.titulo}
                            </p>
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-500 group-hover:text-[#C8102E]">
                              Ler matéria <ExternalLink className="w-3 h-3" />
                            </span>
                          </div>
                        </a>
                      ))}
                  </div>
                  {flaFeed.noticias.length > 4 && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setFlaExpanded((v) => !v)}
                        className="text-[11px] font-bold text-[#C8102E] hover:underline inline-flex items-center gap-1"
                      >
                        <Newspaper className="w-3.5 h-3.5" />
                        {flaExpanded
                          ? "Mostrar menos notícias"
                          : `Ver mais notícias (${flaFeed.noticias.length})`}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                  Não foi possível carregar as notícias agora. Clique em <strong>Atualizar</strong> para tentar novamente.
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* BLOCO DUPLO SIMÉTRICO (50/50 alinhado com a grade de 4 sistemas abaixo): QUADRO DE AVISOS + ORIENTAÇÕES & GUIAS */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* BLOCO 1 — QUADRO DE AVISOS (Destaque próprio, sem misturar rotina fixa) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div
            className="h-1.5 w-full shrink-0"
            style={{ backgroundColor: hasUrgentAviso ? "#DC2626" : "#D97706" }}
          />
          <div
            className={`px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-3 ${
              hasUrgentAviso ? "bg-red-50/70" : "bg-amber-50/70"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm ${
                  hasUrgentAviso ? "bg-red-600" : "bg-amber-500"
                }`}
              >
                <Megaphone className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-extrabold text-[#0F294A] truncate">
                    Quadro de Avisos
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                      hasUrgentAviso
                        ? "bg-red-600 text-white"
                        : onlyAvisos.length > 0
                          ? "bg-amber-500 text-white"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {onlyAvisos.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 truncate">
                  Comunicados oficiais e alertas da coordenação
                </p>
              </div>
            </div>

            {canPostAviso && (
              <button
                type="button"
                onClick={() => openNewMuralItem("AVISO")}
                className="px-3 py-1.5 rounded-lg bg-[#0F294A] hover:bg-[#163A66] text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors shrink-0 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Novo Aviso
              </button>
            )}
          </div>

          {/* Corpo do Quadro de Avisos (somente avisos reais publicados) */}
          <div className="p-4 flex-1 flex flex-col">
            {onlyAvisos.length === 0 ? (
              <div className="flex-1 min-h-[188px] rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 flex flex-col items-center justify-center text-center gap-2">
                <span className="w-11 h-11 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center">
                  <Megaphone className="w-5 h-5" />
                </span>
                <p className="text-xs font-bold text-slate-700">
                  Nenhum aviso publicado no momento
                </p>
                <p className="text-[11px] text-slate-500 max-w-sm leading-relaxed">
                  Comunicados importantes, prazos e avisos com imagem publicados pela liderança aparecerão em destaque neste quadro.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                {onlyAvisos.map((av, idx) => {
                  const st = AVISO_STYLES[av.tipo] || AVISO_STYLES.INFO;
                  const isSpotlight = idx === 0 || Boolean(av.fixado) || av.tipo === "URGENTE";
                  return (
                    <article
                      key={av.id}
                      className={`rounded-xl border ${st.border} ${st.bg} overflow-hidden flex items-stretch ${
                        isSpotlight ? "shadow-sm" : ""
                      }`}
                    >
                      <div
                        className="w-1.5 shrink-0"
                        style={{ backgroundColor: st.accentHex }}
                      />
                      <div
                        className={`flex-1 min-w-0 flex flex-col gap-2 ${
                          isSpotlight ? "p-3.5" : "p-3"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[9.5px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-md ${st.badge}`}
                            >
                              {st.label}
                            </span>
                            {Boolean(av.fixado) && (
                              <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-md bg-[#0F294A] text-white inline-flex items-center gap-1">
                                <Pin className="w-2.5 h-2.5" /> Fixado
                              </span>
                            )}
                            <span className="text-[10.5px] text-slate-500 font-medium">
                              {av.autor_nome} · {formatDateTimeBR(av.criado_em)}
                            </span>
                          </div>
                          {canPostAviso && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditMuralItem(av)}
                                title="Editar aviso"
                                className="p-1 text-slate-400 hover:text-[#0284C7] rounded"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAviso(av.id)}
                                title="Remover aviso"
                                className="p-1 text-slate-400 hover:text-red-600 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div
                          className={
                            av.imagem_url
                              ? "grid grid-cols-1 sm:grid-cols-12 gap-3 items-start"
                              : "space-y-1"
                          }
                        >
                          <div className={av.imagem_url ? "sm:col-span-8 space-y-1" : "space-y-1"}>
                            <h3
                              className={`${
                                isSpotlight ? "text-[13px]" : "text-xs"
                              } font-extrabold text-slate-900 leading-snug`}
                            >
                              {av.titulo}
                            </h3>
                            {av.conteudo && (
                              <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                                {av.conteudo}
                              </p>
                            )}
                          </div>

                          {av.imagem_url && (
                            <button
                              type="button"
                              onClick={() => setZoomImage(av.imagem_url!)}
                              className="sm:col-span-4 block w-full overflow-hidden rounded-lg border border-slate-200 bg-white hover:opacity-95 transition-opacity"
                              title="Clique para ampliar a imagem"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={av.imagem_url}
                                alt={av.titulo}
                                className="w-full h-24 object-cover"
                              />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* BLOCO 2 — ORIENTAÇÕES & GUIAS PASSO A PASSO (Mesma geometria e alinhamento visual) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="h-1.5 w-full bg-[#0284C7] shrink-0" />
          <div className="px-5 py-3.5 border-b border-slate-200/80 bg-sky-50/50 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#0284C7] text-white flex items-center justify-center shrink-0 shadow-sm">
                <BookMarked className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-extrabold text-[#0F294A] truncate">
                    Orientações &amp; Guias
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-sky-100 text-[#0284C7] text-[10px] font-extrabold shrink-0">
                    {totalOrientacoes}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 truncate">
                  Procedimentos passo a passo para consulta rápida
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {canPostAviso && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenOrientacao
                      ? onOpenOrientacao("NEW")
                      : openNewMuralItem("ORIENTACAO")
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Guia
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate("conhecimento")}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
                title="Abrir Base de Conhecimento completa"
              >
                Ver todos →
              </button>
            </div>
          </div>

          <div className="p-4 flex-1 flex flex-col gap-2.5">
            {totalOrientacoes > 4 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={orientSearch}
                  onChange={(e) => setOrientSearch(e.target.value)}
                  placeholder="Filtrar orientações por título ou módulo..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
            )}

            {totalOrientacoes === 0 ? (
              <div className="flex-1 min-h-[188px] flex flex-col items-center justify-center text-center p-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 gap-2">
                <span className="w-11 h-11 rounded-full bg-sky-100 text-[#0284C7] flex items-center justify-center">
                  <ListChecks className="w-5 h-5" />
                </span>
                <p className="text-xs font-bold text-slate-700">
                  Nenhuma orientação cadastrada ainda
                </p>
                <p className="text-[11px] text-slate-500 max-w-sm">
                  Guias passo a passo da Base de Conhecimento aparecerão aqui para consulta rápida da equipe.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5">
                {filteredOrientKb.map((o) => {
                  const sysVis = o.sistema_sigla ? SYS_VISUAL[o.sistema_sigla] : null;
                  return (
                    <button
                      key={`kb-${o.id}`}
                      type="button"
                      onClick={() =>
                        onOpenOrientacao
                          ? onOpenOrientacao(o.id)
                          : onNavigate("conhecimento")
                      }
                      className="w-full text-left px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-sky-50/80 border border-slate-200 hover:border-sky-300 transition-all flex items-center justify-between gap-3 group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white"
                          style={{ backgroundColor: sysVis ? sysVis.color : "#0284C7" }}
                        >
                          <ListChecks className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 group-hover:text-[#0284C7] leading-snug truncate transition-colors">
                            {o.titulo}
                          </p>
                          <p className="text-[10.5px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded font-bold text-[9.5px] ${
                                sysVis ? sysVis.softBadge : "bg-sky-100 text-sky-800"
                              }`}
                            >
                              {o.sistema_sigla || "GERAL"}
                            </span>
                            <span className="font-semibold text-slate-700">{o.categoria}</span>
                            <span>·</span>
                            <span>{o.total_passos} passos</span>
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0284C7] group-hover:translate-x-0.5 shrink-0 transition-all" />
                    </button>
                  );
                })}

                {filteredLegacyOrient.map((av) => {
                  const passos = av.passos || [];
                  return (
                    <div
                      key={`av-or-${av.id}`}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-sky-50/80 border border-slate-200 hover:border-sky-300 transition-all flex items-center justify-between gap-2 group"
                    >
                      <button
                        type="button"
                        onClick={() => openReader(av)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <span className="w-8 h-8 rounded-lg bg-[#0F294A] text-white flex items-center justify-center shrink-0">
                          <ListChecks className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 group-hover:text-[#0284C7] truncate">
                            {av.titulo}
                          </p>
                          <p className="text-[10.5px] text-slate-500 mt-0.5">
                            Guia rápido · {passos.length} passos
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {canPostAviso && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditMuralItem(av)}
                              title="Editar"
                              className="p-1 text-slate-400 hover:text-[#0284C7]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAviso(av.id)}
                              title="Remover"
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0284C7]" />
                      </div>
                    </div>
                  );
                })}

                {orientQuery &&
                  filteredOrientKb.length === 0 &&
                  filteredLegacyOrient.length === 0 && (
                    <p className="text-center text-xs text-slate-400 py-4">
                      Nenhuma orientação encontrada para &ldquo;{orientSearch}&rdquo;.
                    </p>
                  )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4 CARTÕES DOS SISTEMAS COM FOTOGRAFIA REAL + MÁSCARA DA COR DE CADA SETOR */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-extrabold text-[#0F294A] uppercase tracking-wider">
            Sistemas Atendidos
          </h2>
          <span className="text-[11px] text-slate-500">
            Selecione um setor para consultar municípios, módulos e acessos
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {data.sistemas.map((sys) => {
            const ativos = sys.total_ativos ?? 0;
            const web = sys.total_web ?? 0;
            const webPct = ativos > 0 ? Math.round((web / ativos) * 100) : 0;
            const vis = SYS_VISUAL[sys.sigla] || SYS_VISUAL.SIS;
            const photoSrc = SYS_PHOTO[sys.sigla] || "/images/hero-escritorio.jpg";
            return (
              <button
                key={sys.id}
                onClick={() => onNavigate(sys.sigla)}
                className="group text-left bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all overflow-hidden flex flex-col justify-between"
              >
                {/* Capa fotográfica real com máscara sólida da cor de cada sistema */}
                <div
                  className="relative h-32 w-full overflow-hidden bg-slate-200 border-b-[3px]"
                  style={{ borderBottomColor: vis.color }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoSrc}
                    alt={sys.nome}
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                  />
                  {/* Máscara de cor característica do setor (suaviza levemente no hover) */}
                  <div
                    className="absolute inset-0 transition-opacity duration-300 group-hover:opacity-80"
                    style={{ backgroundColor: vis.maskBg }}
                  />
                  {/* Véu escuro discreto para leitura nítida da sigla e nome na imagem */}
                  <div className="absolute inset-0 bg-slate-950/25" />

                  {/* Selo do setor + nome sobre a imagem */}
                  <div className="absolute inset-0 p-3.5 flex flex-col justify-between text-white">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white shadow-sm"
                        style={{ backgroundColor: vis.color }}
                      >
                        {SYS_ICON[sys.sigla] || <Building2 className="w-4 h-4" />}
                      </span>
                      <span className="cm-hero-pill px-2.5 py-0.5 rounded-md text-[10.5px] font-extrabold tracking-wider uppercase">
                        {sys.sigla}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold leading-tight drop-shadow-sm">
                        {sys.nome}
                      </h3>
                      <p className="text-[11px] text-white/90 truncate drop-shadow-sm">
                        {sys.descricao}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Conteúdo com presença visual e contadores bem legíveis */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                        {ativos}
                      </span>
                      <span className="text-xs font-medium text-slate-500">municípios</span>
                    </div>
                    <span
                      className="inline-flex items-center gap-1 text-xs font-bold group-hover:translate-x-0.5 transition-transform"
                      style={{ color: vis.color }}
                    >
                      Abrir <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>

                  <div className="space-y-2">
                    {/* Barra sólida limpa na cor do setor */}
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${webPct}%`, backgroundColor: vis.color }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] pt-0.5">
                      <span className={`px-2 py-0.5 rounded-md font-bold ${vis.softBadge}`}>
                        Web {web}
                      </span>
                      <span className="text-slate-600 font-medium">
                        Desk <strong className="text-slate-900">{sys.total_desktop ?? 0}</strong>
                      </span>
                      <span className="text-slate-600 font-medium">
                        DC <strong className="text-slate-900">{sys.total_datacenter ?? 0}</strong>
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* EQUIPE TÉCNICA (Cores sólidas vivas, sem gradientes — sempre abaixo dos sistemas) */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-sky-100 text-[#0284C7] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </span>
            <h2 className="text-xs font-extrabold text-[#0F294A] uppercase tracking-wider">
              Equipe Técnica
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10.5px] font-bold">
              {data.tecnicos.length} membros
            </span>
          </div>
          {(user.perfil === "ADMIN" || user.permissoes.gerenciar_usuarios) && (
            <button
              onClick={() => onNavigate("equipe")}
              className="text-xs font-bold text-[#0284C7] hover:underline"
            >
              Gerenciar equipe →
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3">
          {data.tecnicos.map((tec, idx) => {
            const canClick =
              user.perfil === "ADMIN" ||
              user.perfil === "LIDER" ||
              tec.id === user.tecnicoId;
            const pendCount = tec.pendencias_abertas ?? 0;
            const isMe = tec.id === user.tecnicoId;
            const avatarBg = AVATAR_SOLIDS[idx % AVATAR_SOLIDS.length];
            const inner = (
              <>
                <span
                  className="w-9 h-9 rounded-full text-white text-xs font-extrabold flex items-center justify-center shrink-0 shadow-sm"
                  style={{ backgroundColor: avatarBg }}
                >
                  {tec.nome
                    .split(" ")
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <p className="text-xs font-bold text-slate-900 leading-tight truncate">
                      {tec.nome}
                    </p>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                        pendCount > 0
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          pendCount > 0 ? "bg-amber-500" : "bg-emerald-500"
                        }`}
                      />
                      {pendCount} pend.
                    </span>
                    {isMe && (
                      <span className="text-[9.5px] font-bold text-[#0284C7]">Você</span>
                    )}
                  </div>
                </div>
              </>
            );

            if (!canClick) {
              return (
                <div
                  key={tec.id}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 select-none"
                >
                  {inner}
                </div>
              );
            }

            return (
              <button
                key={tec.id}
                onClick={() =>
                  tec.id === user.tecnicoId && user.perfil !== "ADMIN" && user.perfil !== "LIDER"
                    ? onNavigate("agenda")
                    : onSelectTecnico(tec.id)
                }
                className={`flex items-center gap-2.5 p-3 rounded-xl border transition-all text-left hover:shadow-sm hover:-translate-y-0.5 ${
                  isMe
                    ? "bg-sky-50/60 border-sky-300 hover:border-[#0284C7]"
                    : "bg-slate-50/80 hover:bg-sky-50/50 border-slate-200 hover:border-sky-300"
                }`}
              >
                {inner}
              </button>
            );
          })}
        </div>
      </section>

      {/* INDICADORES OPERACIONAIS (6 Cartões com cores sólidas limpas e destaque real) */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <KpiCard
          barColor="#0F294A"
          iconBg="bg-slate-200 text-[#0F294A]"
          icon={<Building2 className="w-4 h-4" />}
          label="Municípios Únicos"
          value={k.municipios_unicos ?? 0}
          sub={`${k.clientes_ativos ?? 0} vínculos ativos`}
        />
        <KpiCard
          barColor="#0284C7"
          iconBg="bg-sky-100 text-sky-700"
          icon={<Cloud className="w-4 h-4" />}
          label="Web / Desktop"
          value={`${k.sistemas_web ?? 0} / ${k.sistemas_desktop ?? 0}`}
          sub={`${k.clientes_inativos ?? 0} inativos`}
        />
        <KpiCard
          barColor="#4F46E5"
          iconBg="bg-indigo-100 text-indigo-700"
          icon={<Server className="w-4 h-4" />}
          label="DC Fiorilli / Próprio"
          value={`${k.data_center ?? 0} / ${k.servidor_proprio ?? 0}`}
          sub="Hospedagem ativa"
        />
        <KpiCard
          barColor="#0D9488"
          iconBg="bg-teal-100 text-teal-700"
          icon={<Database className="w-4 h-4" />}
          label="Firebird 5 / 3 / 2.5"
          value={`${k.fb_50 ?? 0} / ${k.fb_30 ?? 0} / ${k.fb_25 ?? 0}`}
          sub={`${k.fb_nao_informado ?? 0} a verificar`}
        />
        <KpiCard
          barColor="#D97706"
          iconBg="bg-amber-100 text-amber-700"
          icon={<KeyRound className="w-4 h-4" />}
          label="Acessos Pendentes"
          value={k.acessos_pendentes ?? 0}
          sub="Aguardando validação"
          onClick={() => onNavigate("acessos")}
        />
        <KpiCard
          barColor={(k.pendencias_vencidas ?? 0) > 0 ? "#DC2626" : "#059669"}
          iconBg={
            (k.pendencias_vencidas ?? 0) > 0
              ? "bg-red-100 text-red-700"
              : "bg-emerald-100 text-emerald-700"
          }
          icon={
            (k.pendencias_vencidas ?? 0) > 0 ? (
              <AlertTriangle className="w-4 h-4" />
            ) : (
              <ClipboardList className="w-4 h-4" />
            )
          }
          label="Pendências Abertas"
          value={k.pendencias_abertas ?? 0}
          sub={
            (k.pendencias_vencidas ?? 0) > 0
              ? `${k.pendencias_vencidas} vencida(s)`
              : `${k.bases_teste_atencao ?? 0} base(s) teste p/ rev.`
          }
          highlight={(k.pendencias_vencidas ?? 0) > 0}
          onClick={() => onNavigate("pendencias")}
        />
      </section>

      {/* Lembrete discreto da rotina diária (fora do Quadro de Avisos) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-white/80 border border-slate-200/80 text-[11.5px] text-slate-500">
        <span className="flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>
            <strong className="text-slate-700 font-semibold">Rotina diária:</strong>{" "}
            {data.mensagemRotina}
          </span>
        </span>
        <button
          type="button"
          onClick={() => onNavigate("bases-teste")}
          className="text-[11px] font-semibold text-[#0284C7] hover:underline shrink-0"
        >
          Ver Bases de Teste →
        </button>
      </div>

      {/* Modal: Publicar Aviso com Texto e/ou Imagem (Admin / Líder) */}
      {showAvisoModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handlePublishAviso}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="bg-[#0F294A] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-amber-300" />
                <div>
                  <h3 className="text-sm font-bold">Publicar Aviso no Dashboard</h3>
                  <p className="text-[11px] text-slate-300">
                    Visível imediatamente para toda a equipe de suporte
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAvisoModal(false)}
                className="p-1 hover:bg-white/10 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto">
              {avError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {avError}
                </div>
              )}

              {/* Tipo de Publicação: Aviso vs Orientação Passo a Passo */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAvCategoria("AVISO")}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    avCategoria === "AVISO"
                      ? "bg-[#0F294A] text-white border-[#0F294A]"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5" /> Aviso Rápido
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAvCategoria("ORIENTACAO");
                    if (avPassos.length === 0) setAvPassos(["", "", ""]);
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    avCategoria === "ORIENTACAO"
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5" /> Orientação (Passo a Passo)
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {avCategoria === "ORIENTACAO" ? "Título da Orientação *" : "Título do Aviso *"}
                </label>
                <input
                  required
                  value={avTitulo}
                  onChange={(e) => setAvTitulo(e.target.value)}
                  placeholder={
                    avCategoria === "ORIENTACAO"
                      ? "Ex.: Como atualizar o SISWEB no Data Center / Passo a passo e-SUS"
                      : "Ex.: Nova versão do SISWEB liberada / Atenção ao prazo do e-SUS"
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {avCategoria === "AVISO" ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tipo / Destaque
                    </label>
                    <select
                      value={avTipo}
                      onChange={(e) => setAvTipo(e.target.value as AvisoItem["tipo"])}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="INFO">Informativo (Azul)</option>
                      <option value="ALERTA">Atenção (Amarelo)</option>
                      <option value="URGENTE">Urgente (Vermelho)</option>
                      <option value="SUCESSO">Novidade (Verde)</option>
                    </select>
                  </div>
                ) : (
                  <div className="flex items-center text-[11px] text-indigo-700 bg-indigo-50 rounded-lg px-3 py-2 font-medium">
                    Os técnicos podem marcar os passos conforme executam.
                  </div>
                )}
                <div className="flex items-center">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={avFixado}
                      onChange={(e) => setAvFixado(e.target.checked)}
                    />
                    Fixar no topo do mural
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {avCategoria === "ORIENTACAO"
                    ? "Resumo / Observação inicial (opcional)"
                    : "Mensagem / Texto do Aviso"}
                </label>
                <textarea
                  rows={2}
                  value={avConteudo}
                  onChange={(e) => setAvConteudo(e.target.value)}
                  placeholder={
                    avCategoria === "ORIENTACAO"
                      ? "Contexto breve ou pré-requisito antes de iniciar os passos..."
                      : "Escreva as orientações ou comunicado para os técnicos..."
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              {/* Editor de Passos Numerados (quando for Orientação) */}
              {avCategoria === "ORIENTACAO" && (
                <div className="bg-indigo-50/50 border border-indigo-200/80 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-indigo-900 flex items-center gap-1.5">
                      <ListChecks className="w-3.5 h-3.5" /> Etapas do Passo a Passo
                    </span>
                    <button
                      type="button"
                      onClick={() => setAvPassos((prev) => [...prev, ""])}
                      className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Adicionar Passo
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {avPassos.map((step, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          value={step}
                          onChange={(e) =>
                            setAvPassos((prev) =>
                              prev.map((v, i) => (i === idx ? e.target.value : v))
                            )
                          }
                          placeholder={`Descreva o passo ${idx + 1}...`}
                          className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                        />
                        {avPassos.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setAvPassos((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                            title="Remover passo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Imagem (opcional — envie do computador ou cole um link)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <label className="px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0">
                    <Upload className="w-3.5 h-3.5" /> Enviar Imagem
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  <div className="relative flex-1">
                    <ImageIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={avImagem.startsWith("data:") ? "(Imagem carregada do computador)" : avImagem}
                      onChange={(e) => setAvImagem(e.target.value)}
                      placeholder="ou cole uma URL https://..."
                      className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                {avImagem && (
                  <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={avImagem}
                      alt="Prévia do aviso"
                      className="w-full max-h-40 object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setAvImagem("")}
                      className="absolute top-1.5 right-1.5 p-1 bg-slate-900/70 text-white rounded-full"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAvisoModal(false)}
                  className="px-4 py-2 text-xs font-semibold bg-slate-100 text-slate-700 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={avSaving}
                  className="px-5 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white rounded-lg"
                >
                  {avSaving
                    ? "Salvando..."
                    : editingAvisoId
                      ? "Salvar Alterações"
                      : avCategoria === "ORIENTACAO"
                        ? "Publicar Orientação"
                        : "Publicar Aviso"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal Interativo de Leitura do Passo a Passo */}
      {readingAviso && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
          onClick={() => setReadingAviso(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#0F294A] text-white flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/15 px-2 py-0.5 rounded-full">
                  Orientação • Passo a Passo
                </span>
                <h3 className="text-base font-extrabold mt-1 leading-snug">
                  {readingAviso.titulo}
                </h3>
                <p className="text-[11px] text-indigo-100 mt-0.5">
                  Publicado por {readingAviso.autor_nome} • {formatDateTimeBR(readingAviso.criado_em)}
                </p>
              </div>
              <button
                onClick={() => setReadingAviso(null)}
                className="p-1 hover:bg-white/15 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {readingAviso.conteudo && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {readingAviso.conteudo}
                </div>
              )}

              {(() => {
                const steps = readingAviso.passos || [];
                const doneCount = steps.filter((_, i) => checkedSteps[i]).length;
                const pct = steps.length > 0 ? Math.round((doneCount / steps.length) * 100) : 0;
                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0F294A]">
                        Progresso da execução ({doneCount}/{steps.length})
                      </span>
                      <span className="font-bold text-indigo-600">{pct}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="space-y-2">
                      {steps.map((step, i) => {
                        const done = Boolean(checkedSteps[i]);
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() =>
                              setCheckedSteps((prev) => ({ ...prev, [i]: !prev[i] }))
                            }
                            className={`w-full text-left p-3 rounded-xl border flex items-start gap-3 transition-all ${
                              done
                                ? "bg-emerald-50/70 border-emerald-200 text-slate-500"
                                : "bg-white border-slate-200 hover:border-indigo-300 text-slate-800"
                            }`}
                          >
                            <span
                              className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                                done
                                  ? "bg-emerald-500 text-white"
                                  : "bg-indigo-100 text-indigo-700"
                              }`}
                            >
                              {done ? <Check className="w-3.5 h-3.5" /> : i + 1}
                            </span>
                            <span
                              className={`text-xs leading-relaxed ${
                                done ? "line-through" : "font-medium"
                              }`}
                            >
                              {step}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {readingAviso.imagem_url && (
                <button
                  type="button"
                  onClick={() => setZoomImage(readingAviso.imagem_url!)}
                  className="block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={readingAviso.imagem_url}
                    alt={readingAviso.titulo}
                    className="w-full max-h-64 object-contain"
                  />
                </button>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between bg-slate-50/60">
              <button
                type="button"
                onClick={() => setCheckedSteps({})}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Desmarcar todos
              </button>
              <button
                type="button"
                onClick={() => setReadingAviso(null)}
                className="px-4 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox para ampliar imagem do aviso */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
          onClick={() => setZoomImage(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <button
              onClick={() => setZoomImage(null)}
              className="absolute -top-3 -right-3 p-1.5 bg-white text-slate-900 rounded-full shadow-lg"
            >
              <X className="w-5 h-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomImage}
              alt="Imagem ampliada"
              className="max-w-full max-h-[85vh] rounded-xl shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  icon,
  iconBg,
  barColor,
  label,
  value,
  sub,
  highlight,
  onClick,
}: {
  icon: React.ReactNode;
  iconBg: string;
  barColor: string;
  label: string;
  value: string | number;
  sub: string;
  highlight?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={`text-left bg-white rounded-2xl border overflow-hidden shadow-sm transition-all flex items-stretch ${
        highlight ? "border-red-300 bg-red-50/40" : "border-slate-200"
      } ${
        onClick
          ? "hover:border-slate-300 hover:shadow-md hover:-translate-y-0.5 cursor-pointer"
          : ""
      }`}
    >
      {/* Faixa vertical sólida de cor (preservada no Light e Dark Mode, sem gradiente) */}
      <div className="w-1.5 shrink-0" style={{ backgroundColor: barColor }} />
      <div className="p-4 flex-1 min-w-0 flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 truncate">
            {label}
          </div>
          <div className="text-xl font-extrabold text-slate-900 tabular-nums leading-tight mt-0.5">
            {value}
          </div>
          <div
            className={`text-[11px] mt-0.5 truncate ${
              highlight ? "text-red-600 font-semibold" : "text-slate-500"
            }`}
          >
            {sub}
          </div>
        </div>
      </div>
    </Tag>
  );
}

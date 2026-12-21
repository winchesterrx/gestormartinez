"use client";

import React, { useEffect, useState } from "react";
import {
  HeartPulse,
  GraduationCap,
  Users,
  BookOpen,
  ExternalLink,
  Bell,
  Server,
  Cloud,
  Database,
  AlertTriangle,
  ClipboardList,
  HardDrive,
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
} from "lucide-react";
import type {
  ActiveView,
  AtalhoItem,
  AvisoItem,
  SistemaItem,
  TecnicoItem,
  UserSession,
} from "@/types";
import { formatDateTimeBR } from "@/lib/utils";
import { cachedFetch, getCached, invalidateCache } from "@/lib/clientCache";
import { DashboardSkeleton } from "./LoadingSkeletons";

interface DashboardProps {
  user: UserSession;
  refreshKey?: number;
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

const SYS_ICON: Record<string, React.ReactNode> = {
  SIS: <HeartPulse className="w-6 h-6" />,
  SIE: <GraduationCap className="w-6 h-6" />,
  SAS: <Users className="w-6 h-6" />,
  SBB: <BookOpen className="w-6 h-6" />,
};

const AVISO_STYLES: Record<
  AvisoItem["tipo"],
  { border: string; bg: string; badge: string; label: string }
> = {
  INFO: {
    border: "border-sky-200",
    bg: "bg-sky-50/60",
    badge: "bg-sky-600 text-white",
    label: "Informativo",
  },
  ALERTA: {
    border: "border-amber-300",
    bg: "bg-amber-50/70",
    badge: "bg-amber-500 text-white",
    label: "Atenção",
  },
  URGENTE: {
    border: "border-red-300",
    bg: "bg-red-50/70",
    badge: "bg-red-600 text-white",
    label: "Urgente",
  },
  SUCESSO: {
    border: "border-emerald-300",
    bg: "bg-emerald-50/70",
    badge: "bg-emerald-600 text-white",
    label: "Novidade",
  },
};

export function DashboardView({
  user,
  refreshKey,
  onNavigate,
  onSelectTecnico,
  onOpenNewClient,
  onOpenOrientacao,
}: DashboardProps) {
  const [data, setData] = useState<DashboardData | null>(() =>
    getCached<DashboardData>("/api/dashboard")
  );
  const [loading, setLoading] = useState(() => !getCached("/api/dashboard"));

  // Modal de Novo/Editar Aviso ou Orientação Passo a Passo (Admin / Líder)
  const canPostAviso = user.perfil === "ADMIN" || user.perfil === "LIDER";
  const [muralTab, setMuralTab] = useState<"TODOS" | "AVISO" | "ORIENTACAO">("TODOS");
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
  const avisos = data.avisos || [];
  const orientacoesKb = data.orientacoesKb || [];

  return (
    <div className="space-y-6">
      {/* Banner de Rotina + Ações Rápidas */}
      <div className="bg-gradient-to-r from-[#0F294A] via-[#13335C] to-[#0F294A] text-white rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-300/30 flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              Rotina Diária do Suporte
            </p>
            <p className="text-sm font-medium text-white/95 mt-0.5">
              {data.mensagemRotina}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {user.permissoes.cadastrar_clientes && (
            <button
              onClick={() => onOpenNewClient()}
              className="px-3.5 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-sky-500 text-white rounded-lg flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" /> Novo Município
            </button>
          )}
          {canPostAviso && (
            <button
              onClick={() => openNewMuralItem("AVISO")}
              className="px-3.5 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 rounded-lg flex items-center gap-1.5 transition-colors"
            >
              <Megaphone className="w-3.5 h-3.5 text-amber-300" /> Publicar Aviso
            </button>
          )}
        </div>
      </div>

      {/* Mural de Avisos e Orientações (Passo a Passo) da Coordenação */}
      {(avisos.length > 0 || orientacoesKb.length > 0 || canPostAviso) && (
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-50 text-[#0284C7] flex items-center justify-center shrink-0">
                <Megaphone className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#0F294A]">
                  Mural de Avisos e Orientações
                </h2>
                <p className="text-[11px] text-slate-500">
                  Comunicados da coordenação e atalhos diretos para as orientações da Base de Conhecimento
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold">
                {(
                  [
                    ["TODOS", "Todos"],
                    ["AVISO", "Avisos"],
                    ["ORIENTACAO", `Orientações (${orientacoesKb.length})`],
                  ] as const
                ).map(([tabKey, tabLabel]) => (
                  <button
                    key={tabKey}
                    onClick={() => setMuralTab(tabKey)}
                    className={`px-2.5 py-1 rounded-md transition-all ${
                      muralTab === tabKey
                        ? "bg-white text-[#0F294A] shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tabLabel}
                  </button>
                ))}
              </div>

              {canPostAviso && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() =>
                      onOpenOrientacao
                        ? onOpenOrientacao("NEW")
                        : openNewMuralItem("ORIENTACAO")
                    }
                    className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-1.5 shadow-sm"
                  >
                    <ListChecks className="w-3.5 h-3.5" /> Nova Orientação
                  </button>
                  <button
                    onClick={() => openNewMuralItem("AVISO")}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#0F294A] hover:bg-[#163A66] text-white rounded-lg flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Novo Aviso
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Lista Rápida de Orientações da Base de Conhecimento (clicou → vai direto pra aba e abre tudo!) */}
          {(muralTab === "TODOS" || muralTab === "ORIENTACAO") && orientacoesKb.length > 0 && (
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
                  <ListChecks className="w-3.5 h-3.5" /> Orientações Passo a Passo (Base de Conhecimento)
                </span>
                <button
                  onClick={() => onNavigate("conhecimento")}
                  className="text-[11px] font-semibold text-[#0284C7] hover:underline"
                >
                  Ver todas →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {orientacoesKb.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() =>
                      onOpenOrientacao
                        ? onOpenOrientacao(o.id)
                        : onNavigate("conhecimento")
                    }
                    className="text-left p-3 rounded-xl bg-indigo-50/60 hover:bg-indigo-100/70 border border-indigo-200/80 hover:border-indigo-400 transition-all flex items-center justify-between gap-2 group"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="px-1.5 py-0.2 rounded bg-[#0F294A] text-white text-[9.5px] font-bold">
                          {o.sistema_sigla || "GERAL"}
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-white text-indigo-700 border border-indigo-200 text-[9.5px] font-bold">
                          {o.categoria}
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">
                          {o.total_passos} passo{o.total_passos === 1 ? "" : "s"}
                        </span>
                      </div>
                      <p className="text-xs font-extrabold text-[#0F294A] group-hover:text-indigo-700 truncate">
                        {o.titulo}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-indigo-500 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {(() => {
            const visibleAvisos = avisos.filter((av) => {
              const cat = av.categoria || (av.passos && av.passos.length > 0 ? "ORIENTACAO" : "AVISO");
              if (muralTab === "TODOS") return true;
              return cat === muralTab;
            });

            if (visibleAvisos.length === 0 && (muralTab === "AVISO" || orientacoesKb.length === 0)) {
              return (
                <div className="border border-dashed border-slate-200 rounded-xl p-5 text-center text-xs text-slate-500">
                  {muralTab === "ORIENTACAO"
                    ? "Nenhuma orientação passo a passo cadastrada ainda."
                    : "Nenhum aviso publicado no momento."}
                </div>
              );
            }
            if (visibleAvisos.length === 0) return null;

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {visibleAvisos.map((av) => {
                  const st = AVISO_STYLES[av.tipo] || AVISO_STYLES.INFO;
                  const passos = av.passos || [];
                  const isOrientacao = av.categoria === "ORIENTACAO" || passos.length > 0;
                  return (
                    <article
                      key={av.id}
                      className={`rounded-xl border ${
                        isOrientacao ? "border-indigo-200 bg-indigo-50/35" : `${st.border} ${st.bg}`
                      } p-4 flex flex-col justify-between gap-3 transition-shadow hover:shadow-md`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isOrientacao ? (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-600 text-white inline-flex items-center gap-1">
                                <ListChecks className="w-3 h-3" /> Orientação • {passos.length} passo{passos.length === 1 ? "" : "s"}
                              </span>
                            ) : (
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${st.badge}`}
                              >
                                {st.label}
                              </span>
                            )}
                            {Boolean(av.fixado) && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-white inline-flex items-center gap-1">
                                <Pin className="w-2.5 h-2.5" /> Fixado
                              </span>
                            )}
                          </div>
                          {canPostAviso && (
                            <div className="flex items-center gap-0.5">
                              <button
                                onClick={() => openEditMuralItem(av)}
                                title="Editar"
                                className="p-1 text-slate-400 hover:text-[#0284C7] rounded"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteAviso(av.id)}
                                title="Remover"
                                className="p-1 text-slate-400 hover:text-red-600 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {av.titulo}
                        </h3>

                        {av.conteudo && (
                          <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                            {av.conteudo}
                          </p>
                        )}

                        {passos.length > 0 && (
                          <div className="bg-white/90 border border-indigo-100 rounded-lg p-2.5 space-y-1.5">
                            {passos.slice(0, 3).map((step, i) => (
                              <div key={i} className="flex items-start gap-2 text-[11.5px] text-slate-700">
                                <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-700 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                                  {i + 1}
                                </span>
                                <span className="line-clamp-2 leading-snug">{step}</span>
                              </div>
                            ))}
                            {passos.length > 3 && (
                              <p className="text-[10.5px] font-semibold text-indigo-600 pl-6">
                                + {passos.length - 3} etapa{passos.length - 3 === 1 ? "" : "s"}...
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => openReader(av)}
                              className="w-full mt-1 py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors"
                            >
                              Abrir passo a passo completo <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {av.imagem_url && (
                          <button
                            type="button"
                            onClick={() => setZoomImage(av.imagem_url!)}
                            className="block w-full overflow-hidden rounded-lg border border-slate-200 bg-white group"
                            title="Clique para ampliar a imagem"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={av.imagem_url}
                              alt={av.titulo}
                              className="w-full max-h-48 object-cover group-hover:scale-[1.02] transition-transform"
                            />
                          </button>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between text-[10px] text-slate-500">
                        <span className="font-semibold text-slate-700">
                          Por {av.autor_nome}
                        </span>
                        <span>{formatDateTimeBR(av.criado_em)}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            );
          })()}
        </section>
      )}

      {/* 4 Cartões Principais dos Sistemas */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold text-[#0F294A] uppercase tracking-wider">
            Sistemas Atendidos
          </h2>
          <span className="text-xs text-slate-500">
            Selecione um sistema para abrir a matriz de municípios e módulos
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {data.sistemas.map((sys) => (
            <button
              key={sys.id}
              onClick={() => onNavigate(sys.sigla)}
              className="group text-left bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
            >
              <div className="h-1.5 w-full" style={{ backgroundColor: sys.cor }} />
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-sm"
                      style={{ backgroundColor: sys.cor }}
                    >
                      {SYS_ICON[sys.sigla] || <Building2 className="w-5 h-5" />}
                    </div>
                    <span
                      className="text-[11px] font-bold px-2.5 py-0.5 rounded-full text-white"
                      style={{ backgroundColor: sys.cor }}
                    >
                      {sys.sigla}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 group-hover:text-[#0284C7] transition-colors">
                    {sys.nome.toUpperCase()} — {sys.sigla}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{sys.descricao}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <span className="text-2xl font-extrabold text-slate-900">
                        {sys.total_ativos ?? 0}
                      </span>
                      <span className="text-xs text-slate-500 ml-1.5">ativos</span>
                    </div>
                    <span className="text-xs font-semibold text-[#0284C7] flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                      Abrir tabela <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11px] text-slate-500">
                    <span>Web: {sys.total_web ?? 0}</span>
                    <span>Desktop: {sys.total_desktop ?? 0}</span>
                    <span>DC Fiorilli: {sys.total_datacenter ?? 0}</span>
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Equipe Técnica — SEMPRE abaixo dos cartões dos sistemas */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold text-[#0F294A] uppercase tracking-wider">
            Equipe Técnica
          </h2>
          {(user.perfil === "ADMIN" || user.permissoes.gerenciar_usuarios) && (
            <button
              onClick={() => onNavigate("equipe")}
              className="text-xs font-semibold text-[#0284C7] hover:underline"
            >
              Gerenciar equipe
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5">
          {data.tecnicos.map((tec) => {
            const canClick =
              user.perfil === "ADMIN" ||
              user.perfil === "LIDER" ||
              tec.id === user.tecnicoId;
            const inner = (
              <>
                <span className="w-7 h-7 rounded-full bg-[#0F294A] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  {tec.nome
                    .split(" ")
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <div>
                  <p className="text-xs font-bold text-slate-800 leading-tight">
                    {tec.nome}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {tec.pendencias_abertas ?? 0} pend.
                  </p>
                </div>
              </>
            );

            if (!canClick) {
              return (
                <div
                  key={tec.id}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left select-none"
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
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 transition-colors text-left"
              >
                {inner}
              </button>
            );
          })}
        </div>
      </section>

      {/* Indicadores Operacionais Dinâmicos */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <KpiCard
          icon={<Building2 className="w-4 h-4 text-[#0F294A]" />}
          label="Municípios Únicos"
          value={k.municipios_unicos ?? 0}
          sub={`${k.clientes_ativos ?? 0} vínculos ativos`}
        />
        <KpiCard
          icon={<Cloud className="w-4 h-4 text-sky-600" />}
          label="Web / Desktop"
          value={`${k.sistemas_web ?? 0} / ${k.sistemas_desktop ?? 0}`}
          sub={`${k.clientes_inativos ?? 0} inativos`}
        />
        <KpiCard
          icon={<Server className="w-4 h-4 text-indigo-600" />}
          label="DC Fiorilli / Próprio"
          value={`${k.data_center ?? 0} / ${k.servidor_proprio ?? 0}`}
          sub="Hospedagem ativa"
        />
        <KpiCard
          icon={<Database className="w-4 h-4 text-teal-600" />}
          label="Firebird 5 / 3 / 2.5"
          value={`${k.fb_50 ?? 0} / ${k.fb_30 ?? 0} / ${k.fb_25 ?? 0}`}
          sub={`${k.fb_nao_informado ?? 0} a verificar`}
        />
        <KpiCard
          icon={<KeyRound className="w-4 h-4 text-amber-600" />}
          label="Acessos Pendentes"
          value={k.acessos_pendentes ?? 0}
          sub="Aguardando validação"
          onClick={() => onNavigate("acessos")}
        />
        <KpiCard
          icon={
            (k.pendencias_vencidas ?? 0) > 0 ? (
              <AlertTriangle className="w-4 h-4 text-red-600" />
            ) : (
              <ClipboardList className="w-4 h-4 text-emerald-600" />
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

      {/* Atalhos Rápidos */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold text-[#0F294A] uppercase tracking-wider">
            Atalhos Rápidos
          </h2>
          <button
            onClick={() => onNavigate("bases-teste")}
            className="text-xs font-medium text-slate-500 hover:text-[#0284C7] flex items-center gap-1"
          >
            <HardDrive className="w-3.5 h-3.5" /> Controle de Bases de Teste
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {data.atalhos.map((a) => (
            <a
              key={a.id}
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-[#0284C7] hover:bg-sky-50/40 transition-colors"
            >
              <div>
                <p className="text-sm font-bold text-slate-900">{a.titulo}</p>
                {a.descricao && (
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                    {a.descricao}
                  </p>
                )}
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            </a>
          ))}
        </div>
      </section>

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
            <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-[#0F294A] text-white flex items-start justify-between gap-3">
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
  label,
  value,
  sub,
  highlight,
  onClick,
}: {
  icon: React.ReactNode;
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
      className={`text-left bg-white rounded-2xl border p-3.5 shadow-sm transition-all ${
        highlight ? "border-red-300 bg-red-50/40" : "border-slate-200"
      } ${onClick ? "hover:border-[#0284C7] hover:shadow cursor-pointer" : ""}`}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-tight">
          {label}
        </span>
        {icon}
      </div>
      <div className="text-lg font-extrabold text-slate-900">{value}</div>
      <div
        className={`text-[11px] mt-0.5 ${
          highlight ? "text-red-600 font-medium" : "text-slate-500"
        }`}
      >
        {sub}
      </div>
    </Tag>
  );
}

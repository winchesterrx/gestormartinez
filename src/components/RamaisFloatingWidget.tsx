"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Phone,
  PhoneCall,
  X,
  Search,
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  Edit3,
  Check,
  Settings2,
  Building2,
  Headphones,
  ExternalLink,
  Mail,
  FileCode2,
  LifeBuoy,
  Zap,
  ClipboardList,
  AlertTriangle,
  Clock,
  Lock,
  Globe,
  Users,
  MapPin,
  Calendar,
  User,
  ArrowUpRight,
} from "lucide-react";
import type { AtalhoItem, UserSession } from "@/types";
import { formatDateBR, normalizeText } from "@/lib/utils";
import { cachedFetch, getCached, invalidateCache } from "@/lib/clientCache";

interface PendenciaRadarItem {
  id: number;
  titulo: string;
  prioridade: string;
  status: string;
  prazo: string | null;
  cliente_nome: string | null;
  sistema_sigla: string | null;
  responsavel_id?: number | null;
  responsavel_nome: string | null;
  publica?: boolean;
  participantes?: { id: number; nome: string }[];
  atualizado_em: string;
}

interface RamalItem {
  id: number;
  nome: string;
  setor: string;
  ramal: string;
  grupo_posicao: "TOPO" | "SETOR" | "RODAPE";
  ordem: number;
  observacao: string | null;
}

const SETOR_SUGESTOES = [
  "Recepção",
  "Saúde (SIS)",
  "Ensino (SIE)",
  "Social (SAS)",
  "Biblioteca (SBB)",
  "Suporte Técnico",
  "Infraestrutura / TI",
  "Comercial",
  "Administração",
  "Financeiro",
  "Diretoria",
];

function inferGroupPosition(setor: string): "TOPO" | "SETOR" | "RODAPE" {
  const n = normalizeText(setor);
  if (n.includes("recep")) return "TOPO";
  if (n.includes("admin") || n.includes("diret") || n.includes("financ") || n.includes("rh")) {
    return "RODAPE";
  }
  return "SETOR";
}

function getSectorDotColor(setor: string, pos: "TOPO" | "SETOR" | "RODAPE"): string {
  if (pos === "TOPO") return "bg-[#0284C7]";
  if (pos === "RODAPE") return "bg-slate-600";
  const n = normalizeText(setor);
  if (n.includes("saude") || n.includes("sis")) return "bg-teal-500";
  if (n.includes("ensino") || n.includes("sie")) return "bg-blue-500";
  if (n.includes("social") || n.includes("sas")) return "bg-amber-500";
  if (n.includes("biblio") || n.includes("sbb")) return "bg-purple-500";
  if (n.includes("suporte") || n.includes("ti")) return "bg-indigo-500";
  return "bg-sky-500";
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function RamaisFloatingWidget({
  user,
  onOpenPendencia,
}: {
  user: UserSession;
  onOpenPendencia?: (pendenciaId: number) => void;
}) {
  const isAdmin = user.perfil === "ADMIN" || Boolean(user.permissoes.gerenciar_usuarios);

  const [open, setOpen] = useState(false);
  const [openAtalhos, setOpenAtalhos] = useState(false);
  const [openPendencias, setOpenPendencias] = useState(false);
  const [radarTab, setRadarTab] = useState<"MINHAS" | "PUBLICAS" | "EQUIPE">("MINHAS");
  const [atalhos, setAtalhos] = useState<AtalhoItem[]>(
    () => getCached<{ atalhos?: AtalhoItem[] }>("/api/atalhos")?.atalhos || []
  );
  const [pendencias, setPendencias] = useState<PendenciaRadarItem[]>(
    () => getCached<{ pendencias?: PendenciaRadarItem[] }>("/api/pendencias")?.pendencias || []
  );
  const [ramais, setRamais] = useState<RamalItem[]>(
    () => getCached<{ ramais?: RamalItem[] }>("/api/ramais")?.ramais || []
  );
  const [loading, setLoading] = useState(false);
  const [busca, setBusca] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Modo gerenciamento (Admin)
  const [manageMode, setManageMode] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [nome, setNome] = useState("");
  const [setor, setSetor] = useState("");
  const [ramal, setRamal] = useState("");
  const [grupoPosicao, setGrupoPosicao] = useState<"TOPO" | "SETOR" | "RODAPE">("SETOR");
  const [posTouched, setPosTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadRamais(force = false) {
    if (!force && !getCached("/api/ramais")) setLoading(true);
    try {
      const d = await cachedFetch<{ ramais?: RamalItem[] }>("/api/ramais", { force });
      if (d?.ramais) setRamais(d.ramais);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) loadRamais(false);
  }, [open]);

  useEffect(() => {
    if (openAtalhos) {
      cachedFetch<{ atalhos?: AtalhoItem[] }>("/api/atalhos").then((d) => {
        if (d?.atalhos) setAtalhos(d.atalhos);
      });
    }
  }, [openAtalhos]);

  async function loadPendenciasRadar(force = false) {
    const d = await cachedFetch<{ pendencias?: PendenciaRadarItem[] }>("/api/pendencias", {
      force,
    });
    if (d?.pendencias) setPendencias(d.pendencias);
  }

  useEffect(() => {
    loadPendenciasRadar(false);
  }, []);

  useEffect(() => {
    if (openPendencias) loadPendenciasRadar(false);
  }, [openPendencias]);

  async function quickDonePendencia(id: number) {
    setPendencias((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: "CONCLUIDA" } : p))
    );
    await fetch("/api/pendencias", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "CONCLUIDA" }),
    });
    invalidateCache("/api/pendencias");
    invalidateCache("/api/dashboard");
    loadPendenciasRadar(true);
  }

  // Radar inteligente de pendências abertas (Minhas por padrão | Públicas | Equipe)
  const pendenciasRadar = useMemo(() => {
    const todayYmd = new Date().toISOString().slice(0, 10);
    const nowMs = Date.now();
    const myTecId = user.tecnicoId;
    const isLeader = user.perfil === "ADMIN" || user.perfil === "LIDER";

    const abertasAll = pendencias.filter(
      (p) => p.status !== "CONCLUIDA" && p.status !== "CANCELADA"
    );
    const minhasAll = abertasAll.filter((p) => {
      if (!myTecId) return true;
      return (
        p.responsavel_id === myTecId ||
        (p.participantes || []).some((m) => m.id === myTecId)
      );
    });
    const publicasAll = abertasAll.filter((p) => Boolean(p.publica));

    const scoped =
      radarTab === "MINHAS"
        ? minhasAll
        : radarTab === "PUBLICAS"
          ? publicasAll
          : isLeader
            ? abertasAll
            : minhasAll;

    const atrasadas: (PendenciaRadarItem & { daysStale: number })[] = [];
    const paradas: (PendenciaRadarItem & { daysStale: number })[] = [];
    const ativas: (PendenciaRadarItem & { daysStale: number })[] = [];

    for (const p of scoped) {
      const prazoStr = p.prazo ? String(p.prazo).slice(0, 10) : null;
      const daysStale = Math.max(
        0,
        Math.floor((nowMs - new Date(p.atualizado_em).getTime()) / 86400000)
      );
      const item = { ...p, daysStale };
      if (prazoStr && prazoStr < todayYmd) {
        atrasadas.push(item);
      } else if (daysStale >= 2) {
        paradas.push(item);
      } else {
        ativas.push(item);
      }
    }

    // Badge do botão flutuante reflete SEMPRE as minhas pendências
    const myAlertCount = minhasAll.filter((p) => {
      const prazoStr = p.prazo ? String(p.prazo).slice(0, 10) : null;
      const daysStale = Math.floor((nowMs - new Date(p.atualizado_em).getTime()) / 86400000);
      return Boolean((prazoStr && prazoStr < todayYmd) || daysStale >= 2);
    }).length;

    return {
      total: minhasAll.length,
      scopedTotal: scoped.length,
      minhasCount: minhasAll.length,
      publicasCount: publicasAll.length,
      equipeCount: abertasAll.length,
      alertCount: myAlertCount,
      atrasadas,
      paradas,
      ativas,
    };
  }, [pendencias, radarTab, user.tecnicoId, user.perfil]);

  function resetForm() {
    setEditingId(null);
    setNome("");
    setSetor("");
    setRamal("");
    setGrupoPosicao("SETOR");
    setPosTouched(false);
    setError(null);
  }

  function startEdit(r: RamalItem) {
    setManageMode(true);
    setEditingId(r.id);
    setNome(r.nome);
    setSetor(r.setor);
    setRamal(r.ramal);
    setGrupoPosicao(r.grupo_posicao);
    setPosTouched(true);
    setError(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/ramais", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId || undefined,
          nome: nome.trim(),
          setor: setor.trim(),
          ramal: ramal.trim(),
          grupo_posicao: grupoPosicao,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Erro ao salvar ramal.");
        return;
      }
      resetForm();
      invalidateCache("/api/ramais");
      loadRamais(true);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Remover este ramal da lista?")) return;
    await fetch(`/api/ramais?id=${id}`, { method: "DELETE" });
    invalidateCache("/api/ramais");
    loadRamais(true);
  }

  function copyRamal(r: RamalItem) {
    navigator.clipboard?.writeText(r.ramal);
    setCopiedId(r.id);
    setTimeout(() => setCopiedId(null), 1600);
  }

  // Ordenação: TOPO (Recepção) -> SETOR (Setores no meio) -> RODAPE (Administração no final)
  const grouped = useMemo(() => {
    const q = normalizeText(busca);
    const filtered = ramais.filter((r) => {
      if (!q) return true;
      return normalizeText(`${r.nome} ${r.setor} ${r.ramal}`).includes(q);
    });

    const posOrder: Record<string, number> = { TOPO: 0, SETOR: 1, RODAPE: 2 };
    const map = new Map<
      string,
      { key: string; setor: string; posicao: "TOPO" | "SETOR" | "RODAPE"; items: RamalItem[] }
    >();

    for (const r of filtered) {
      const key = `${r.grupo_posicao}::${r.setor}`;
      if (!map.has(key)) {
        map.set(key, { key, setor: r.setor, posicao: r.grupo_posicao, items: [] });
      }
      map.get(key)!.items.push(r);
    }

    return Array.from(map.values()).sort((a, b) => {
      const pDiff = posOrder[a.posicao] - posOrder[b.posicao];
      if (pDiff !== 0) return pDiff;
      return a.setor.localeCompare(b.setor, "pt-BR");
    });
  }, [ramais, busca]);

  function toggleGroup(key: string) {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <>
      {/* Dock Flutuante Moderno no Canto Inferior Direito: Pendências + Atalhos + Ramais */}
      <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2">
        <button
          onClick={() => {
            setOpenPendencias((v) => !v);
            setOpenAtalhos(false);
            setOpen(false);
          }}
          title="Radar de Pendências (atrasadas, paradas sem movimentação e abertas)"
          className={`relative group flex items-center gap-1.5 px-3 py-2 rounded-full border shadow-lg whitespace-nowrap transition-all duration-200 ${
            openPendencias
              ? "bg-[#0F294A] text-white border-slate-700"
              : "bg-white/95 backdrop-blur hover:bg-[#0F294A] text-[#0F294A] hover:text-white border-slate-200/90 hover:border-[#0F294A] shadow-slate-900/15"
          }`}
        >
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              openPendencias
                ? "bg-white/15 text-emerald-300"
                : pendenciasRadar.alertCount > 0
                  ? "bg-red-50 text-red-600 group-hover:bg-white/15 group-hover:text-red-300"
                  : "bg-indigo-50 text-indigo-600 group-hover:bg-white/15 group-hover:text-indigo-300"
            }`}
          >
            {openPendencias ? <X className="w-3.5 h-3.5" /> : <ClipboardList className="w-3.5 h-3.5" />}
          </span>
          <span className="text-[11px] font-bold tracking-wide pr-0.5 hidden sm:inline">
            Pendências
          </span>
          {pendenciasRadar.total > 0 && (
            <span
              className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold text-white flex items-center justify-center ${
                pendenciasRadar.alertCount > 0 ? "bg-red-600" : "bg-[#0284C7]"
              }`}
            >
              {pendenciasRadar.total}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            setOpenAtalhos((v) => !v);
            setOpenPendencias(false);
            setOpen(false);
          }}
          title="Abrir Atalhos Rápidos (Webmail, Gestor, e-SUS)"
          className={`group flex items-center gap-1.5 px-3 py-2 rounded-full border shadow-lg whitespace-nowrap transition-all duration-200 ${
            openAtalhos
              ? "bg-[#0F294A] text-white border-slate-700"
              : "bg-white/95 backdrop-blur hover:bg-[#0F294A] text-[#0F294A] hover:text-white border-slate-200/90 hover:border-[#0F294A] shadow-slate-900/15"
          }`}
        >
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              openAtalhos
                ? "bg-white/15 text-amber-300"
                : "bg-amber-50 text-amber-600 group-hover:bg-white/15 group-hover:text-amber-300"
            }`}
          >
            {openAtalhos ? <X className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
          </span>
          <span className="text-[11px] font-bold tracking-wide pr-1 hidden sm:inline">
            Atalhos
          </span>
        </button>

        <button
          onClick={() => {
            setOpen((v) => !v);
            setOpenPendencias(false);
            setOpenAtalhos(false);
          }}
          title="Abrir lista de Ramais Internos"
          className={`group flex items-center gap-1.5 px-3 py-2 rounded-full border shadow-lg whitespace-nowrap transition-all duration-200 ${
            open
              ? "bg-[#0F294A] text-white border-slate-700"
              : "bg-white/95 backdrop-blur hover:bg-[#0F294A] text-[#0F294A] hover:text-white border-slate-200/90 hover:border-[#0F294A] shadow-slate-900/15"
          }`}
        >
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              open
                ? "bg-white/15 text-sky-300"
                : "bg-sky-50 text-[#0284C7] group-hover:bg-white/15 group-hover:text-sky-300"
            }`}
          >
            {open ? <X className="w-3.5 h-3.5" /> : <PhoneCall className="w-3.5 h-3.5" />}
          </span>
          <span className="text-[11px] font-bold tracking-wide pr-1 hidden sm:inline">
            Ramais
          </span>
        </button>
      </div>

      {/* Backdrop sutil ao abrir qualquer um dos modais */}
      {(open || openAtalhos || openPendencias) && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/15 backdrop-blur-[1px]"
          onClick={() => {
            setOpen(false);
            setOpenAtalhos(false);
            setOpenPendencias(false);
          }}
        />
      )}

      {/* Modal Flutuante: Radar Inteligente de Pendências (rico em cores, ícones e contraste) */}
      {openPendencias && (
        <div className="fixed bottom-16 right-4 sm:right-5 z-50 w-[355px] sm:w-[430px] max-h-[80vh] bg-white rounded-2xl border border-slate-200/90 shadow-[0_24px_60px_-15px_rgba(15,41,74,0.35)] flex flex-col overflow-hidden">
          {/* Cabeçalho colorido institucional */}
          <div className="bg-gradient-to-r from-[#0F294A] via-[#173B6B] to-indigo-700 text-white px-4 py-3.5 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 text-sky-200 flex items-center justify-center shrink-0">
                  <ClipboardList className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold leading-tight">
                    Radar de Pendências
                  </h3>
                  <p className="text-[10.5px] text-sky-200/90">
                    Pendências abertas • nunca somem ao virar o mês
                  </p>
                </div>
              </div>
              <button
                onClick={() => setOpenPendencias(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mini-indicadores coloridos de relance */}
            <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-bold">
              <div className="rounded-lg bg-red-500/20 border border-red-400/30 px-2 py-1 flex items-center justify-between">
                <span className="text-red-200 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> Atrasadas
                </span>
                <span className="text-white">{pendenciasRadar.atrasadas.length}</span>
              </div>
              <div className="rounded-lg bg-amber-500/20 border border-amber-400/30 px-2 py-1 flex items-center justify-between">
                <span className="text-amber-200 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Paradas
                </span>
                <span className="text-white">{pendenciasRadar.paradas.length}</span>
              </div>
              <div className="rounded-lg bg-sky-500/20 border border-sky-400/30 px-2 py-1 flex items-center justify-between">
                <span className="text-sky-200 flex items-center gap-1">
                  <ClipboardList className="w-3 h-3" /> Abertas
                </span>
                <span className="text-white">{pendenciasRadar.ativas.length}</span>
              </div>
            </div>
          </div>

          {/* Abas com ícones coloridos */}
          <div className="px-3 pt-2.5 pb-1 bg-slate-50 border-b border-slate-200/80 shrink-0">
            <div className="grid grid-cols-3 bg-slate-200/70 p-0.5 rounded-xl text-[11px] font-bold">
              <button
                onClick={() => setRadarTab("MINHAS")}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all ${
                  radarTab === "MINHAS"
                    ? "bg-white text-[#0F294A] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Lock className="w-3 h-3 text-[#0284C7]" />
                Minhas ({pendenciasRadar.minhasCount})
              </button>
              <button
                onClick={() => setRadarTab("PUBLICAS")}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all ${
                  radarTab === "PUBLICAS"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Globe className="w-3 h-3 text-emerald-600" />
                Públicas ({pendenciasRadar.publicasCount})
              </button>
              {user.perfil === "ADMIN" || user.perfil === "LIDER" ? (
                <button
                  onClick={() => setRadarTab("EQUIPE")}
                  className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all ${
                    radarTab === "EQUIPE"
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Users className="w-3 h-3 text-indigo-600" />
                  Equipe ({pendenciasRadar.equipeCount})
                </button>
              ) : (
                <span className="py-1.5 text-center text-[10px] text-slate-400">
                  Particular
                </span>
              )}
            </div>
          </div>

          {/* Lista rica com cores, badges de sistema/prioridade e ícones */}
          <div className="p-3 space-y-3 overflow-y-auto flex-1 bg-slate-50/60">
            {pendenciasRadar.scopedTotal === 0 ? (
              <div className="text-center py-10 space-y-1.5">
                <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6" />
                </div>
                <p className="text-xs font-extrabold text-slate-700">Tudo em dia!</p>
                <p className="text-[11px] text-slate-400">
                  Nenhuma pendência aberta nesta aba.
                </p>
              </div>
            ) : (
              (
                [
                  {
                    key: "atrasadas",
                    label: "Atrasadas / Vencidas",
                    items: pendenciasRadar.atrasadas,
                    accent: "text-red-700 bg-red-100/80",
                    border: "border-red-200 border-l-4 border-l-red-500 bg-white",
                  },
                  {
                    key: "paradas",
                    label: "Paradas sem movimentação (2+ dias)",
                    items: pendenciasRadar.paradas,
                    accent: "text-amber-800 bg-amber-100/80",
                    border: "border-amber-200 border-l-4 border-l-amber-500 bg-white",
                  },
                  {
                    key: "ativas",
                    label: "Em andamento / Abertas",
                    items: pendenciasRadar.ativas,
                    accent: "text-sky-800 bg-sky-100/80",
                    border: "border-sky-200 border-l-4 border-l-[#0284C7] bg-white",
                  },
                ] as const
              )
                .filter((g) => g.items.length > 0)
                .map((grp) => (
                  <div key={grp.key} className="space-y-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${grp.accent}`}
                    >
                      {grp.key === "atrasadas" && <AlertTriangle className="w-3 h-3" />}
                      {grp.key === "paradas" && <Clock className="w-3 h-3" />}
                      {grp.key === "ativas" && <ClipboardList className="w-3 h-3" />}
                      {grp.label} ({grp.items.length})
                    </span>

                    <div className="space-y-2">
                      {grp.items.map((p) => {
                        const prioCls =
                          p.prioridade === "URGENTE"
                            ? "bg-red-600 text-white"
                            : p.prioridade === "ALTA"
                              ? "bg-orange-500 text-white"
                              : p.prioridade === "NORMAL"
                                ? "bg-sky-100 text-sky-800"
                                : "bg-slate-100 text-slate-600";
                        const sysCls =
                          p.sistema_sigla === "SIS"
                            ? "bg-teal-100 text-teal-800"
                            : p.sistema_sigla === "SIE"
                              ? "bg-blue-100 text-blue-800"
                              : p.sistema_sigla === "SAS"
                                ? "bg-amber-100 text-amber-800"
                                : p.sistema_sigla === "SBB"
                                  ? "bg-purple-100 text-purple-800"
                                  : "bg-slate-100 text-slate-700";
                        return (
                          <div
                            key={p.id}
                            className={`rounded-xl border p-3 shadow-sm hover:shadow transition-all space-y-2 ${grp.border}`}
                          >
                            {/* Badges coloridos no topo do card */}
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <div className="flex flex-wrap items-center gap-1">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold uppercase ${prioCls}`}
                                >
                                  {p.prioridade}
                                </span>
                                {p.sistema_sigla && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold ${sysCls}`}
                                  >
                                    {p.sistema_sigla}
                                  </span>
                                )}
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9.5px] font-bold">
                                  {p.status.replace(/_/g, " ")}
                                </span>
                              </div>
                              {p.publica && (
                                <Globe className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                            </div>

                            {/* Título clicável */}
                            <button
                              type="button"
                              onClick={() => {
                                setOpenPendencias(false);
                                onOpenPendencia?.(p.id);
                              }}
                              className="text-left block w-full text-xs font-extrabold text-[#0F294A] hover:text-[#0284C7] leading-snug"
                            >
                              {p.titulo}
                            </button>

                            {/* Metadados com ícones */}
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-600">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                                {p.cliente_nome || "Interna"}
                              </span>
                              {p.prazo && (
                                <span className="inline-flex items-center gap-1 font-semibold">
                                  <Calendar className="w-3 h-3 text-[#0284C7] shrink-0" />
                                  {formatDateBR(p.prazo)}
                                </span>
                              )}
                              {p.responsavel_nome && (
                                <span className="inline-flex items-center gap-1">
                                  <User className="w-3 h-3 text-indigo-500 shrink-0" />
                                  {p.responsavel_nome.split(" ")[0]}
                                </span>
                              )}
                            </div>

                            {p.daysStale >= 2 && (
                              <div className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800 flex items-center gap-1">
                                <Clock className="w-3 h-3 shrink-0" />
                                Parada há {p.daysStale} dia{p.daysStale === 1 ? "" : "s"} sem movimentação
                              </div>
                            )}

                            {/* Ações claras */}
                            <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenPendencias(false);
                                  onOpenPendencia?.(p.id);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0284C7] text-[10.5px] font-bold inline-flex items-center gap-1 transition-colors"
                              >
                                Abrir <ArrowUpRight className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => quickDonePendencia(p.id)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold inline-flex items-center gap-1 transition-colors"
                              >
                                <Check className="w-3 h-3" /> Concluir
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* Modal Flutuante de Atalhos Rápidos (mesmo padrão moderno de Ramais) */}
      {openAtalhos && (
        <div className="fixed bottom-16 right-4 sm:right-5 z-50 w-[330px] sm:w-[375px] max-h-[75vh] bg-white rounded-2xl border border-slate-200/80 shadow-[0_24px_60px_-15px_rgba(15,41,74,0.28)] flex flex-col overflow-hidden">
          <div className="px-4 pt-3.5 pb-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#0F294A] leading-tight">
                  Atalhos Rápidos
                </h3>
                <p className="text-[11px] text-slate-400">
                  Ferramentas oficiais do suporte
                </p>
              </div>
            </div>
            <button
              onClick={() => setOpenAtalhos(false)}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 space-y-2 overflow-y-auto">
            {atalhos.length === 0 ? (
              <p className="text-center text-xs text-slate-400 py-8">
                Nenhum atalho cadastrado.
              </p>
            ) : (
              atalhos.map((a) => {
                const low = normalizeText(`${a.titulo} ${a.url}`);
                const Icon = low.includes("mail")
                  ? Mail
                  : low.includes("esus") || low.includes("thrift")
                    ? FileCode2
                    : LifeBuoy;
                const iconCls = low.includes("mail")
                  ? "bg-sky-50 text-[#0284C7] border-sky-100"
                  : low.includes("esus")
                    ? "bg-teal-50 text-teal-600 border-teal-100"
                    : "bg-indigo-50 text-indigo-600 border-indigo-100";
                return (
                  <a
                    key={a.id}
                    href={a.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpenAtalhos(false)}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200/80 hover:border-[#0284C7] hover:bg-sky-50/40 transition-all group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${iconCls}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 group-hover:text-[#0284C7] truncate">
                          {a.titulo}
                        </p>
                        {a.descricao && (
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {a.descricao}
                          </p>
                        )}
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0284C7] shrink-0" />
                  </a>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Modal Flutuante Clean & Moderno (abre suavemente acima do botão) */}
      {open && (
        <div className="fixed bottom-16 right-4 sm:right-5 z-50 w-[330px] sm:w-[375px] max-h-[75vh] bg-white rounded-2xl border border-slate-200/80 shadow-[0_24px_60px_-15px_rgba(15,41,74,0.28)] flex flex-col overflow-hidden">
          {/* Header Clean Branco */}
          <div className="px-4 pt-3.5 pb-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-100 text-[#0284C7] flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#0F294A] leading-tight">
                  Ramais Internos
                </h3>
                <p className="text-[11px] text-slate-400">
                  Clique no número para copiar
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {isAdmin && (
                <button
                  onClick={() => {
                    setManageMode((v) => !v);
                    resetForm();
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                    manageMode
                      ? "bg-[#0F294A] text-white"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                  }`}
                >
                  <Settings2 className="w-3 h-3" />
                  {manageMode ? "Concluir" : "Gerenciar"}
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Formulário Admin (Inline limpo) */}
          {isAdmin && manageMode && (
            <form
              onSubmit={handleSave}
              className="p-3.5 bg-slate-50/90 border-b border-slate-200/80 space-y-2 text-xs shrink-0"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  {editingId ? "Editar Ramal" : "Novo Ramal"}
                </span>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-[11px] text-[#0284C7] hover:underline font-medium"
                  >
                    Cancelar
                  </button>
                )}
              </div>
              {error && (
                <p className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
                  {error}
                </p>
              )}
              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Nome *"
                  className="col-span-2 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                />
                <input
                  required
                  value={ramal}
                  onChange={(e) => setRamal(e.target.value)}
                  placeholder="Ramal *"
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  list="ramal-setores-list"
                  value={setor}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSetor(val);
                    if (!posTouched) setGrupoPosicao(inferGroupPosition(val));
                  }}
                  placeholder="Setor / Grupo *"
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                />
                <datalist id="ramal-setores-list">
                  {SETOR_SUGESTOES.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
                <select
                  value={grupoPosicao}
                  onChange={(e) => {
                    setPosTouched(true);
                    setGrupoPosicao(e.target.value as "TOPO" | "SETOR" | "RODAPE");
                  }}
                  className="px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] text-slate-700"
                >
                  <option value="TOPO">Topo (Recepção)</option>
                  <option value="SETOR">Meio (Setores)</option>
                  <option value="RODAPE">Final (Administração)</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-1.5 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white font-semibold rounded-lg flex items-center justify-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                {saving ? "Salvando..." : editingId ? "Salvar Alteração" : "Adicionar Ramal"}
              </button>
            </form>
          )}

          {/* Busca Minimalista */}
          <div className="px-3.5 py-2.5 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar pessoa, setor ou ramal..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-slate-100/80 hover:bg-slate-100 focus:bg-white border border-transparent focus:border-[#0284C7] rounded-xl focus:outline-none transition-all"
              />
            </div>
          </div>

          {/* Lista Limpa e Agrupada */}
          <div className="flex-1 overflow-y-auto px-3.5 pb-3.5 space-y-2.5">
            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Carregando ramais...
              </div>
            ) : grouped.length === 0 ? (
              <div className="text-center py-10 px-4 space-y-2">
                <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <Phone className="w-5 h-5" />
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  {busca ? "Nenhum ramal encontrado." : "Nenhum ramal cadastrado."}
                </p>
                {isAdmin && !manageMode && !busca && (
                  <button
                    onClick={() => setManageMode(true)}
                    className="text-xs font-semibold text-[#0284C7] hover:underline"
                  >
                    + Cadastrar ramais
                  </button>
                )}
              </div>
            ) : (
              grouped.map((g, idx) => {
                const isClosed = !busca && Boolean(collapsed[g.key]);
                const isTop = g.posicao === "TOPO";
                const isBottom = g.posicao === "RODAPE";
                const prevPos = idx > 0 ? grouped[idx - 1].posicao : null;
                const showFooterDivider = isBottom && prevPos !== "RODAPE" && idx > 0;
                const dotColor = getSectorDotColor(g.setor, g.posicao);

                return (
                  <React.Fragment key={g.key}>
                    {showFooterDivider && (
                      <div className="pt-1 pb-0.5 flex items-center gap-2">
                        <div className="h-px flex-1 bg-slate-200/80" />
                        <span className="text-[9.5px] font-bold uppercase tracking-widest text-slate-400">
                          Administração
                        </span>
                        <div className="h-px flex-1 bg-slate-200/80" />
                      </div>
                    )}

                    <div
                      className={`rounded-xl overflow-hidden transition-colors ${
                        isTop
                          ? "bg-gradient-to-b from-sky-50/80 to-white border border-sky-200/80 shadow-sm"
                          : isBottom
                            ? "bg-slate-50/80 border border-slate-200/80"
                            : "bg-white border border-slate-200/70"
                      }`}
                    >
                      {/* Cabeçalho do Grupo (expansível/recolhível) */}
                      <button
                        onClick={() => toggleGroup(g.key)}
                        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-black/[0.02] transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isClosed ? (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          {isTop ? (
                            <Headphones className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                          ) : isBottom ? (
                            <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          ) : (
                            <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                          )}
                          <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider truncate">
                            {g.setor}
                          </span>
                        </div>
                        <span className="text-[10px] font-semibold text-slate-400 tabular-nums pl-2">
                          {g.items.length}
                        </span>
                      </button>

                      {/* Itens do Grupo */}
                      {!isClosed && (
                        <div className="divide-y divide-slate-100 border-t border-slate-100/90">
                          {g.items.map((r) => {
                            const copied = copiedId === r.id;
                            return (
                              <div
                                key={r.id}
                                className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50/70 transition-colors"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`w-7 h-7 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                                      isTop
                                        ? "bg-[#0284C7] text-white"
                                        : "bg-slate-100 text-slate-700"
                                    }`}
                                  >
                                    {getInitials(r.nome)}
                                  </span>
                                  <span className="text-xs font-semibold text-slate-800 truncate">
                                    {r.nome}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={() => copyRamal(r)}
                                    title="Clique para copiar o ramal"
                                    className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold flex items-center gap-1.5 transition-all ${
                                      copied
                                        ? "bg-emerald-500 text-white"
                                        : isTop
                                          ? "bg-sky-100/90 hover:bg-[#0284C7] text-[#0F294A] hover:text-white"
                                          : "bg-slate-100 hover:bg-[#0F294A] text-[#0F294A] hover:text-white"
                                    }`}
                                  >
                                    {copied ? (
                                      <>
                                        <Check className="w-3 h-3" />
                                        <span className="font-sans text-[10.5px]">Copiado</span>
                                      </>
                                    ) : (
                                      r.ramal
                                    )}
                                  </button>

                                  {isAdmin && manageMode && (
                                    <div className="flex items-center gap-0.5 pl-0.5">
                                      <button
                                        onClick={() => startEdit(r)}
                                        title="Editar"
                                        className="p-1 rounded-md hover:bg-slate-200 text-slate-500"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                      </button>
                                      <button
                                        onClick={() => handleDelete(r.id)}
                                        title="Excluir"
                                        className="p-1 rounded-md hover:bg-red-100 text-red-500"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>
      )}
    </>
  );
}

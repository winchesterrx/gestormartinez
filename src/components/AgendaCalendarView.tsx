"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  LayoutGrid,
  Columns,
  CarFront,
  ClipboardList,
  RotateCcw,
  X,
  Search,
  AlertTriangle,
  Trash2,
  MapPin,
  Clock,
  Users,
  FileText,
  Edit3,
  Check,
  Briefcase,
  SlidersHorizontal,
  Globe,
  MessageSquare,
  Send,
  GripVertical,
  History,
  Lock,
} from "lucide-react";
import type { ClienteRow, SistemaItem, TecnicoItem, UserSession } from "@/types";
import { formatDateBR, formatDateTimeBR, normalizeText } from "@/lib/utils";
import { cachedFetch, getCached, invalidateCache } from "@/lib/clientCache";
import { CalendarSkeleton } from "./LoadingSkeletons";

interface PendenciaItem {
  id: number;
  cliente_id: number | null;
  sistema_id: number | null;
  titulo: string;
  descricao: string | null;
  prioridade: string;
  status: string;
  prazo: string | null;
  numero_chamado: string | null;
  responsavel_id: number | null;
  cliente_nome: string | null;
  sistema_sigla: string | null;
  responsavel_nome: string | null;
  publica?: boolean;
  participantes?: { id: number; nome: string }[];
  total_eventos?: number;
}

interface VisitaItem {
  id: number;
  cliente_id: number;
  sistema_id: number | null;
  tecnico_id: number | null;
  cliente_nome: string;
  sistema_sigla: string | null;
  tecnico_nome: string | null;
  tipo_atividade: string;
  modalidade: string;
  data_atividade: string;
  modulos_envolvidos: string | null;
  descricao: string;
  necessita_retorno: number;
  proximo_acompanhamento: string | null;
}

interface ViagemParada {
  cliente_id: number;
  cliente_nome: string;
  sistema_sigla: "SIS" | "SIE" | "SAS" | "SBB";
  tecnicos: { id: number; nome: string }[];
  orientacoes?: string | null;
}

interface ViagemItem {
  id: number;
  cliente_id: number;
  cliente_nome: string;
  cliente_uf: string;
  sistema_sigla: string;
  titulo: string;
  objetivo: string;
  data_saida: string;
  data_retorno: string | null;
  horario_saida: string | null;
  veiculo: string | null;
  veiculo_nome: string | null;
  veiculo_placa: string | null;
  paradas: ViagemParada[];
  equipe: { id: number; nome: string }[];
  orientacoes: string | null;
  status: "AGENDADA" | "EM_ANDAMENTO" | "CONCLUIDA" | "CANCELADA";
  criado_por_nome: string;
}

const SETOR_LABELS: Record<string, string> = {
  SIS: "Saúde (SIS)",
  SIE: "Ensino (SIE)",
  SAS: "Social (SAS)",
  SBB: "Biblioteca (SBB)",
};

const SETOR_PILL: Record<string, string> = {
  SIS: "bg-teal-100 text-teal-800",
  SIE: "bg-blue-100 text-blue-800",
  SAS: "bg-amber-100 text-amber-800",
  SBB: "bg-purple-100 text-purple-800",
};

interface CalendarEvent {
  uid: string;
  kind: "VIAGEM" | "PENDENCIA" | "VISITA" | "RETORNO";
  dateStr: string;
  title: string;
  subtitle: string;
  tecnicoIds: number[];
  sistemaSigla: string | null;
  status?: string;
  prioridade?: string;
  rawViagem?: ViagemItem;
  rawPendencia?: PendenciaItem;
  rawVisita?: VisitaItem;
}

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS_PT = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

function toYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getDateRangeYMD(startStr: string, endStr?: string | null): string[] {
  const start = new Date(`${startStr.slice(0, 10)}T12:00:00`);
  if (!endStr) return [startStr.slice(0, 10)];
  const end = new Date(`${endStr.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(end.getTime()) || end < start) return [startStr.slice(0, 10)];
  const dates: string[] = [];
  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 15) {
    dates.push(toYMD(cur));
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return dates;
}

export function AgendaCalendarView({
  user,
  tecnicos,
  sistemas,
  initialOpenPendenciaId,
  initialOpenViagemId,
  onConsumedInitial,
}: {
  user: UserSession;
  tecnicos: TecnicoItem[];
  sistemas: SistemaItem[];
  initialOpenPendenciaId?: number | null;
  initialOpenViagemId?: number | null;
  onConsumedInitial?: () => void;
}) {
  const isLeaderOrAdmin = user.perfil === "ADMIN" || user.perfil === "LIDER";

  const [viagens, setViagens] = useState<ViagemItem[]>(
    () => getCached<{ viagens?: ViagemItem[] }>("/api/viagens")?.viagens || []
  );
  const [pendencias, setPendencias] = useState<PendenciaItem[]>(
    () => getCached<{ pendencias?: PendenciaItem[] }>("/api/pendencias")?.pendencias || []
  );
  const [visitas, setVisitas] = useState<VisitaItem[]>(
    () => getCached<{ visitas?: VisitaItem[] }>("/api/visitas")?.visitas || []
  );
  const [clientes, setClientes] = useState<ClienteRow[]>(
    () => getCached<{ clientes?: ClienteRow[] }>("/api/clientes?situacao=ATIVO")?.clientes || []
  );
  const [loading, setLoading] = useState(
    () => !getCached("/api/viagens") && !getCached("/api/pendencias")
  );

  // Modo de visualização
  const [modo, setModo] = useState<"mensal" | "semanal" | "kanban">("mensal");
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());

  // Drag-and-Drop no Kanban
  const [draggingPendId, setDraggingPendId] = useState<number | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  // Escopo principal: Minhas (padrão particular) | Públicas | Equipe (Admin/Líder)
  const [escopo, setEscopo] = useState<"MINHAS" | "PUBLICAS" | "EQUIPE">("MINHAS");

  // Filtros minimalistas (popover recolhível para ocupar mínimo de tela)
  const [showFilters, setShowFilters] = useState(false);
  const [fTipo, setFTipo] = useState<"TODOS" | "VIAGEM" | "PENDENCIA" | "VISITA" | "RETORNO">("TODOS");
  const [fTecnico, setFTecnico] = useState("TODOS");
  const [fSistema, setFSistema] = useState("TODOS");
  const [fBusca, setFBusca] = useState("");
  const [hideCompleted, setHideCompleted] = useState(false);

  // Modais
  const [viagemView, setViagemView] = useState<ViagemItem | null>(null);
  const [viagemForm, setViagemForm] = useState<{
    mode: "create" | "edit";
    item?: ViagemItem;
    defaultDate?: string;
  } | null>(null);

  const [pendModal, setPendModal] = useState<{
    mode: "create" | "edit";
    item?: PendenciaItem;
    defaultDate?: string;
  } | null>(null);

  async function loadAll(force = false) {
    if (force) {
      invalidateCache("/api/viagens");
      invalidateCache("/api/pendencias");
      invalidateCache("/api/visitas");
    }
    const hasCache = Boolean(getCached("/api/viagens") || getCached("/api/pendencias"));
    if (!hasCache) setLoading(true);
    try {
      const [viagD, pD, vD, cD] = await Promise.all([
        cachedFetch<{ viagens?: ViagemItem[] }>("/api/viagens", { force }),
        cachedFetch<{ pendencias?: PendenciaItem[] }>("/api/pendencias", { force }),
        cachedFetch<{ visitas?: VisitaItem[] }>("/api/visitas", { force }),
        cachedFetch<{ clientes?: ClienteRow[] }>("/api/clientes?situacao=ATIVO", { force }),
      ]);
      if (viagD?.viagens) setViagens(viagD.viagens);
      if (pD?.pendencias) setPendencias(pD.pendencias);
      if (vD?.visitas) setVisitas(vD.visitas);
      if (cD?.clientes) setClientes(cD.clientes);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll(false);
  }, []);

  // Abre automaticamente a pendência ou viagem clicada no sino de notificações
  useEffect(() => {
    if (initialOpenPendenciaId && pendencias.length > 0) {
      const found = pendencias.find((p) => p.id === initialOpenPendenciaId);
      if (found) {
        if (found.prazo) {
          const dt = new Date(`${String(found.prazo).slice(0, 10)}T12:00:00`);
          if (!Number.isNaN(dt.getTime())) setCursorDate(dt);
        }
        setPendModal({ mode: "edit", item: found });
        onConsumedInitial?.();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOpenPendenciaId, pendencias]);

  useEffect(() => {
    if (initialOpenViagemId && viagens.length > 0) {
      const found = viagens.find((v) => v.id === initialOpenViagemId);
      if (found) {
        if (found.data_saida) {
          const dt = new Date(`${String(found.data_saida).slice(0, 10)}T12:00:00`);
          if (!Number.isNaN(dt.getTime())) setCursorDate(dt);
        }
        setViagemView(found);
        onConsumedInitial?.();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOpenViagemId, viagens]);

  const allEvents = useMemo<CalendarEvent[]>(() => {
    const evs: CalendarEvent[] = [];

    // 1. Viagens da Equipe (cor única Laranja + ícone CarFront, com paradas/encaixes!)
    for (const vg of viagens) {
      const days = getDateRangeYMD(vg.data_saida, vg.data_retorno);
      const paradas = vg.paradas && vg.paradas.length > 0 ? vg.paradas : [];
      const firstCity = paradas[0]?.cliente_nome || vg.cliente_nome;
      const extraCount = paradas.length > 1 ? paradas.length - 1 : 0;
      const titleLabel =
        extraCount > 0
          ? `${firstCity} +${extraCount} encaixe${extraCount > 1 ? "s" : ""}`
          : `${firstCity} — ${vg.titulo}`;
      for (const dStr of days) {
        evs.push({
          uid: `vg-${vg.id}-${dStr}`,
          kind: "VIAGEM",
          dateStr: dStr,
          title: titleLabel,
          subtitle: vg.equipe.map((m) => m.nome.split(" ")[0]).join(", "),
          tecnicoIds: vg.equipe.map((m) => m.id),
          sistemaSigla: vg.sistema_sigla,
          status: vg.status,
          rawViagem: vg,
        });
      }
    }

    // 2. Pendências com prazo
    for (const p of pendencias) {
      if (!p.prazo) continue;
      const partIds = (p.participantes || []).map((m) => m.id);
      const allTecIds = Array.from(
        new Set([...(p.responsavel_id ? [p.responsavel_id] : []), ...partIds])
      );
      evs.push({
        uid: `p-${p.id}`,
        kind: "PENDENCIA",
        dateStr: String(p.prazo).slice(0, 10),
        title: p.titulo,
        subtitle: [p.cliente_nome || "Interna", p.responsavel_nome].filter(Boolean).join(" • "),
        tecnicoIds: allTecIds,
        sistemaSigla: p.sistema_sigla,
        status: p.status,
        prioridade: p.prioridade,
        rawPendencia: p,
      });
    }

    // 3. Visitas e Retornos
    for (const v of visitas) {
      if (v.data_atividade) {
        evs.push({
          uid: `v-${v.id}`,
          kind: "VISITA",
          dateStr: String(v.data_atividade).slice(0, 10),
          title: `${v.cliente_nome} (${v.tipo_atividade.replace(/_/g, " ")})`,
          subtitle: `${v.modalidade} • ${v.tecnico_nome || "Sem técnico"}`,
          tecnicoIds: v.tecnico_id ? [v.tecnico_id] : [],
          sistemaSigla: v.sistema_sigla,
          rawVisita: v,
        });
      }
      if (v.proximo_acompanhamento) {
        evs.push({
          uid: `r-${v.id}`,
          kind: "RETORNO",
          dateStr: String(v.proximo_acompanhamento).slice(0, 10),
          title: `Retorno: ${v.cliente_nome}`,
          subtitle: v.tecnico_nome || "Acompanhamento agendado",
          tecnicoIds: v.tecnico_id ? [v.tecnico_id] : [],
          sistemaSigla: v.sistema_sigla,
          rawVisita: v,
        });
      }
    }

    return evs;
  }, [viagens, pendencias, visitas]);

  const publicasCount = useMemo(
    () =>
      pendencias.filter(
        (p) => Boolean(p.publica) && p.status !== "CONCLUIDA" && p.status !== "CANCELADA"
      ).length,
    [pendencias]
  );

  const filteredEvents = useMemo(() => {
    const q = normalizeText(fBusca);
    const tecNum = fTecnico !== "TODOS" ? Number(fTecnico) : null;
    const myTecId = user.tecnicoId;

    return allEvents.filter((e) => {
      if (hideCompleted && (e.status === "CONCLUIDA" || e.status === "CANCELADA")) return false;

      // Escopo (Minhas vs Públicas vs Equipe)
      if (escopo === "MINHAS") {
        if (myTecId && !e.tecnicoIds.includes(myTecId)) return false;
      } else if (escopo === "PUBLICAS") {
        if (e.kind !== "PENDENCIA" || !e.rawPendencia?.publica) return false;
      } else if (escopo === "EQUIPE") {
        if (tecNum !== null && !e.tecnicoIds.includes(tecNum)) return false;
      }

      if (fTipo !== "TODOS" && e.kind !== fTipo) return false;
      if (fSistema !== "TODOS" && e.sistemaSigla !== fSistema) return false;
      if (q && !normalizeText(`${e.title} ${e.subtitle}`).includes(q)) return false;
      return true;
    });
  }, [allEvents, fTipo, fTecnico, fSistema, fBusca, hideCompleted, escopo, user.tecnicoId]);

  const filteredPendencias = useMemo(() => {
    const q = normalizeText(fBusca);
    const tecNum = fTecnico !== "TODOS" ? Number(fTecnico) : null;
    const myTecId = user.tecnicoId;

    return pendencias.filter((p) => {
      if (escopo === "MINHAS") {
        const isResp = Boolean(myTecId && p.responsavel_id === myTecId);
        const isPart = Boolean(myTecId && (p.participantes || []).some((m) => m.id === myTecId));
        if (myTecId && !isResp && !isPart) return false;
      } else if (escopo === "PUBLICAS") {
        if (!p.publica) return false;
      } else if (escopo === "EQUIPE") {
        if (tecNum !== null) {
          const isResp = p.responsavel_id === tecNum;
          const isPart = (p.participantes || []).some((m) => m.id === tecNum);
          if (!isResp && !isPart) return false;
        }
      }

      if (fSistema !== "TODOS" && p.sistema_sigla !== fSistema) return false;
      if (q && !normalizeText(`${p.titulo} ${p.cliente_nome || ""}`).includes(q)) return false;
      return true;
    });
  }, [pendencias, fTecnico, fSistema, fBusca, escopo, user.tecnicoId]);

  async function assumirPendencia(id: number) {
    if (!user.tecnicoId) return;
    await fetch("/api/pendencias", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, responsavel_id: user.tecnicoId }),
    });
    loadAll(true);
  }

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of filteredEvents) {
      if (!map.has(ev.dateStr)) map.set(ev.dateStr, []);
      map.get(ev.dateStr)!.push(ev);
    }
    return map;
  }, [filteredEvents]);

  const monthGrid = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const startDate = new Date(year, month, 1 - startOffset);
    const cells: { date: Date; ymd: string; inMonth: boolean; isWeekend: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      const dow = d.getDay();
      cells.push({
        date: d,
        ymd: toYMD(d),
        inMonth: d.getMonth() === month,
        isWeekend: dow === 0 || dow === 6,
      });
    }
    return cells;
  }, [cursorDate]);

  const weekGrid = useMemo(() => {
    const start = new Date(cursorDate);
    start.setDate(cursorDate.getDate() - cursorDate.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return { date: d, ymd: toYMD(d) };
    });
  }, [cursorDate]);

  const todayYmd = toYMD(new Date());

  function navigatePeriod(delta: number) {
    const d = new Date(cursorDate);
    if (modo === "semanal") d.setDate(d.getDate() + delta * 7);
    else d.setMonth(d.getMonth() + delta);
    setCursorDate(d);
  }

  async function quickMovePendencia(id: number, newStatus: string) {
    // Atualização otimista para o arraste ficar instantâneo
    setPendencias((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: newStatus } : p))
    );
    await fetch("/api/pendencias", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: newStatus }),
    });
    loadAll(true);
  }

  const hasFilters =
    fTipo !== "TODOS" || fTecnico !== "TODOS" || fSistema !== "TODOS" || Boolean(fBusca);

  return (
    <div className="space-y-2.5">
      {/* Barra Única Ultra-Compacta e Moderna (ocupa ~44px!) */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        {/* Esquerda: Mês + Modo */}
        <div className="flex flex-wrap items-center gap-2">
          {modo !== "kanban" && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => navigatePeriod(-1)}
                className="p-1 rounded-md hover:bg-slate-100 text-slate-600"
                title="Período anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h2 className="text-sm font-extrabold text-[#0F294A] min-w-[132px] text-center">
                {MONTHS_PT[cursorDate.getMonth()]} {cursorDate.getFullYear()}
              </h2>
              <button
                onClick={() => navigatePeriod(1)}
                className="p-1 rounded-md hover:bg-slate-100 text-slate-600"
                title="Próximo período"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setCursorDate(new Date())}
                className="px-2 py-1 text-[11px] font-semibold rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                Hoje
              </button>
            </div>
          )}

          <div className="h-5 w-px bg-slate-200 hidden sm:block" />

          {/* Seletor de Escopo: Minhas (particular) | Públicas | Equipe (Admin/Líder) */}
          <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold">
            <button
              onClick={() => setEscopo("MINHAS")}
              title="Exibir somente minhas pendências e viagens"
              className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-all ${
                escopo === "MINHAS"
                  ? "bg-white text-[#0F294A] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Lock className="w-3 h-3 text-[#0284C7]" /> Minhas
            </button>
            <button
              onClick={() => {
                setEscopo("PUBLICAS");
                // Se no mês atual não houver nenhuma pública, pula automaticamente para o mês da próxima pública!
                const curYM = `${cursorDate.getFullYear()}-${String(cursorDate.getMonth() + 1).padStart(2, "0")}`;
                const pubWithDate = pendencias
                  .filter((p) => Boolean(p.publica) && p.prazo && p.status !== "CONCLUIDA")
                  .sort((a, b) => String(a.prazo).localeCompare(String(b.prazo)));
                const hasInCurMonth = pubWithDate.some((p) => String(p.prazo).startsWith(curYM));
                if (!hasInCurMonth && pubWithDate[0]?.prazo) {
                  const dt = new Date(`${String(pubWithDate[0].prazo).slice(0, 10)}T12:00:00`);
                  if (!Number.isNaN(dt.getTime())) setCursorDate(dt);
                }
              }}
              title="Exibir pendências públicas da equipe"
              className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-all ${
                escopo === "PUBLICAS"
                  ? "bg-white text-emerald-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Globe className="w-3 h-3 text-emerald-600" /> Públicas
              {publicasCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[9.5px] font-bold">
                  {publicasCount}
                </span>
              )}
            </button>
            {isLeaderOrAdmin && (
              <button
                onClick={() => setEscopo("EQUIPE")}
                title="Exibir agenda/Kanban da equipe toda ou por técnico"
                className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-all ${
                  escopo === "EQUIPE"
                    ? "bg-white text-[#0F294A] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Users className="w-3 h-3 text-indigo-600" /> Equipe
              </button>
            )}
          </div>

          <div className="h-5 w-px bg-slate-200 hidden sm:block" />

          <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold">
            {(
              [
                ["mensal", "Mensal", CalendarIcon],
                ["semanal", "Semanal", Columns],
                ["kanban", "Kanban", LayoutGrid],
              ] as const
            ).map(([k, label, Icon]) => (
              <button
                key={k}
                onClick={() => setModo(k)}
                className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-all ${
                  modo === k
                    ? "bg-white text-[#0F294A] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>

          {modo !== "kanban" && (
            <div className="hidden xl:flex items-center gap-1 pl-1">
              {(
                [
                  ["TODOS", "Todos", "bg-slate-400"],
                  ["VIAGEM", "Viagens", "bg-orange-500"],
                  ["PENDENCIA", "Pendências", "bg-sky-500"],
                  ["VISITA", "Visitas", "bg-teal-600"],
                  ["RETORNO", "Retornos", "bg-purple-600"],
                ] as const
              ).map(([k, label, dot]) => (
                <button
                  key={k}
                  onClick={() => setFTipo(k)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 transition-all ${
                    fTipo === k
                      ? "bg-[#0284C7] text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Direita: Ocultar concluídas + Seletor de Técnico + Filtros + Ações */}
        <div className="flex items-center gap-1.5 relative">
          {modo !== "kanban" && (
            <button
              onClick={() => setHideCompleted((v) => !v)}
              title="Mostrar ou ocultar viagens e pendências concluídas no calendário"
              className={`px-2 py-1.5 text-[11px] font-semibold rounded-lg border flex items-center gap-1 transition-colors ${
                hideCompleted
                  ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Check className="w-3 h-3" />
              <span className="hidden lg:inline">
                {hideCompleted ? "Concluídas ocultas" : "Ocultar concluídas"}
              </span>
            </button>
          )}

          {isLeaderOrAdmin && escopo === "EQUIPE" && (
            <select
              value={fTecnico}
              onChange={(e) => setFTecnico(e.target.value)}
              title="Visualizar agenda/Kanban da equipe toda ou de um técnico individual"
              className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 bg-slate-50 text-[#0F294A] focus:bg-white focus:border-[#0284C7]"
            >
              <option value="TODOS">Equipe Toda</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border flex items-center gap-1.5 transition-colors ${
              hasFilters || showFilters
                ? "bg-sky-50 border-sky-300 text-[#0284C7]"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filtros
            {hasFilters && <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7]" />}
          </button>

          {showFilters && (
            <div className="absolute right-0 top-10 z-40 w-72 bg-white border border-slate-200 rounded-xl shadow-xl p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#0F294A] text-[11px] uppercase">Filtros da Agenda</span>
                <button onClick={() => setShowFilters(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  value={fBusca}
                  onChange={(e) => setFBusca(e.target.value)}
                  placeholder="Buscar município ou título..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              {modo !== "kanban" && (
                <select
                  value={fTipo}
                  onChange={(e) =>
                    setFTipo(e.target.value as "TODOS" | "VIAGEM" | "PENDENCIA" | "VISITA" | "RETORNO")
                  }
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="TODOS">Tipo: Todos</option>
                  <option value="VIAGEM">Viagens da Equipe</option>
                  <option value="PENDENCIA">Pendências</option>
                  <option value="VISITA">Visitas</option>
                  <option value="RETORNO">Retornos Agendados</option>
                </select>
              )}
              <select
                value={fTecnico}
                onChange={(e) => setFTecnico(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="TODOS">Técnico: Todos</option>
                {tecnicos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
              <select
                value={fSistema}
                onChange={(e) => setFSistema(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="TODOS">Sistema: Todos</option>
                <option value="SIS">Saúde (SIS)</option>
                <option value="SIE">Ensino (SIE)</option>
                <option value="SAS">Social (SAS)</option>
                <option value="SBB">Biblioteca (SBB)</option>
              </select>
              {hasFilters && (
                <button
                  onClick={() => {
                    setFTipo("TODOS");
                    setFTecnico("TODOS");
                    setFSistema("TODOS");
                    setFBusca("");
                  }}
                  className="w-full py-1.5 text-[11px] font-semibold text-[#0284C7] hover:bg-sky-50 rounded-lg flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Limpar filtros
                </button>
              )}
            </div>
          )}

          {isLeaderOrAdmin && (
            <button
              onClick={() => setViagemForm({ mode: "create", defaultDate: todayYmd })}
              className="px-3 py-1.5 text-[11px] font-bold bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-lg flex items-center gap-1 shadow-sm"
            >
              <CarFront className="w-3.5 h-3.5" /> Viagem
            </button>
          )}
          <button
            onClick={() => setPendModal({ mode: "create", defaultDate: todayYmd })}
            className="px-2.5 py-1.5 text-[11px] font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Pendência
          </button>
        </div>
      </div>

      {/* Conteúdo Principal */}
      {loading ? (
        <CalendarSkeleton />
      ) : modo === "mensal" ? (
        /* CALENDÁRIO MENSAL — Alta Visibilidade */
        <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-sm">
          <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-center">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-2.5 border-r border-slate-200/70 last:border-r-0">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200/80">
            {monthGrid.map((cell) => {
              const dayEvents = eventsByDate.get(cell.ymd) || [];
              const isToday = cell.ymd === todayYmd;
              return (
                <div
                  key={cell.ymd}
                  className={`group min-h-[124px] p-2 flex flex-col gap-1.5 transition-colors hover:bg-sky-50/30 ${
                    !cell.inMonth
                      ? "bg-slate-50/70 opacity-50"
                      : cell.isWeekend
                        ? "bg-slate-50/40"
                        : "bg-white"
                  } ${
                    isToday
                      ? "ring-2 ring-inset ring-[#0284C7] bg-sky-50/40"
                      : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        isToday
                          ? "bg-[#0284C7] text-white w-6 h-6 rounded-full flex items-center justify-center shadow-sm shadow-sky-500/40"
                          : cell.inMonth
                            ? "text-slate-800 px-1"
                            : "text-slate-400 px-1"
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      {isLeaderOrAdmin && (
                        <button
                          onClick={() =>
                            setViagemForm({ mode: "create", defaultDate: cell.ymd })
                          }
                          title="Agendar viagem neste dia"
                          className="p-1 rounded-md hover:bg-orange-100 text-orange-500 transition-colors"
                        >
                          <CarFront className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() =>
                          setPendModal({ mode: "create", defaultDate: cell.ymd })
                        }
                        title="Nova pendência neste dia"
                        className="p-1 rounded-md hover:bg-sky-100 text-[#0284C7] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                    <div className="space-y-1 overflow-y-auto max-h-[104px] pr-0.5">
                    {dayEvents.map((ev) => (
                      <EventPill
                        key={ev.uid}
                        ev={ev}
                        todayYmd={todayYmd}
                        onClick={() => {
                          if (ev.rawViagem) setViagemView(ev.rawViagem);
                          else if (ev.rawPendencia)
                            setPendModal({ mode: "edit", item: ev.rawPendencia });
                        }}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Legenda Discreta no Rodapé do Calendário */}
          <div className="px-4 py-2 bg-slate-50 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-orange-500" /> Viagem
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" /> Pendência
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-red-500" /> Vencida / Urgente
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> ✓ Concluída (riscada)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-teal-500" /> Visita
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-purple-500" /> Retorno
              </span>
            </div>
            <span>Clique em qualquer item para ver detalhes, concluir ou editar</span>
          </div>
        </div>
      ) : modo === "semanal" ? (
        /* CALENDÁRIO SEMANAL — Colunas Amplas */
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekGrid.map((day) => {
            const dayEvents = eventsByDate.get(day.ymd) || [];
            const isToday = day.ymd === todayYmd;
            return (
              <div
                key={day.ymd}
                className={`bg-white rounded-2xl border p-3 min-h-[360px] flex flex-col gap-2 shadow-sm ${
                  isToday ? "border-[#0284C7] ring-1 ring-[#0284C7]" : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      {WEEKDAYS[day.date.getDay()]}
                    </p>
                    <p className="text-base font-extrabold text-[#0F294A]">
                      {day.date.getDate()}/{String(day.date.getMonth() + 1).padStart(2, "0")}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    {isLeaderOrAdmin && (
                      <button
                        onClick={() =>
                          setViagemForm({ mode: "create", defaultDate: day.ymd })
                        }
                        title="Agendar viagem"
                        className="p-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-600"
                      >
                        <CarFront className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() =>
                        setPendModal({ mode: "create", defaultDate: day.ymd })
                      }
                      title="Nova pendência"
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-sky-100 text-slate-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 flex-1">
                  {dayEvents.length === 0 ? (
                    <p className="text-[11px] text-slate-400 text-center pt-8">Sem compromissos</p>
                  ) : (
                    dayEvents.map((ev) => (
                      <EventPill
                        key={ev.uid}
                        ev={ev}
                        todayYmd={todayYmd}
                        expanded
                        onClick={() => {
                          if (ev.rawViagem) setViagemView(ev.rawViagem);
                          else if (ev.rawPendencia)
                            setPendModal({ mode: "edit", item: ev.rawPendencia });
                        }}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* KANBAN INTERATIVO COM DRAG-AND-DROP */
        <div className="space-y-2">
          <p className="text-[11px] text-slate-500 px-1">
            Arraste e solte os cards entre as colunas para mudar o status, ou clique no título para abrir a <strong>Linha do Tempo</strong> e detalhes.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {(
              [
                ["ABERTA", "Abertas", "border-t-sky-500"],
                ["EM_ANDAMENTO", "Em Andamento", "border-t-amber-500"],
                ["AGUARDANDO_CLIENTE", "Aguardando Cliente", "border-t-purple-500"],
                ["CONCLUIDA", "Concluídas", "border-t-emerald-500"],
              ] as const
            ).map(([colStatus, colLabel, topBorder]) => {
              const colItems = filteredPendencias.filter((p) => {
                if (colStatus === "ABERTA")
                  return p.status === "ABERTA" || p.status === "EM_ANALISE";
                if (colStatus === "AGUARDANDO_CLIENTE")
                  return (
                    p.status === "AGUARDANDO_CLIENTE" ||
                    p.status === "AGUARDANDO_PROGRAMACAO" ||
                    p.status === "AGUARDANDO_VALIDACAO"
                  );
                return p.status === colStatus;
              });

              const isDropTarget = dragOverCol === colStatus;

              return (
                <div
                  key={colStatus}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragOverCol !== colStatus) setDragOverCol(colStatus);
                  }}
                  onDragLeave={() => {
                    if (dragOverCol === colStatus) setDragOverCol(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const rawId = Number(e.dataTransfer.getData("text/plain")) || draggingPendId;
                    setDragOverCol(null);
                    setDraggingPendId(null);
                    if (rawId) quickMovePendencia(rawId, colStatus);
                  }}
                  className={`rounded-2xl border border-t-4 ${topBorder} p-3 space-y-2.5 min-h-[380px] transition-all ${
                    isDropTarget
                      ? "bg-sky-50/90 border-sky-400 ring-2 ring-sky-300"
                      : "bg-slate-100/80 border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-[#0F294A] uppercase">
                      {colLabel} ({colItems.length})
                    </h3>
                    <button
                      onClick={() => setPendModal({ mode: "create", defaultDate: todayYmd })}
                      className="p-1 text-slate-500 hover:text-[#0284C7]"
                      title="Nova pendência"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {colItems.length === 0 && (
                    <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center text-[11px] text-slate-400">
                      Arraste uma pendência aqui
                    </div>
                  )}

                  {colItems.map((p) => {
                    const overdue =
                      p.prazo &&
                      p.status !== "CONCLUIDA" &&
                      String(p.prazo).slice(0, 10) < todayYmd;
                    const isDragging = draggingPendId === p.id;
                    return (
                      <div
                        key={p.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingPendId(p.id);
                          e.dataTransfer.setData("text/plain", String(p.id));
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          setDraggingPendId(null);
                          setDragOverCol(null);
                        }}
                        className={`bg-white rounded-xl border p-3 shadow-sm space-y-2 text-xs cursor-grab active:cursor-grabbing transition-all ${
                          overdue ? "border-red-300 bg-red-50/30" : "border-slate-200 hover:border-sky-300"
                        } ${isDragging ? "opacity-40 scale-95" : ""}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1">
                            <GripVertical className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                p.prioridade === "URGENTE"
                                  ? "bg-red-100 text-red-800"
                                  : p.prioridade === "ALTA"
                                    ? "bg-orange-100 text-orange-800"
                                    : "bg-sky-100 text-sky-800"
                              }`}
                            >
                              {p.prioridade}
                            </span>
                            {p.publica ? (
                              <span
                                title="Visível para toda a equipe"
                                className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9.5px] font-bold inline-flex items-center gap-0.5"
                              >
                                <Globe className="w-2.5 h-2.5" /> Pública
                              </span>
                            ) : (
                              <span
                                title="Visível apenas para responsáveis, participantes e gestão"
                                className="text-slate-400"
                              >
                                <Lock className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-500 flex items-center gap-1">
                            {overdue && <AlertTriangle className="w-3 h-3 text-red-600" />}
                            {formatDateBR(p.prazo)}
                          </span>
                        </div>

                        <button
                          onClick={() => setPendModal({ mode: "edit", item: p })}
                          className="text-left font-bold text-slate-900 hover:text-[#0284C7] block w-full leading-snug"
                        >
                          {p.titulo}
                        </button>

                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-slate-500">
                          <span className="truncate">
                            {p.cliente_nome || "Interna"}
                            {p.sistema_sigla ? ` (${p.sistema_sigla})` : ""}
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <MessageSquare className="w-3 h-3" /> {p.total_eventos ?? 0}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-slate-100">
                          <div className="flex flex-wrap items-center gap-1">
                            {p.responsavel_nome && (
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                {p.responsavel_nome.split(" ")[0]}
                              </span>
                            )}
                            {(p.participantes || []).map((m) => (
                              <span
                                key={m.id}
                                className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-semibold"
                              >
                                +{m.nome.split(" ")[0]}
                              </span>
                            ))}
                          </div>
                          {escopo === "PUBLICAS" &&
                            user.tecnicoId &&
                            p.responsavel_id !== user.tecnicoId && (
                              <button
                                type="button"
                                onClick={() => assumirPendencia(p.id)}
                                className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
                              >
                                Assumir
                              </button>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal: Visualização Bonita da Viagem (para toda a equipe ler orientações!) */}
      {viagemView && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-gradient-to-r from-orange-500 to-amber-500 text-white px-5 py-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <CarFront className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest bg-black/20 px-2 py-0.5 rounded-full">
                    Viagem da Equipe • {viagemView.sistema_sigla}
                  </span>
                  <h3 className="text-base font-extrabold mt-1 leading-tight">
                    {viagemView.titulo}
                  </h3>
                  <p className="text-xs text-orange-50 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5" /> {viagemView.cliente_nome} ({viagemView.cliente_uf})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViagemView(null)}
                className="p-1 hover:bg-white/15 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <span className="text-[10px] text-slate-500 block">Saída</span>
                  <span className="font-bold text-slate-900">
                    {formatDateBR(viagemView.data_saida)}
                  </span>
                  {viagemView.horario_saida && (
                    <span className="text-[11px] text-orange-600 font-semibold flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" /> {viagemView.horario_saida}
                    </span>
                  )}
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <span className="text-[10px] text-slate-500 block">Retorno</span>
                  <span className="font-bold text-slate-900">
                    {viagemView.data_retorno ? formatDateBR(viagemView.data_retorno) : "Mesmo dia"}
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-slate-500 block">Carro / Placa</span>
                  <span className="font-bold text-slate-900 block">
                    {viagemView.veiculo_nome || viagemView.veiculo || "A definir"}
                  </span>
                  {viagemView.veiculo_placa && (
                    <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-slate-800 text-white font-mono text-[10px] font-bold tracking-wider">
                      {viagemView.veiculo_placa}
                    </span>
                  )}
                </div>
              </div>

              {/* Roteiro de Paradas e Encaixes */}
              <div>
                <span className="text-[11px] font-bold text-[#0F294A] uppercase flex items-center gap-1.5 mb-2">
                  <MapPin className="w-3.5 h-3.5 text-orange-500" />
                  Roteiro &amp; Encaixes ({viagemView.paradas?.length || 1})
                </span>
                <div className="space-y-2">
                  {(viagemView.paradas || []).map((p, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-orange-200/80 bg-orange-50/40 p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-orange-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-slate-900">
                            {p.cliente_nome}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              SETOR_PILL[p.sistema_sigla] || "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {SETOR_LABELS[p.sistema_sigla] || p.sistema_sigla}
                          </span>
                        </div>
                        {idx > 0 && (
                          <span className="text-[10px] font-bold uppercase text-orange-700 bg-orange-100 px-2 py-0.5 rounded-full">
                            Encaixe
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pl-7">
                        <Users className="w-3 h-3 text-slate-400" />
                        {p.tecnicos.map((t) => (
                          <span
                            key={t.id}
                            className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-800"
                          >
                            {t.nome}
                          </span>
                        ))}
                      </div>
                      {p.orientacoes && (
                        <p className="text-[11px] text-slate-700 pl-7 pt-0.5">
                          {p.orientacoes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Orientações da Coordenação */}
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] font-bold text-amber-900 uppercase flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" /> Orientações da Coordenação
                </span>
                <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {viagemView.orientacoes || "Nenhuma orientação adicional informada."}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-[11px] text-slate-400">
                  Agendada por {viagemView.criado_por_nome}
                </span>
                <div className="flex flex-wrap gap-2">
                  {isLeaderOrAdmin && (
                    <>
                      <button
                        onClick={async () => {
                          const nextStatus =
                            viagemView.status === "CONCLUIDA" ? "AGENDADA" : "CONCLUIDA";
                          const res = await fetch("/api/viagens", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: viagemView.id, status: nextStatus }),
                          });
                          if (res.ok) {
                            setViagemView(null);
                            loadAll(true);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1 ${
                          viagemView.status === "CONCLUIDA"
                            ? "bg-amber-50 hover:bg-amber-100 text-amber-700"
                            : "bg-emerald-600 hover:bg-emerald-700 text-white"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {viagemView.status === "CONCLUIDA" ? "Reabrir" : "Concluir"}
                      </button>
                      <button
                        onClick={async () => {
                          if (!confirm("Excluir esta viagem da agenda?")) return;
                          const res = await fetch(`/api/viagens?id=${viagemView.id}`, {
                            method: "DELETE",
                          });
                          if (res.ok) {
                            setViagemView(null);
                            loadAll(true);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Excluir
                      </button>
                      <button
                        onClick={() => {
                          const target = viagemView;
                          setViagemView(null);
                          setViagemForm({ mode: "edit", item: target });
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0F294A] hover:bg-[#163A66] text-white font-semibold flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Editar
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => setViagemView(null)}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Exclusivo Líder / Admin: Criar / Editar Viagem da Equipe */}
      {viagemForm && isLeaderOrAdmin && (
        <ViagemFormModal
          mode={viagemForm.mode}
          item={viagemForm.item}
          defaultDate={viagemForm.defaultDate}
          clientes={clientes}
          tecnicos={tecnicos}
          onClose={() => setViagemForm(null)}
          onSaved={() => {
            setViagemForm(null);
            loadAll(true);
          }}
        />
      )}

      {/* Modal Criar / Editar Pendência */}
      {pendModal && (
        <PendenciaModal
          mode={pendModal.mode}
          item={pendModal.item}
          defaultDate={pendModal.defaultDate}
          clientes={clientes}
          sistemas={sistemas}
          tecnicos={tecnicos}
          onClose={() => setPendModal(null)}
          onSaved={() => {
            setPendModal(null);
            loadAll(true);
          }}
        />
      )}
    </div>
  );
}

function EventPill({
  ev,
  todayYmd,
  expanded,
  onClick,
}: {
  ev: CalendarEvent;
  todayYmd: string;
  expanded?: boolean;
  onClick: () => void;
}) {
  const isDone = ev.status === "CONCLUIDA";
  const isCanceled = ev.status === "CANCELADA";

  if (ev.kind === "VIAGEM") {
    if (isDone) {
      return (
        <button
          onClick={onClick}
          title={`VIAGEM CONCLUÍDA: ${ev.title} | Equipe: ${ev.subtitle}`}
          className="w-full text-left px-2 py-1 rounded-md border border-emerald-200 border-l-[3px] border-l-emerald-500 bg-emerald-50/90 text-emerald-800 text-[10.5px] leading-tight transition-all opacity-80"
        >
          <div className="font-semibold truncate flex items-center gap-1 line-through">
            <Check className="w-3 h-3 shrink-0 text-emerald-600" />
            <span className="truncate">{ev.title}</span>
          </div>
        </button>
      );
    }
    return (
      <button
        onClick={onClick}
        title={`VIAGEM: ${ev.title} | Equipe: ${ev.subtitle}`}
        className="w-full text-left px-2 py-1 rounded-md bg-orange-500 hover:bg-orange-600 text-white shadow-sm text-[10.5px] leading-tight transition-all"
      >
        <div className="font-bold truncate flex items-center gap-1">
          <CarFront className="w-3 h-3 shrink-0" />
          <span className="truncate">{ev.title}</span>
        </div>
        {expanded && (
          <div className="text-[9.5px] text-orange-50/95 truncate mt-0.5 font-medium">
            {ev.subtitle}
          </div>
        )}
      </button>
    );
  }

  const isOverdue =
    ev.kind === "PENDENCIA" &&
    !isDone &&
    !isCanceled &&
    ev.dateStr < todayYmd;

  let colorCls =
    "bg-sky-50 text-sky-900 border-sky-200 border-l-[3px] border-l-sky-500 hover:bg-sky-100";
  if (isDone) {
    colorCls =
      "bg-emerald-50/90 text-emerald-800 border-emerald-200 border-l-[3px] border-l-emerald-500 opacity-80";
  } else if (isCanceled) {
    colorCls =
      "bg-slate-100 text-slate-500 border-slate-200 border-l-[3px] border-l-slate-400 opacity-65";
  } else if (ev.kind === "VISITA") {
    colorCls =
      "bg-teal-50 text-teal-900 border-teal-200 border-l-[3px] border-l-teal-500 hover:bg-teal-100";
  } else if (ev.kind === "RETORNO") {
    colorCls =
      "bg-purple-50 text-purple-900 border-purple-200 border-l-[3px] border-l-purple-500 hover:bg-purple-100";
  } else if (isOverdue || ev.prioridade === "URGENTE") {
    colorCls =
      "bg-red-50 text-red-900 border-red-300 border-l-[3px] border-l-red-500 hover:bg-red-100";
  }

  return (
    <button
      onClick={onClick}
      title={`${isDone ? "[CONCLUÍDA] " : isCanceled ? "[CANCELADA] " : ""}${ev.title} — ${ev.subtitle}`}
      className={`w-full text-left px-2 py-1 rounded-md border text-[10.5px] leading-tight transition-all ${colorCls}`}
    >
      <div
        className={`font-semibold truncate flex items-center gap-1 ${
          isDone || isCanceled ? "line-through" : ""
        }`}
      >
        {isDone ? (
          <Check className="w-3 h-3 shrink-0 text-emerald-600" />
        ) : ev.kind === "PENDENCIA" ? (
          <ClipboardList className="w-3 h-3 shrink-0 opacity-80" />
        ) : ev.kind === "VISITA" ? (
          <Briefcase className="w-3 h-3 shrink-0 opacity-80" />
        ) : null}
        <span className="truncate">{ev.title}</span>
      </div>
      {expanded && (
        <div className="text-[9.5px] opacity-80 truncate mt-0.5">{ev.subtitle}</div>
      )}
    </button>
  );
}

function ViagemFormModal({
  mode,
  item,
  defaultDate,
  clientes,
  tecnicos,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  item?: ViagemItem;
  defaultDate?: string;
  clientes: ClienteRow[];
  tecnicos: TecnicoItem[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [titulo, setTitulo] = useState(item?.titulo || "");
  const [objetivo, setObjetivo] = useState(item?.objetivo || "IMPLANTACAO");
  const [dataSaida, setDataSaida] = useState(
    item?.data_saida ? String(item.data_saida).slice(0, 10) : defaultDate || toYMD(new Date())
  );
  const [dataRetorno, setDataRetorno] = useState(
    item?.data_retorno ? String(item.data_retorno).slice(0, 10) : ""
  );
  const [horarioSaida, setHorarioSaida] = useState(item?.horario_saida || "07:30");
  const [veiculoNome, setVeiculoNome] = useState(item?.veiculo_nome || item?.veiculo || "");
  const [veiculoPlaca, setVeiculoPlaca] = useState(item?.veiculo_placa || "");
  const [orientacoes, setOrientacoes] = useState(item?.orientacoes || "");
  const [status, setStatus] = useState<ViagemItem["status"]>(item?.status || "AGENDADA");

  // Paradas / Encaixes na mesma viagem (cada parada define: Setor + Município + Quem vai + Orientações)
  const [paradas, setParadas] = useState<
    {
      sistema_sigla: "SIS" | "SIE" | "SAS" | "SBB";
      cliente_id: string;
      tecnicoIds: number[];
      orientacoes: string;
    }[]
  >(() => {
    if (item?.paradas && item.paradas.length > 0) {
      return item.paradas.map((p) => ({
        sistema_sigla: p.sistema_sigla,
        cliente_id: String(p.cliente_id),
        tecnicoIds: p.tecnicos.map((t) => t.id),
        orientacoes: p.orientacoes || "",
      }));
    }
    const first = clientes[0];
    return [
      {
        sistema_sigla: first?.sistema_sigla || "SIS",
        cliente_id: first ? String(first.id) : "",
        tecnicoIds: [],
        orientacoes: "",
      },
    ];
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addParada() {
    const first = clientes[0];
    setParadas((prev) => [
      ...prev,
      {
        sistema_sigla: first?.sistema_sigla || "SIS",
        cliente_id: first ? String(first.id) : "",
        tecnicoIds: [],
        orientacoes: "",
      },
    ]);
  }

  function removeParada(idx: number) {
    setParadas((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateParada(
    idx: number,
    patch: Partial<{
      sistema_sigla: "SIS" | "SIE" | "SAS" | "SBB";
      cliente_id: string;
      tecnicoIds: number[];
      orientacoes: string;
    }>
  ) {
    setParadas((prev) =>
      prev.map((p, i) => {
        if (i !== idx) return p;
        const next = { ...p, ...patch };
        // Se trocou de setor, seleciona automaticamente o primeiro cliente daquele setor
        if (patch.sistema_sigla && patch.sistema_sigla !== p.sistema_sigla) {
          const firstInSys = clientes.find((c) => c.sistema_sigla === patch.sistema_sigla);
          next.cliente_id = firstInSys ? String(firstInSys.id) : "";
        }
        return next;
      })
    );
  }

  function toggleParadaTech(idx: number, tecId: number) {
    setParadas((prev) =>
      prev.map((p, i) => {
        if (i !== idx) return p;
        const exists = p.tecnicoIds.includes(tecId);
        return {
          ...p,
          tecnicoIds: exists
            ? p.tecnicoIds.filter((x) => x !== tecId)
            : [...p.tecnicoIds, tecId],
        };
      })
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const formattedParadas: ViagemParada[] = [];
    for (let i = 0; i < paradas.length; i++) {
      const p = paradas[i];
      const cli = clientes.find((c) => String(c.id) === p.cliente_id);
      if (!cli) {
        setError(`Selecione o município/cliente na parada ${i + 1}.`);
        return;
      }
      if (p.tecnicoIds.length === 0) {
        setError(`Selecione pelo menos 1 técnico na parada ${i + 1} (${cli.entidade_nome}).`);
        return;
      }
      formattedParadas.push({
        cliente_id: cli.id,
        cliente_nome: cli.entidade_nome,
        sistema_sigla: p.sistema_sigla,
        tecnicos: tecnicos
          .filter((t) => p.tecnicoIds.includes(t.id))
          .map((t) => ({ id: t.id, nome: t.nome })),
        orientacoes: p.orientacoes.trim() || null,
      });
    }

    setSaving(true);
    try {
      const res = await fetch("/api/viagens", {
        method: mode === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item?.id,
          titulo:
            titulo.trim() ||
            `Rota ${formattedParadas.map((p) => p.cliente_nome).join(" / ")}`,
          objetivo,
          data_saida: dataSaida,
          data_retorno: dataRetorno || null,
          horario_saida: horarioSaida || null,
          veiculo_nome: veiculoNome || null,
          veiculo_placa: veiculoPlaca || null,
          paradas: formattedParadas,
          orientacoes: orientacoes || null,
          status,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Erro ao salvar viagem.");
        return;
      }
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!item || !confirm("Excluir esta viagem da agenda?")) return;
    await fetch(`/api/viagens?id=${item.id}`, { method: "DELETE" });
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="bg-gradient-to-r from-orange-500 to-amber-500 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CarFront className="w-5 h-5" />
            <div>
              <h3 className="text-sm font-extrabold">
                {mode === "edit" ? "Editar Viagem e Encaixes" : "Agendar Viagem com Encaixes"}
              </h3>
              <p className="text-[11px] text-orange-50">
                Defina o carro, placa, paradas/encaixes por setor e quais técnicos descem em cada cidade
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 hover:bg-white/15 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700">
              {error}
            </div>
          )}

          {/* Título + Objetivo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Título / Rota da Viagem *
              </label>
              <input
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex.: Rota Ouroeste + Fernandópolis"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Objetivo Geral</label>
              <select
                value={objetivo}
                onChange={(e) => setObjetivo(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
              >
                <option value="IMPLANTACAO">Implantação</option>
                <option value="TREINAMENTO_PRESENCIAL">Treinamento Presencial</option>
                <option value="SUPORTE_IN_LOCO">Suporte In Loco</option>
                <option value="ATUALIZACAO_SERVIDOR">Atualização de Servidor</option>
                <option value="REUNIAO_PREFEITURA">Reunião na Prefeitura</option>
              </select>
            </div>
          </div>

          {/* Datas, Horário + Carro e Placa */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                Data Saída *
              </label>
              <input
                type="date"
                required
                value={dataSaida}
                onChange={(e) => setDataSaida(e.target.value)}
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                Data Retorno
              </label>
              <input
                type="date"
                value={dataRetorno}
                onChange={(e) => setDataRetorno(e.target.value)}
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                Horário
              </label>
              <input
                type="time"
                value={horarioSaida}
                onChange={(e) => setHorarioSaida(e.target.value)}
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                Nome / Modelo Carro
              </label>
              <input
                value={veiculoNome}
                onChange={(e) => setVeiculoNome(e.target.value)}
                placeholder="Ex.: Onix Prata"
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                Placa
              </label>
              <input
                value={veiculoPlaca}
                onChange={(e) => setVeiculoPlaca(e.target.value.toUpperCase())}
                placeholder="ABC-1D23"
                maxLength={12}
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white font-mono uppercase"
              />
            </div>
          </div>

          {/* Paradas e Encaixes na mesma viagem */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#0F294A] uppercase flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-orange-500" />
                Paradas e Encaixes na Mesma Viagem ({paradas.length})
              </span>
              <button
                type="button"
                onClick={addParada}
                className="px-2.5 py-1 rounded-lg bg-orange-100 hover:bg-orange-200 text-orange-900 font-bold text-[11px] flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar Encaixe
              </button>
            </div>

            {paradas.map((p, idx) => {
              const clientesDoSetor = clientes.filter(
                (c) => c.sistema_sigla === p.sistema_sigla
              );
              return (
                <div
                  key={idx}
                  className="bg-orange-50/40 border border-orange-200/80 rounded-xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-orange-900 uppercase">
                      {idx === 0 ? "Parada 1 — Destino Principal" : `Encaixe ${idx + 1}`}
                    </span>
                    {paradas.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeParada(idx)}
                        className="text-red-500 hover:text-red-700 text-[11px] font-semibold flex items-center gap-0.5"
                      >
                        <Trash2 className="w-3 h-3" /> Remover
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                        Setor de Atendimento *
                      </label>
                      <select
                        value={p.sistema_sigla}
                        onChange={(e) =>
                          updateParada(idx, {
                            sistema_sigla: e.target.value as "SIS" | "SIE" | "SAS" | "SBB",
                          })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="SIS">Saúde (SIS)</option>
                        <option value="SIE">Ensino (SIE)</option>
                        <option value="SAS">Social (SAS)</option>
                        <option value="SBB">Biblioteca (SBB)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                        Município / Cliente *
                      </label>
                      <select
                        required
                        value={p.cliente_id}
                        onChange={(e) =>
                          updateParada(idx, { cliente_id: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">-- Selecione o município --</option>
                        {clientesDoSetor.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.entidade_nome} ({c.uf})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                      Quem vai atender nesta parada? *
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {tecnicos.map((t) => {
                        const sel = p.tecnicoIds.includes(t.id);
                        return (
                          <button
                            type="button"
                            key={t.id}
                            onClick={() => toggleParadaTech(idx, t.id)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 border transition-all ${
                              sel
                                ? "bg-orange-500 text-white border-orange-600"
                                : "bg-white text-slate-700 border-slate-200 hover:border-orange-300"
                            }`}
                          >
                            {sel && <Check className="w-3 h-3" />}
                            {t.nome}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <input
                    value={p.orientacoes}
                    onChange={(e) =>
                      updateParada(idx, { orientacoes: e.target.value })
                    }
                    placeholder="Orientações específicas para esta parada/encaixe (opcional)"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              );
            })}
          </div>

          {/* Orientações Gerais */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Orientações Gerais da Viagem
            </label>
            <textarea
              rows={2}
              value={orientacoes}
              onChange={(e) => setOrientacoes(e.target.value)}
              placeholder="Ex.: Abastecer antes de sair, levar notebooks atualizados, confirmar chegada no grupo..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl"
            />
          </div>

          {mode === "edit" && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ViagemItem["status"])}
                className="px-3 py-1.5 border border-slate-300 rounded-xl bg-white"
              >
                <option value="AGENDADA">Agendada</option>
                <option value="EM_ANDAMENTO">Em Andamento</option>
                <option value="CONCLUIDA">Concluída</option>
              </select>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            {mode === "edit" ? (
              <button
                type="button"
                onClick={handleDelete}
                className="px-3 py-2 text-red-600 hover:bg-red-50 rounded-xl font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Excluir Viagem
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 rounded-xl font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white rounded-xl font-bold shadow-sm"
              >
                {saving ? "Salvando..." : mode === "edit" ? "Salvar Alterações" : "Confirmar Viagem"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

function PendenciaModal({
  mode,
  item,
  defaultDate,
  clientes,
  sistemas,
  tecnicos,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  item?: PendenciaItem;
  defaultDate?: string;
  clientes: ClienteRow[];
  sistemas: SistemaItem[];
  tecnicos: TecnicoItem[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [titulo, setTitulo] = useState(item?.titulo || "");
  const [descricao, setDescricao] = useState(item?.descricao || "");
  const [clienteId, setClienteId] = useState(item?.cliente_id ? String(item.cliente_id) : "");
  const [sistemaId, setSistemaId] = useState(item?.sistema_id ? String(item.sistema_id) : "");
  const [responsavelId, setResponsavelId] = useState(
    item?.responsavel_id ? String(item.responsavel_id) : ""
  );
  const [prioridade, setPrioridade] = useState(item?.prioridade || "NORMAL");
  const [status, setStatus] = useState(item?.status || "ABERTA");
  const [prazo, setPrazo] = useState(
    item?.prazo ? String(item.prazo).slice(0, 10) : defaultDate || ""
  );
  const [chamado, setChamado] = useState(item?.numero_chamado || "");
  const [publica, setPublica] = useState(Boolean(item?.publica));
  const [notificarEmail, setNotificarEmail] = useState(false);
  const [participanteIds, setParticipanteIds] = useState<number[]>(
    (item?.participantes || []).map((m) => m.id)
  );
  const [saving, setSaving] = useState(false);

  // Linha do Tempo da Pendência
  const [timeline, setTimeline] = useState<
    { id: number; usuario_nome: string; tipo: string; mensagem: string; criado_em: string }[]
  >([]);
  const [novoComentario, setNovoComentario] = useState("");
  const [sendingComment, setSendingComment] = useState(false);

  async function loadTimeline() {
    if (mode !== "edit" || !item?.id) return;
    const res = await fetch(`/api/pendencias/${item.id}/timeline`);
    if (res.ok) setTimeline((await res.json()).eventos || []);
  }

  useEffect(() => {
    loadTimeline();
  }, [item?.id]);

  function toggleParticipante(id: number) {
    setParticipanteIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    if (!item?.id || !novoComentario.trim()) return;
    setSendingComment(true);
    try {
      const res = await fetch(`/api/pendencias/${item.id}/timeline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensagem: novoComentario.trim() }),
      });
      if (res.ok) {
        setNovoComentario("");
        loadTimeline();
      }
    } finally {
      setSendingComment(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const participantes = tecnicos
        .filter((t) => participanteIds.includes(t.id) && String(t.id) !== responsavelId)
        .map((t) => ({ id: t.id, nome: t.nome }));

      const payload = {
        id: item?.id,
        titulo,
        descricao: descricao || null,
        cliente_id: clienteId ? Number(clienteId) : null,
        sistema_id: sistemaId ? Number(sistemaId) : null,
        responsavel_id: responsavelId ? Number(responsavelId) : null,
        prioridade,
        status,
        prazo: prazo || null,
        numero_chamado: chamado || null,
        publica,
        participantes,
        notificar_email: notificarEmail,
      };
      const res = await fetch("/api/pendencias", {
        method: mode === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) onSaved();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!item || !confirm("Excluir esta pendência?")) return;
    await fetch(`/api/pendencias?id=${item.id}`, { method: "DELETE" });
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto">
      <div
        className={`bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-h-[92vh] flex flex-col overflow-hidden ${
          mode === "edit" ? "max-w-4xl" : "max-w-lg"
        }`}
      >
        <div className="bg-[#0F294A] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm font-bold">
              {mode === "edit" ? "Detalhes e Linha do Tempo da Pendência" : "Nova Pendência"}
            </h3>
            <p className="text-[11px] text-slate-300">
              Os técnicos vinculados recebem notificação automática no sino do sistema.
            </p>
          </div>
          <button type="button" onClick={onClose}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className={`flex-1 overflow-y-auto grid ${
            mode === "edit" ? "grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200" : "grid-cols-1"
          }`}
        >
          {/* Formulário */}
          <form
            onSubmit={handleSubmit}
            className={`p-5 space-y-3 text-xs ${mode === "edit" ? "lg:col-span-7" : ""}`}
          >
            <input
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Título da pendência *"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={clienteId}
                onChange={(e) => setClienteId(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
              >
                <option value="">Cliente (opcional)</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.entidade_nome} ({c.sistema_sigla})
                  </option>
                ))}
              </select>
              <select
                value={sistemaId}
                onChange={(e) => setSistemaId(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
              >
                <option value="">Sistema</option>
                {sistemas.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome} ({s.sigla})
                  </option>
                ))}
              </select>
              <select
                value={responsavelId}
                onChange={(e) => setResponsavelId(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
              >
                <option value="">Técnico Responsável</option>
                {tecnicos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={prazo}
                onChange={(e) => setPrazo(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-xl"
              />
              <select
                value={prioridade}
                onChange={(e) => setPrioridade(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
              >
                <option value="BAIXA">Baixa</option>
                <option value="NORMAL">Normal</option>
                <option value="ALTA">Alta</option>
                <option value="URGENTE">Urgente</option>
              </select>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
              >
                <option value="ABERTA">Aberta</option>
                <option value="EM_ANDAMENTO">Em Andamento</option>
                <option value="AGUARDANDO_CLIENTE">Aguardando Cliente</option>
                <option value="AGUARDANDO_PROGRAMACAO">Aguardando Programação</option>
                <option value="CONCLUIDA">Concluída</option>
              </select>
            </div>

            {/* Vincular mais pessoas da equipe */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#0F294A] flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-[#0284C7]" /> Vincular mais pessoas da equipe
                </span>
                <span className="text-[10px] text-slate-400">Todos vinculados veem e recebem alerta</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {tecnicos
                  .filter((t) => String(t.id) !== responsavelId)
                  .map((t) => {
                    const sel = participanteIds.includes(t.id);
                    return (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => toggleParticipante(t.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 border transition-colors ${
                          sel
                            ? "bg-[#0284C7] text-white border-[#0284C7]"
                            : "bg-white text-slate-700 border-slate-200 hover:border-sky-300"
                        }`}
                      >
                        {sel && <Check className="w-3 h-3" />}
                        {t.nome}
                      </button>
                    );
                  })}
              </div>

              <label className="flex items-center gap-2 pt-1.5 border-t border-slate-200/80 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={publica}
                  onChange={(e) => setPublica(e.target.checked)}
                  className="rounded text-[#0284C7]"
                />
                <Globe className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-[11px] font-semibold text-slate-700">
                  Deixar pendência pública (visível para toda a equipe)
                </span>
              </label>

              <label className="flex items-center gap-2 pt-1.5 border-t border-slate-200/80 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={notificarEmail}
                  onChange={(e) => setNotificarEmail(e.target.checked)}
                  className="rounded text-[#0284C7]"
                />
                <span className="text-[11px] font-semibold text-[#0284C7]">
                  Enviar aviso por e-mail (Webmail) para os demais técnicos vinculados
                </span>
              </label>
            </div>

            <input
              value={chamado}
              onChange={(e) => setChamado(e.target.value)}
              placeholder="Nº Chamado Gestor Fiorilli (opcional)"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl"
            />
            <textarea
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Descrição detalhada..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl"
            />
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              {mode === "edit" ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-3 py-1.5 text-red-600 hover:bg-red-50 rounded-xl flex items-center gap-1 font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Excluir
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-1.5 bg-slate-100 rounded-xl font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 bg-[#0284C7] text-white rounded-xl font-semibold"
                >
                  {saving ? "Salvando..." : "Salvar"}
                </button>
              </div>
            </div>
          </form>

          {/* Linha do Tempo (modo edição) */}
          {mode === "edit" && (
            <div className="lg:col-span-5 bg-slate-50/70 p-4 flex flex-col justify-between gap-3 max-h-[540px]">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[#0F294A] uppercase flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#0284C7]" /> Linha do Tempo ({timeline.length})
                </h4>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                {timeline.length === 0 ? (
                  <p className="text-[11px] text-slate-400 text-center py-8">
                    Nenhum evento registrado ainda.
                  </p>
                ) : (
                  timeline.map((ev) => (
                    <div key={ev.id} className="relative pl-4 border-l-2 border-sky-200 pb-1">
                      <span
                        className={`w-2 h-2 rounded-full absolute -left-[5px] top-1 ${
                          ev.tipo === "STATUS"
                            ? "bg-amber-500"
                            : ev.tipo === "CRIACAO"
                              ? "bg-emerald-500"
                              : "bg-[#0284C7]"
                        }`}
                      />
                      <div className="bg-white border border-slate-200/90 rounded-lg p-2.5 shadow-sm">
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="font-bold text-[#0F294A]">{ev.usuario_nome}</span>
                          <span className="text-slate-400">{formatDateTimeBR(ev.criado_em)}</span>
                        </div>
                        <p className="text-[11px] text-slate-700 mt-1 whitespace-pre-wrap">
                          {ev.mensagem}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handlePostComment} className="flex gap-1.5 pt-2 border-t border-slate-200">
                <input
                  value={novoComentario}
                  onChange={(e) => setNovoComentario(e.target.value)}
                  placeholder="Adicionar atualização na linha do tempo..."
                  className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={sendingComment || !novoComentario.trim()}
                  className="px-3 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white rounded-lg flex items-center gap-1 text-xs font-semibold"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

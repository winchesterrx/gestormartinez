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
} from "lucide-react";
import type { ClienteRow, SistemaItem, TecnicoItem, UserSession } from "@/types";
import { formatDateBR, normalizeText } from "@/lib/utils";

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
}: {
  user: UserSession;
  tecnicos: TecnicoItem[];
  sistemas: SistemaItem[];
}) {
  const isLeaderOrAdmin = user.perfil === "ADMIN" || user.perfil === "LIDER";

  const [viagens, setViagens] = useState<ViagemItem[]>([]);
  const [pendencias, setPendencias] = useState<PendenciaItem[]>([]);
  const [visitas, setVisitas] = useState<VisitaItem[]>([]);
  const [clientes, setClientes] = useState<ClienteRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Modo de visualização
  const [modo, setModo] = useState<"mensal" | "semanal" | "kanban">("mensal");
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());

  // Filtros minimalistas (popover recolhível para ocupar mínimo de tela)
  const [showFilters, setShowFilters] = useState(false);
  const [fTipo, setFTipo] = useState<"TODOS" | "VIAGEM" | "PENDENCIA" | "VISITA" | "RETORNO">("TODOS");
  const [fTecnico, setFTecnico] = useState("TODOS");
  const [fSistema, setFSistema] = useState("TODOS");
  const [fBusca, setFBusca] = useState("");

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

  async function loadAll() {
    setLoading(true);
    try {
      const [viagRes, pRes, vRes, cRes] = await Promise.all([
        fetch("/api/viagens"),
        fetch("/api/pendencias"),
        fetch("/api/visitas"),
        fetch("/api/clientes?situacao=ATIVO"),
      ]);
      if (viagRes.ok) setViagens((await viagRes.json()).viagens || []);
      if (pRes.ok) setPendencias((await pRes.json()).pendencias || []);
      if (vRes.ok) setVisitas((await vRes.json()).visitas || []);
      if (cRes.ok) setClientes((await cRes.json()).clientes || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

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
      evs.push({
        uid: `p-${p.id}`,
        kind: "PENDENCIA",
        dateStr: String(p.prazo).slice(0, 10),
        title: p.titulo,
        subtitle: [p.cliente_nome || "Interna", p.responsavel_nome].filter(Boolean).join(" • "),
        tecnicoIds: p.responsavel_id ? [p.responsavel_id] : [],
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

  const filteredEvents = useMemo(() => {
    const q = normalizeText(fBusca);
    const tecNum = fTecnico !== "TODOS" ? Number(fTecnico) : null;
    return allEvents.filter((e) => {
      if (fTipo !== "TODOS" && e.kind !== fTipo) return false;
      if (tecNum !== null && !e.tecnicoIds.includes(tecNum)) return false;
      if (fSistema !== "TODOS" && e.sistemaSigla !== fSistema) return false;
      if (q && !normalizeText(`${e.title} ${e.subtitle}`).includes(q)) return false;
      return true;
    });
  }, [allEvents, fTipo, fTecnico, fSistema, fBusca]);

  const filteredPendencias = useMemo(() => {
    const q = normalizeText(fBusca);
    return pendencias.filter((p) => {
      if (fTecnico !== "TODOS" && String(p.responsavel_id || "") !== fTecnico) return false;
      if (fSistema !== "TODOS" && p.sistema_sigla !== fSistema) return false;
      if (q && !normalizeText(`${p.titulo} ${p.cliente_nome || ""}`).includes(q)) return false;
      return true;
    });
  }, [pendencias, fTecnico, fSistema, fBusca]);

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
    await fetch("/api/pendencias", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: newStatus }),
    });
    loadAll();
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
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                    fTipo === k
                      ? "bg-[#0F294A] text-white"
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

        {/* Direita: Botão Filtros (popover) + Ações */}
        <div className="flex items-center gap-1.5 relative">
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
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Carregando agenda da equipe...
        </div>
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
                  className={`min-h-[128px] p-2 flex flex-col gap-1.5 transition-colors ${
                    !cell.inMonth
                      ? "bg-slate-50/80 text-slate-400"
                      : cell.isWeekend
                        ? "bg-slate-50/35"
                        : "bg-white"
                  } ${isToday ? "ring-2 ring-inset ring-[#0284C7] bg-sky-50/30" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-extrabold ${
                        isToday
                          ? "bg-[#0284C7] text-white w-6 h-6 rounded-full flex items-center justify-center shadow-sm"
                          : cell.inMonth
                            ? "text-slate-800"
                            : "text-slate-400"
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>

                    <div className="flex items-center gap-0.5 opacity-30 hover:opacity-100 transition-opacity">
                      {isLeaderOrAdmin && (
                        <button
                          onClick={() =>
                            setViagemForm({ mode: "create", defaultDate: cell.ymd })
                          }
                          title="Agendar viagem neste dia"
                          className="p-1 rounded hover:bg-orange-100 text-orange-600"
                        >
                          <CarFront className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        onClick={() =>
                          setPendModal({ mode: "create", defaultDate: cell.ymd })
                        }
                        title="Nova pendência neste dia"
                        className="p-1 rounded hover:bg-sky-100 text-sky-600"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1 overflow-y-auto max-h-[96px] pr-0.5">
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
        /* KANBAN INTERATIVO */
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

            return (
              <div
                key={colStatus}
                className={`bg-slate-100/80 rounded-2xl border border-slate-200 border-t-4 ${topBorder} p-3 space-y-2.5 min-h-[360px]`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#0F294A] uppercase">
                    {colLabel} ({colItems.length})
                  </h3>
                  <button
                    onClick={() => setPendModal({ mode: "create", defaultDate: todayYmd })}
                    className="p-1 text-slate-500 hover:text-[#0284C7]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {colItems.map((p) => {
                  const overdue =
                    p.prazo &&
                    p.status !== "CONCLUIDA" &&
                    String(p.prazo).slice(0, 10) < todayYmd;
                  return (
                    <div
                      key={p.id}
                      className={`bg-white rounded-xl border p-3 shadow-sm space-y-2 text-xs ${
                        overdue ? "border-red-300 bg-red-50/30" : "border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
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
                        <span className="text-[10px] text-slate-500 flex items-center gap-1">
                          {overdue && <AlertTriangle className="w-3 h-3 text-red-600" />}
                          {formatDateBR(p.prazo)}
                        </span>
                      </div>

                      <button
                        onClick={() => setPendModal({ mode: "edit", item: p })}
                        className="text-left font-bold text-slate-900 hover:text-[#0284C7] block w-full"
                      >
                        {p.titulo}
                      </button>

                      <p className="text-[11px] text-slate-500">
                        {p.cliente_nome || "Interna"}
                        {p.sistema_sigla ? ` (${p.sistema_sigla})` : ""} •{" "}
                        {p.responsavel_nome || "Sem resp."}
                      </p>

                      <select
                        value={p.status}
                        onChange={(e) => quickMovePendencia(p.id, e.target.value)}
                        className="w-full px-2 py-1 text-[11px] border border-slate-200 rounded-lg bg-slate-50"
                      >
                        <option value="ABERTA">Aberta</option>
                        <option value="EM_ANDAMENTO">Em Andamento</option>
                        <option value="AGUARDANDO_CLIENTE">Aguardando Cliente</option>
                        <option value="AGUARDANDO_PROGRAMACAO">Aguardando Programação</option>
                        <option value="CONCLUIDA">Concluída</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            );
          })}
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
                <div className="flex gap-2">
                  {isLeaderOrAdmin && (
                    <button
                      onClick={() => {
                        const target = viagemView;
                        setViagemView(null);
                        setViagemForm({ mode: "edit", item: target });
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0F294A] hover:bg-[#163A66] text-white font-semibold flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Editar Viagem
                    </button>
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
            loadAll();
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
            loadAll();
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
  if (ev.kind === "VIAGEM") {
    return (
      <button
        onClick={onClick}
        title={`VIAGEM: ${ev.title} | Equipe: ${ev.subtitle}`}
        className="w-full text-left px-2 py-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-sm text-[11px] leading-tight transition-all"
      >
        <div className="font-bold truncate flex items-center gap-1">
          <CarFront className="w-3 h-3 shrink-0" />
          <span className="truncate">{ev.title}</span>
        </div>
        <div className="text-[9.5px] text-orange-50 truncate mt-0.5 font-medium">
          Equipe: {ev.subtitle}
        </div>
      </button>
    );
  }

  const isOverdue =
    ev.kind === "PENDENCIA" &&
    ev.status !== "CONCLUIDA" &&
    ev.dateStr < todayYmd;
  const isDone = ev.kind === "PENDENCIA" && ev.status === "CONCLUIDA";

  let colorCls = "bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100";
  if (ev.kind === "VISITA") {
    colorCls = "bg-teal-50 text-teal-900 border-teal-200 hover:bg-teal-100";
  } else if (ev.kind === "RETORNO") {
    colorCls = "bg-purple-50 text-purple-900 border-purple-200 hover:bg-purple-100";
  } else if (isDone) {
    colorCls = "bg-emerald-50 text-emerald-800 border-emerald-200 line-through opacity-75";
  } else if (isOverdue || ev.prioridade === "URGENTE") {
    colorCls = "bg-red-50 text-red-900 border-red-300 hover:bg-red-100";
  }

  return (
    <button
      onClick={onClick}
      title={`${ev.title} — ${ev.subtitle}`}
      className={`w-full text-left px-2 py-1 rounded-lg border text-[10.5px] leading-tight transition-colors ${colorCls}`}
    >
      <div className="font-bold truncate flex items-center gap-1">
        {ev.kind === "PENDENCIA" && <ClipboardList className="w-2.5 h-2.5 shrink-0" />}
        {ev.kind === "VISITA" && <Briefcase className="w-2.5 h-2.5 shrink-0" />}
        <span className="truncate">{ev.title}</span>
      </div>
      {expanded && (
        <div className="text-[10px] opacity-80 truncate mt-0.5">{ev.subtitle}</div>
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
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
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
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="bg-[#0F294A] text-white px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-sm font-bold">
            {mode === "edit" ? "Editar Pendência" : "Nova Pendência"}
          </h3>
          <button type="button" onClick={onClose}>
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-3 text-xs">
          <input
            required
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Título da pendência *"
            className="w-full px-3 py-2 border border-slate-300 rounded-xl"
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
        </div>
      </form>
    </div>
  );
}

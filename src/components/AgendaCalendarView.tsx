"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  LayoutGrid,
  Columns,
  Car,
  ClipboardList,
  RotateCcw,
  X,
  Search,
  AlertTriangle,
  Trash2,
} from "lucide-react";
import type { ClienteRow, SistemaItem, TecnicoItem } from "@/types";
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

interface CalendarEvent {
  uid: string;
  kind: "PENDENCIA" | "VISITA" | "RETORNO";
  dateStr: string; // YYYY-MM-DD
  title: string;
  subtitle: string;
  tecnicoId: number | null;
  tecnicoNome: string | null;
  sistemaSigla: string | null;
  status?: string;
  prioridade?: string;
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

export function AgendaCalendarView({
  tecnicos,
  sistemas,
}: {
  tecnicos: TecnicoItem[];
  sistemas: SistemaItem[];
}) {
  const [pendencias, setPendencias] = useState<PendenciaItem[]>([]);
  const [visitas, setVisitas] = useState<VisitaItem[]>([]);
  const [clientes, setClientes] = useState<ClienteRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Modo de visualização
  const [modo, setModo] = useState<"mensal" | "semanal" | "kanban">("mensal");
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());

  // Filtros dinâmicos
  const [fTipo, setFTipo] = useState<"TODOS" | "PENDENCIA" | "VISITA" | "RETORNO">("TODOS");
  const [fTecnico, setFTecnico] = useState("TODOS");
  const [fSistema, setFSistema] = useState("TODOS");
  const [fBusca, setFBusca] = useState("");

  // Modal de Criar / Editar Pendência
  const [pendModal, setPendModal] = useState<{
    mode: "create" | "edit";
    item?: PendenciaItem;
    defaultDate?: string;
  } | null>(null);

  // Modal de Criar / Editar Visita / Viagem
  const [visModal, setVisModal] = useState<{
    mode: "create" | "edit";
    item?: VisitaItem;
    defaultDate?: string;
  } | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [pRes, vRes, cRes] = await Promise.all([
        fetch("/api/pendencias"),
        fetch("/api/visitas"),
        fetch("/api/clientes?situacao=ATIVO"),
      ]);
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

  // Unifica Pendências + Visitas/Viagens + Retornos Agendados em eventos do calendário
  const allEvents = useMemo<CalendarEvent[]>(() => {
    const evs: CalendarEvent[] = [];
    for (const p of pendencias) {
      if (!p.prazo) continue;
      evs.push({
        uid: `p-${p.id}`,
        kind: "PENDENCIA",
        dateStr: String(p.prazo).slice(0, 10),
        title: p.titulo,
        subtitle: [p.cliente_nome || "Interna", p.responsavel_nome].filter(Boolean).join(" • "),
        tecnicoId: p.responsavel_id,
        tecnicoNome: p.responsavel_nome,
        sistemaSigla: p.sistema_sigla,
        status: p.status,
        prioridade: p.prioridade,
        rawPendencia: p,
      });
    }
    for (const v of visitas) {
      if (v.data_atividade) {
        evs.push({
          uid: `v-${v.id}`,
          kind: "VISITA",
          dateStr: String(v.data_atividade).slice(0, 10),
          title: `${v.cliente_nome} (${v.tipo_atividade.replace(/_/g, " ")})`,
          subtitle: `${v.modalidade} • ${v.tecnico_nome || "Sem técnico"}`,
          tecnicoId: v.tecnico_id,
          tecnicoNome: v.tecnico_nome,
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
          tecnicoId: v.tecnico_id,
          tecnicoNome: v.tecnico_nome,
          sistemaSigla: v.sistema_sigla,
          rawVisita: v,
        });
      }
    }
    return evs;
  }, [pendencias, visitas]);

  const filteredEvents = useMemo(() => {
    const q = normalizeText(fBusca);
    return allEvents.filter((e) => {
      if (fTipo !== "TODOS" && e.kind !== fTipo) return false;
      if (fTecnico !== "TODOS" && String(e.tecnicoId || "") !== fTecnico) return false;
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

  // Dias do mês atual (grade 6x7 = 42 células)
  const monthGrid = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const startDate = new Date(year, month, 1 - startOffset);
    const cells: { date: Date; ymd: string; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      cells.push({
        date: d,
        ymd: toYMD(d),
        inMonth: d.getMonth() === month,
      });
    }
    return cells;
  }, [cursorDate]);

  // Dias da semana atual (Dom → Sáb)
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
    if (modo === "semanal") {
      d.setDate(d.getDate() + delta * 7);
    } else {
      d.setMonth(d.getMonth() + delta);
    }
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

  return (
    <div className="space-y-4">
      {/* Cabeçalho e Ações */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-[#0284C7]" /> Agenda, Viagens e Pendências
          </h2>
          <p className="text-xs text-slate-500">
            Calendário dinâmico de visitas presenciais, viagens, retornos e prazos de pendências por técnico. Clique em qualquer dia ou evento para incluir/editar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border border-slate-300 rounded-xl overflow-hidden text-xs font-semibold">
            <button
              onClick={() => setModo("mensal")}
              className={`px-3 py-1.5 flex items-center gap-1 ${
                modo === "mensal" ? "bg-[#0F294A] text-white" : "bg-white text-slate-700"
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" /> Mensal
            </button>
            <button
              onClick={() => setModo("semanal")}
              className={`px-3 py-1.5 flex items-center gap-1 ${
                modo === "semanal" ? "bg-[#0F294A] text-white" : "bg-white text-slate-700"
              }`}
            >
              <Columns className="w-3.5 h-3.5" /> Semanal
            </button>
            <button
              onClick={() => setModo("kanban")}
              className={`px-3 py-1.5 flex items-center gap-1 ${
                modo === "kanban" ? "bg-[#0F294A] text-white" : "bg-white text-slate-700"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kanban
            </button>
          </div>

          <button
            onClick={() => setPendModal({ mode: "create", defaultDate: todayYmd })}
            className="px-3 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-xl flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Pendência
          </button>
          <button
            onClick={() => setVisModal({ mode: "create", defaultDate: todayYmd })}
            className="px-3 py-2 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white rounded-xl flex items-center gap-1.5"
          >
            <Car className="w-3.5 h-3.5" /> Visita / Viagem
          </button>
        </div>
      </div>

      {/* Filtros Dinâmicos + Navegação de Data */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[180px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={fBusca}
              onChange={(e) => setFBusca(e.target.value)}
              placeholder="Filtrar por município ou título..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          {modo !== "kanban" && (
            <select
              value={fTipo}
              onChange={(e) =>
                setFTipo(e.target.value as "TODOS" | "PENDENCIA" | "VISITA" | "RETORNO")
              }
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="TODOS">Tipo: Todos</option>
              <option value="PENDENCIA">Somente Pendências</option>
              <option value="VISITA">Somente Visitas / Viagens</option>
              <option value="RETORNO">Somente Retornos Agendados</option>
            </select>
          )}

          <select
            value={fTecnico}
            onChange={(e) => setFTecnico(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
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
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="TODOS">Sistema: Todos</option>
            <option value="SIS">Saúde (SIS)</option>
            <option value="SIE">Ensino (SIE)</option>
            <option value="SAS">Social (SAS)</option>
            <option value="SBB">Biblioteca (SBB)</option>
          </select>

          {(fTipo !== "TODOS" || fTecnico !== "TODOS" || fSistema !== "TODOS" || fBusca) && (
            <button
              onClick={() => {
                setFTipo("TODOS");
                setFTecnico("TODOS");
                setFSistema("TODOS");
                setFBusca("");
              }}
              className="px-2 py-1.5 text-xs text-slate-500 hover:text-[#0284C7] flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Limpar
            </button>
          )}
        </div>

        {modo !== "kanban" && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigatePeriod(-1)}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-[#0F294A] min-w-[130px] text-center">
              {MONTHS_PT[cursorDate.getMonth()]} {cursorDate.getFullYear()}
            </span>
            <button
              onClick={() => navigatePeriod(1)}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCursorDate(new Date())}
              className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700"
            >
              Hoje
            </button>
          </div>
        )}
      </div>

      {/* Legenda rápida */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 px-1">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Pendência
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Pendência Vencida / Urgente
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-teal-600" /> Visita / Viagem / Treinamento
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-600" /> Retorno Agendado
        </span>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Carregando agenda...
        </div>
      ) : modo === "mensal" ? (
        /* CALENDÁRIO MENSAL */
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="grid grid-cols-7 bg-[#0F294A] text-white text-[11px] font-bold uppercase text-center">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-2 border-r border-slate-700/60 last:border-r-0">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
            {monthGrid.map((cell) => {
              const dayEvents = eventsByDate.get(cell.ymd) || [];
              const isToday = cell.ymd === todayYmd;
              return (
                <div
                  key={cell.ymd}
                  className={`min-h-[110px] p-1.5 flex flex-col gap-1 transition-colors ${
                    cell.inMonth ? "bg-white" : "bg-slate-50/70 text-slate-400"
                  } ${isToday ? "ring-2 ring-inset ring-[#0284C7] bg-sky-50/30" : ""}`}
                >
                  <div className="flex items-center justify-between px-1">
                    <span
                      className={`text-xs font-bold ${
                        isToday
                          ? "bg-[#0284C7] text-white w-5 h-5 rounded-full flex items-center justify-center text-[11px]"
                          : ""
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>
                    <button
                      onClick={() =>
                        setVisModal({ mode: "create", defaultDate: cell.ymd })
                      }
                      title="Agendar visita/viagem neste dia"
                      className="opacity-40 hover:opacity-100 p-0.5 rounded hover:bg-slate-100 text-slate-600"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="space-y-1 overflow-y-auto max-h-[84px]">
                    {dayEvents.map((ev) => (
                      <EventPill
                        key={ev.uid}
                        ev={ev}
                        todayYmd={todayYmd}
                        onClick={() => {
                          if (ev.rawPendencia) {
                            setPendModal({ mode: "edit", item: ev.rawPendencia });
                          } else if (ev.rawVisita) {
                            setVisModal({ mode: "edit", item: ev.rawVisita });
                          }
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
        /* CALENDÁRIO SEMANAL */
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2.5">
          {weekGrid.map((day) => {
            const dayEvents = eventsByDate.get(day.ymd) || [];
            const isToday = day.ymd === todayYmd;
            return (
              <div
                key={day.ymd}
                className={`bg-white rounded-2xl border p-3 min-h-[300px] flex flex-col gap-2 ${
                  isToday ? "border-[#0284C7] ring-1 ring-[#0284C7]" : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      {WEEKDAYS[day.date.getDay()]}
                    </p>
                    <p className="text-sm font-bold text-[#0F294A]">
                      {day.date.getDate()}/{String(day.date.getMonth() + 1).padStart(2, "0")}
                    </p>
                  </div>
                  <button
                    onClick={() => setPendModal({ mode: "create", defaultDate: day.ymd })}
                    title="Nova pendência neste dia"
                    className="p-1 rounded-lg bg-slate-100 hover:bg-sky-100 text-slate-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1.5 flex-1">
                  {dayEvents.length === 0 ? (
                    <p className="text-[11px] text-slate-400 text-center pt-6">Livre</p>
                  ) : (
                    dayEvents.map((ev) => (
                      <EventPill
                        key={ev.uid}
                        ev={ev}
                        todayYmd={todayYmd}
                        expanded
                        onClick={() => {
                          if (ev.rawPendencia) {
                            setPendModal({ mode: "edit", item: ev.rawPendencia });
                          } else if (ev.rawVisita) {
                            setVisModal({ mode: "edit", item: ev.rawVisita });
                          }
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
        /* KANBAN INTERATIVO DE PENDÊNCIAS */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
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
                className={`bg-slate-100/80 rounded-2xl border border-slate-200 border-t-4 ${topBorder} p-3 space-y-2.5 min-h-[340px]`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#0F294A] uppercase">
                    {colLabel} ({colItems.length})
                  </h3>
                  <button
                    onClick={() => setPendModal({ mode: "create", defaultDate: todayYmd })}
                    className="p-1 text-slate-500 hover:text-[#0284C7]"
                    title="Adicionar pendência"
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

      {/* Modal Criar / Editar Visita / Viagem */}
      {visModal && (
        <VisitaModal
          mode={visModal.mode}
          item={visModal.item}
          defaultDate={visModal.defaultDate}
          clientes={clientes}
          tecnicos={tecnicos}
          onClose={() => setVisModal(null)}
          onSaved={() => {
            setVisModal(null);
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
  const isOverdue =
    ev.kind === "PENDENCIA" &&
    ev.status !== "CONCLUIDA" &&
    ev.dateStr < todayYmd;
  const isDone = ev.kind === "PENDENCIA" && ev.status === "CONCLUIDA";

  let colorCls = "bg-sky-100 text-sky-900 border-sky-200 hover:bg-sky-200/70";
  if (ev.kind === "VISITA") {
    colorCls = "bg-teal-100 text-teal-900 border-teal-200 hover:bg-teal-200/70";
  } else if (ev.kind === "RETORNO") {
    colorCls = "bg-purple-100 text-purple-900 border-purple-200 hover:bg-purple-200/70";
  } else if (isDone) {
    colorCls = "bg-emerald-50 text-emerald-800 border-emerald-200 line-through opacity-75";
  } else if (isOverdue || ev.prioridade === "URGENTE") {
    colorCls = "bg-red-100 text-red-900 border-red-300 hover:bg-red-200/70";
  }

  return (
    <button
      onClick={onClick}
      title={`${ev.title} — ${ev.subtitle}`}
      className={`w-full text-left px-1.5 py-1 rounded border text-[10.5px] leading-tight transition-colors ${colorCls}`}
    >
      <div className="font-bold truncate flex items-center gap-1">
        {ev.kind === "VISITA" && <Car className="w-2.5 h-2.5 shrink-0" />}
        {ev.kind === "PENDENCIA" && <ClipboardList className="w-2.5 h-2.5 shrink-0" />}
        <span className="truncate">{ev.title}</span>
      </div>
      {expanded && (
        <div className="text-[10px] opacity-80 truncate mt-0.5">{ev.subtitle}</div>
      )}
    </button>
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
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={clienteId}
              onChange={(e) => setClienteId(e.target.value)}
              className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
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
              className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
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
              className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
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
              className="px-2.5 py-2 border border-slate-300 rounded-lg"
            />
            <select
              value={prioridade}
              onChange={(e) => setPrioridade(e.target.value)}
              className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="BAIXA">Baixa</option>
              <option value="NORMAL">Normal</option>
              <option value="ALTA">Alta</option>
              <option value="URGENTE">Urgente</option>
            </select>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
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
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
          <textarea
            rows={3}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Descrição detalhada..."
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            {mode === "edit" ? (
              <button
                type="button"
                onClick={handleDelete}
                className="px-3 py-1.5 text-red-600 hover:bg-red-50 rounded-lg flex items-center gap-1 font-semibold"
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
                className="px-3.5 py-1.5 bg-slate-100 rounded-lg font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 bg-[#0284C7] text-white rounded-lg font-semibold"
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

function VisitaModal({
  mode,
  item,
  defaultDate,
  clientes,
  tecnicos,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  item?: VisitaItem;
  defaultDate?: string;
  clientes: ClienteRow[];
  tecnicos: TecnicoItem[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [clienteId, setClienteId] = useState(
    item?.cliente_id ? String(item.cliente_id) : clientes[0] ? String(clientes[0].id) : ""
  );
  const [tecnicoId, setTecnicoId] = useState(
    item?.tecnico_id ? String(item.tecnico_id) : ""
  );
  const [tipo, setTipo] = useState(item?.tipo_atividade || "VISITA_TECNICA");
  const [modalidade, setModalidade] = useState(item?.modalidade || "PRESENCIAL");
  const [dataAtiv, setDataAtiv] = useState(
    item?.data_atividade ? String(item.data_atividade).slice(0, 10) : defaultDate || toYMD(new Date())
  );
  const [retorno, setRetorno] = useState(
    item?.proximo_acompanhamento ? String(item.proximo_acompanhamento).slice(0, 10) : ""
  );
  const [modulosEnv, setModulosEnv] = useState(item?.modulos_envolvidos || "");
  const [descricao, setDescricao] = useState(item?.descricao || "");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!clienteId) return;
    setSaving(true);
    try {
      const payload = {
        id: item?.id,
        cliente_id: Number(clienteId),
        tecnico_id: tecnicoId ? Number(tecnicoId) : null,
        tipo_atividade: tipo,
        modalidade,
        data_atividade: dataAtiv,
        modulos_envolvidos: modulosEnv || null,
        descricao,
        necessita_retorno: Boolean(retorno),
        proximo_acompanhamento: retorno || null,
      };
      const res = await fetch("/api/visitas", {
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
    if (!item || !confirm("Excluir esta visita/viagem da agenda?")) return;
    await fetch(`/api/visitas?id=${item.id}`, { method: "DELETE" });
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="bg-teal-700 text-white px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Car className="w-4 h-4" />
            {mode === "edit" ? "Editar Visita / Viagem" : "Agendar Visita / Viagem / Treinamento"}
          </h3>
          <button type="button" onClick={onClose}>
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-3 text-xs">
          <select
            required
            value={clienteId}
            onChange={(e) => setClienteId(e.target.value)}
            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Selecione o município / cliente *</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.entidade_nome} ({c.sistema_sigla})
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={tecnicoId}
              onChange={(e) => setTecnicoId(e.target.value)}
              className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Técnico</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
              className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="VISITA_TECNICA">Visita Técnica / Viagem</option>
              <option value="TREINAMENTO">Treinamento</option>
              <option value="IMPLANTACAO">Implantação</option>
              <option value="ACOMPANHAMENTO">Acompanhamento</option>
              <option value="SUPORTE_LOCAL">Suporte Local</option>
              <option value="REUNIAO">Reunião</option>
            </select>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                Data da Visita / Viagem *
              </label>
              <input
                type="date"
                required
                value={dataAtiv}
                onChange={(e) => setDataAtiv(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                Retorno Agendado (gera alerta)
              </label>
              <input
                type="date"
                value={retorno}
                onChange={(e) => setRetorno(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={modalidade}
              onChange={(e) => setModalidade(e.target.value)}
              className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="PRESENCIAL">Presencial (Viagem)</option>
              <option value="REMOTO">Remoto</option>
              <option value="HIBRIDO">Híbrido</option>
            </select>
            <input
              value={modulosEnv}
              onChange={(e) => setModulosEnv(e.target.value)}
              placeholder="Módulos envolvidos"
              className="px-2.5 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <textarea
            required
            rows={3}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Descrição do roteiro / atividades *"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            {mode === "edit" ? (
              <button
                type="button"
                onClick={handleDelete}
                className="px-3 py-1.5 text-red-600 hover:bg-red-50 rounded-lg flex items-center gap-1 font-semibold"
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
                className="px-3.5 py-1.5 bg-slate-100 rounded-lg font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-semibold"
              >
                {saving ? "Salvando..." : "Salvar na Agenda"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

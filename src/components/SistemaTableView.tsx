"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Plus,
  Search,
  KeyRound,
  MoreVertical,
  Check,
  X,
  HelpCircle,
  Minus,
  FileDown,
  FileSpreadsheet,
  SlidersHorizontal,
  Filter,
  Save,
  RotateCcw,
  Edit3,
  Eye,
  Power,
  Trash2,
  Maximize2,
  Minimize2,
  Columns3,
} from "lucide-react";
import type { ClienteRow, ModuloItem, SistemaItem, TecnicoItem, UserSession } from "@/types";
import {
  normalizeText,
  TIPO_APLICACAO_LABELS,
  HOSPEDAGEM_LABELS,
  FIREBIRD_LABELS,
  STATUS_MODULO_LABELS,
} from "@/lib/utils";
import { exportSistemaPDF, exportSistemaExcel } from "@/lib/exports";
import { cachedFetch, getCached, invalidateCache } from "@/lib/clientCache";
import { TableSkeleton } from "./LoadingSkeletons";
import { ClienteFormModal } from "./ClienteFormModal";
import { AcessosModal } from "./AcessosModal";

interface Props {
  sistema: SistemaItem;
  modulos: ModuloItem[];
  tecnicos: TecnicoItem[];
  user: UserSession;
  initialTecnicoFilter?: number | null;
  onOpenFicha: (clienteId: number) => void;
  onClearInitialTecnico?: () => void;
}

const NEXT_STATUS: Record<string, string> = {
  UTILIZA: "NAO_UTILIZA",
  NAO_UTILIZA: "A_VERIFICAR",
  A_VERIFICAR: "NAO_SE_APLICA",
  NAO_SE_APLICA: "UTILIZA",
};

export function SistemaTableView({
  sistema,
  modulos,
  tecnicos,
  user,
  initialTecnicoFilter,
  onOpenFicha,
  onClearInitialTecnico,
}: Props) {
  const [clientes, setClientes] = useState<ClienteRow[]>(() => {
    const c = getCached<{ clientes?: ClienteRow[] }>(
      `/api/clientes?sistema=${sistema.sigla}&situacao=ATIVO`
    );
    return c?.clientes || [];
  });
  const [loading, setLoading] = useState(
    () => !getCached(`/api/clientes?sistema=${sistema.sigla}&situacao=ATIVO`)
  );

  // Filtros (painel recolhível!)
  const [showFilters, setShowFilters] = useState(false);
  const [busca, setBusca] = useState("");
  const [fTipo, setFTipo] = useState("TODOS");
  const [fHosp, setFHosp] = useState("TODOS");
  const [fFb, setFFb] = useState("TODOS");
  const [fTec, setFTec] = useState(initialTecnicoFilter ? String(initialTecnicoFilter) : "TODOS");
  const [fSituacao, setFSituacao] = useState("ATIVO");
  const [fModuloId, setFModuloId] = useState("TODOS");
  const [fModuloStatus, setFModuloStatus] = useState("UTILIZA");
  const [fAcesso, setFAcesso] = useState("TODOS");

  // Visualização, Tela Cheia e Colunas
  const [fullscreen, setFullscreen] = useState(false);
  const [compacto, setCompacto] = useState(true);
  const [grupoFiltro, setGrupoFiltro] = useState("TODOS");
  const [hiddenCols, setHiddenCols] = useState<number[]>([]);
  const [showColPicker, setShowColPicker] = useState(false);

  // Modo edição rápida
  const [quickEdit, setQuickEdit] = useState(false);
  const [pendingChanges, setPendingChanges] = useState<Record<string, string>>({});
  const [savingQuick, setSavingQuick] = useState(false);

  // Modais e menu de 3 pontos (renderizado em Portal fixed z-[9999] para nunca ficar atrás de colunas sticky)
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingCliente, setEditingCliente] = useState<ClienteRow | null>(null);
  const [acessoTarget, setAcessoTarget] = useState<ClienteRow | null>(null);
  const [menuState, setMenuState] = useState<{
    cliente: ClienteRow;
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (initialTecnicoFilter) {
      setFTec(String(initialTecnicoFilter));
      onClearInitialTecnico?.();
    }
  }, [initialTecnicoFilter, onClearInitialTecnico]);

  // Tecla ESC fecha menu de ações, seletor de colunas ou sai da tela cheia
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (menuState) setMenuState(null);
        else if (showColPicker) setShowColPicker(false);
        else if (fullscreen) setFullscreen(false);
      }
    }
    function onResize() {
      if (menuState) setMenuState(null);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [fullscreen, menuState, showColPicker]);

  function handleOpenRowMenu(c: ClienteRow, btnEl: HTMLButtonElement) {
    if (menuState?.cliente.id === c.id) {
      setMenuState(null);
      return;
    }
    const rect = btnEl.getBoundingClientRect();
    const menuWidth = 212;
    const estHeight = 192;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow < estHeight && rect.top > estHeight
        ? Math.max(8, rect.top - estHeight - 4)
        : Math.min(window.innerHeight - estHeight - 8, rect.bottom + 4);
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
    setMenuState({ cliente: c, top, left });
  }

  async function loadClientes(force = false) {
    if (force) invalidateCache("/api/clientes");
    const key = `/api/clientes?sistema=${sistema.sigla}&situacao=${fSituacao}`;
    const cached = !force ? getCached<{ clientes?: ClienteRow[] }>(key) : null;
    if (cached?.clientes) {
      setClientes(cached.clientes);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const data = await cachedFetch<{ clientes?: ClienteRow[] }>(key, { force });
      if (data?.clientes) setClientes(data.clientes);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClientes(false);
    setPendingChanges({});
    setQuickEdit(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sistema.sigla, fSituacao]);

  const grupos = useMemo(() => {
    const set = new Set<string>();
    for (const m of modulos) {
      if (m.grupo) set.add(m.grupo);
    }
    return Array.from(set);
  }, [modulos]);

  const visibleModulos = useMemo(() => {
    return modulos.filter((m) => {
      if (hiddenCols.includes(m.id)) return false;
      if (grupoFiltro !== "TODOS" && m.grupo !== grupoFiltro) return false;
      return true;
    });
  }, [modulos, hiddenCols, grupoFiltro]);

  const filteredClientes = useMemo(() => {
    const qNorm = normalizeText(busca);
    return clientes.filter((c) => {
      if (qNorm && !c.entidade_nome_normalizado.includes(qNorm)) return false;
      if (fTipo !== "TODOS" && c.tipo_aplicacao !== fTipo) return false;
      if (fHosp !== "TODOS" && c.hospedagem !== fHosp) return false;
      if (fFb !== "TODOS" && c.versao_firebird !== fFb) return false;
      if (fTec !== "TODOS" && String(c.tecnico_responsavel_id || "") !== fTec) return false;
      if (fModuloId !== "TODOS") {
        const st = c.modulos[Number(fModuloId)] || "A_VERIFICAR";
        if (st !== fModuloStatus) return false;
      }
      if (fAcesso === "COM_ACESSO" && c.total_acessos === 0) return false;
      if (fAcesso === "SEM_ACESSO" && c.total_acessos > 0) return false;
      if (fAcesso === "PENDENTE" && c.acessos_pendentes === 0) return false;
      return true;
    });
  }, [clientes, busca, fTipo, fHosp, fFb, fTec, fModuloId, fModuloStatus, fAcesso]);

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (fTipo !== "TODOS") {
      chips.push({
        key: "tipo",
        label: `Tipo: ${TIPO_APLICACAO_LABELS[fTipo] || fTipo}`,
        clear: () => setFTipo("TODOS"),
      });
    }
    if (fHosp !== "TODOS") {
      chips.push({
        key: "hosp",
        label: HOSPEDAGEM_LABELS[fHosp] || fHosp,
        clear: () => setFHosp("TODOS"),
      });
    }
    if (fFb !== "TODOS") {
      chips.push({
        key: "fb",
        label: FIREBIRD_LABELS[fFb] || fFb,
        clear: () => setFFb("TODOS"),
      });
    }
    if (fSituacao !== "ATIVO") {
      chips.push({
        key: "sit",
        label: `Situação: ${fSituacao}`,
        clear: () => setFSituacao("ATIVO"),
      });
    }
    if (fTec !== "TODOS") {
      const tn = tecnicos.find((t) => String(t.id) === fTec)?.nome || "Técnico";
      chips.push({ key: "tec", label: `Técnico: ${tn}`, clear: () => setFTec("TODOS") });
    }
    if (fModuloId !== "TODOS") {
      const mn = modulos.find((m) => String(m.id) === fModuloId)?.nome_curto || "Módulo";
      chips.push({
        key: "mod",
        label: `${mn}: ${STATUS_MODULO_LABELS[fModuloStatus] || fModuloStatus}`,
        clear: () => setFModuloId("TODOS"),
      });
    }
    if (fAcesso !== "TODOS") {
      chips.push({
        key: "acc",
        label:
          fAcesso === "COM_ACESSO"
            ? "Com acessos"
            : fAcesso === "SEM_ACESSO"
              ? "Sem acessos"
              : "Acessos pendentes",
        clear: () => setFAcesso("TODOS"),
      });
    }
    if (grupoFiltro !== "TODOS") {
      chips.push({
        key: "grp",
        label: `Grupo: ${grupoFiltro}`,
        clear: () => setGrupoFiltro("TODOS"),
      });
    }
    return chips;
  }, [fTipo, fHosp, fFb, fSituacao, fTec, fModuloId, fModuloStatus, fAcesso, grupoFiltro, tecnicos, modulos]);

  function clearFilters() {
    setBusca("");
    setFTipo("TODOS");
    setFHosp("TODOS");
    setFFb("TODOS");
    setFTec("TODOS");
    setFSituacao("ATIVO");
    setFModuloId("TODOS");
    setFModuloStatus("UTILIZA");
    setFAcesso("TODOS");
    setGrupoFiltro("TODOS");
  }

  function getCellStatus(cliente: ClienteRow, moduloId: number): string {
    const key = `${cliente.id}:${moduloId}`;
    if (pendingChanges[key]) return pendingChanges[key];
    return cliente.modulos[moduloId] || "A_VERIFICAR";
  }

  function toggleCell(cliente: ClienteRow, moduloId: number) {
    if (!quickEdit || !user.permissoes.editar_clientes) return;
    const current = getCellStatus(cliente, moduloId);
    const next = NEXT_STATUS[current] || "UTILIZA";
    const key = `${cliente.id}:${moduloId}`;
    setPendingChanges((prev) => ({ ...prev, [key]: next }));
  }

  async function saveQuickChanges() {
    const grouped = new Map<number, { modulo_id: number; status: string }[]>();
    for (const [key, status] of Object.entries(pendingChanges)) {
      const [cidStr, midStr] = key.split(":");
      const cid = Number(cidStr);
      const mid = Number(midStr);
      if (!grouped.has(cid)) grouped.set(cid, []);
      grouped.get(cid)!.push({ modulo_id: mid, status });
    }
    setSavingQuick(true);
    try {
      for (const [cid, alteracoes] of grouped.entries()) {
        await fetch(`/api/clientes/${cid}/modulos`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ alteracoes }),
        });
      }
      setPendingChanges({});
      await loadClientes(true);
    } finally {
      setSavingQuick(false);
    }
  }

  async function handleToggleSituacao(c: ClienteRow) {
    const nova = c.situacao === "ATIVO" ? "INATIVO" : "ATIVO";
    const msg =
      nova === "INATIVO"
        ? `Deseja inativar ${c.entidade_nome} no sistema ${sistema.nome}? O histórico será preservado.`
        : `Deseja reativar ${c.entidade_nome} no sistema ${sistema.nome}?`;
    if (!confirm(msg)) return;
    const res = await fetch(`/api/clientes/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ situacao: nova, versao: c.versao }),
    });
    if (res.ok) {
      setMenuState(null);
      await loadClientes(true);
    } else {
      const d = await res.json();
      alert(d.error || "Falha ao alterar situação.");
    }
  }

  async function handleDeleteCliente(c: ClienteRow) {
    if (
      !confirm(
        `ATENÇÃO: Deseja excluir DEFINITIVAMENTE ${c.entidade_nome} (${sistema.sigla})? Os vínculos deste município em outros sistemas NÃO serão afetados.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/clientes/${c.id}`, { method: "DELETE" });
    if (res.ok) {
      setMenuState(null);
      await loadClientes(true);
    } else {
      const d = await res.json();
      alert(d.error || "Sem permissão para excluir.");
    }
  }

  const pendingCount = Object.keys(pendingChanges).length;

  return (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-40 bg-[#F1F5F9] p-3 flex flex-col gap-2.5"
          : "space-y-2.5"
      }
    >
      {/* Barra Superior Única, Moderna e Limpa */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Esquerda: Sistema + Contagem + Busca Instantânea */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="flex items-center gap-2">
            <span
              className="w-2 h-6 rounded-full shrink-0"
              style={{ backgroundColor: sistema.cor }}
            />
            <span className="text-sm font-extrabold text-[#0F294A]">
              {sistema.nome}
            </span>
            <span
              className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
              style={{ backgroundColor: sistema.cor }}
            >
              {filteredClientes.length}/{clientes.length}
            </span>
          </div>

          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar município (sem acento)..."
              className="w-full pl-8 pr-7 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0284C7]"
            />
            {busca && (
              <button
                onClick={() => setBusca("")}
                className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Direita: Controles Compactos */}
        <div className="flex flex-wrap items-center gap-1.5 relative">
          {/* Abrir / Fechar Filtros */}
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border flex items-center gap-1.5 transition-colors ${
              showFilters || activeFilterChips.length > 0
                ? "bg-sky-50 border-sky-300 text-[#0284C7]"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            Filtros
            {activeFilterChips.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#0284C7] text-white text-[10px] font-bold">
                {activeFilterChips.length}
              </span>
            )}
          </button>

          {/* Colunas */}
          <button
            onClick={() => setShowColPicker((v) => !v)}
            title="Escolher colunas visíveis"
            className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border flex items-center gap-1 transition-colors ${
              hiddenCols.length > 0 || showColPicker
                ? "bg-sky-50 border-sky-300 text-[#0284C7]"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Colunas</span>
          </button>

          {/* Densidade */}
          <button
            onClick={() => setCompacto((v) => !v)}
            title="Alternar espaçamento das linhas"
            className="hidden md:flex px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 items-center gap-1"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {compacto ? "Compacto" : "Amplo"}
          </button>

          {/* Ampliar / Tela Cheia */}
          <button
            onClick={() => setFullscreen((v) => !v)}
            title={fullscreen ? "Sair da tela cheia (ESC)" : "Ampliar tabela em tela cheia"}
            className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border flex items-center gap-1 transition-colors ${
              fullscreen
                ? "bg-[#0F294A] border-[#0F294A] text-white"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            {fullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reduzir</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ampliar</span>
              </>
            )}
          </button>

          <div className="h-5 w-px bg-slate-200 hidden sm:block" />

          {user.permissoes.editar_clientes && (
            <button
              onClick={() => {
                if (quickEdit && pendingCount > 0) {
                  if (!confirm("Descartar alterações não salvas?")) return;
                  setPendingChanges({});
                }
                setQuickEdit((v) => !v);
              }}
              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border flex items-center gap-1 transition-colors ${
                quickEdit
                  ? "bg-amber-100 border-amber-400 text-amber-950"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">
                {quickEdit ? "Sair edição" : "Edição rápida"}
              </span>
            </button>
          )}

          {user.permissoes.exportar_relatorios && (
            <>
              <button
                onClick={() =>
                  exportSistemaPDF({
                    sistemaNome: sistema.nome,
                    sistemaSigla: sistema.sigla,
                    usuarioNome: user.nome,
                    filtrosDescricao: `Situação: ${fSituacao}${busca ? ` | Busca: ${busca}` : ""}`,
                    clientes: filteredClientes,
                    modulos: visibleModulos,
                  })
                }
                title="Exportar relatório PDF"
                className="p-1.5 sm:px-2.5 text-[11px] font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg flex items-center gap-1"
              >
                <FileDown className="w-3.5 h-3.5 text-red-600" />
                <span className="hidden xl:inline">PDF</span>
              </button>
              <button
                onClick={() =>
                  exportSistemaExcel({
                    sistemaSigla: sistema.sigla,
                    clientes: filteredClientes,
                    modulos: visibleModulos,
                  })
                }
                title="Exportar planilha Excel"
                className="p-1.5 sm:px-2.5 text-[11px] font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg flex items-center gap-1"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden xl:inline">Excel</span>
              </button>
            </>
          )}

          {user.permissoes.cadastrar_clientes && (
            <button
              onClick={() => {
                setEditingCliente(null);
                setShowFormModal(true);
              }}
              className="px-3 py-1.5 text-[11px] font-bold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg flex items-center gap-1 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Novo município
            </button>
          )}

          {/* Popover de Colunas */}
          {showColPicker && (
            <div className="absolute right-0 top-10 z-50 w-64 bg-white border border-slate-200 rounded-xl shadow-2xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F294A]">Colunas visíveis</span>
                <button
                  onClick={() => setShowColPicker(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-60 overflow-y-auto space-y-1.5">
                {modulos.map((m) => (
                  <label
                    key={m.id}
                    className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={!hiddenCols.includes(m.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setHiddenCols((prev) => prev.filter((id) => id !== m.id));
                        } else {
                          setHiddenCols((prev) => [...prev, m.id]);
                        }
                      }}
                    />
                    <span className="truncate">{m.nome}</span>
                  </label>
                ))}
              </div>
              <button
                onClick={() => {
                  setHiddenCols([]);
                  setGrupoFiltro("TODOS");
                }}
                className="w-full py-1.5 text-xs font-semibold text-[#0284C7] hover:bg-sky-50 rounded-lg"
              >
                Restaurar todas
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Painel de Filtros Recolhível (só ocupa espaço quando aberto!) */}
      {showFilters && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 space-y-2.5 shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-xs">
            <select
              value={fTipo}
              onChange={(e) => setFTipo(e.target.value)}
              className="px-2 py-1.5 border border-slate-200 rounded-lg bg-slate-50/70"
            >
              <option value="TODOS">Tipo: Todos</option>
              <option value="WEB">Web</option>
              <option value="DESKTOP">Desktop</option>
              <option value="HIBRIDO">Híbrido</option>
              <option value="A_VERIFICAR">A verificar</option>
            </select>

            <select
              value={fHosp}
              onChange={(e) => setFHosp(e.target.value)}
              className="px-2 py-1.5 border border-slate-200 rounded-lg bg-slate-50/70"
            >
              <option value="TODOS">Hospedagem: Todas</option>
              <option value="SERVIDOR_PROPRIO">Servidor Próprio</option>
              <option value="DATA_CENTER_FIORILLI">Data Center Fiorilli</option>
              <option value="A_VERIFICAR">A verificar</option>
            </select>

            <select
              value={fFb}
              onChange={(e) => setFFb(e.target.value)}
              className="px-2 py-1.5 border border-slate-200 rounded-lg bg-slate-50/70"
            >
              <option value="TODOS">Firebird: Todos</option>
              <option value="5.0">Firebird 5.0</option>
              <option value="3.0">Firebird 3.0</option>
              <option value="2.5">Firebird 2.5</option>
              <option value="NAO_INFORMADO">Não informado</option>
              <option value="A_VERIFICAR">A verificar</option>
            </select>

            <select
              value={fSituacao}
              onChange={(e) => setFSituacao(e.target.value)}
              className="px-2 py-1.5 border border-slate-200 rounded-lg bg-slate-50/70"
            >
              <option value="ATIVO">Ativos</option>
              <option value="INATIVO">Inativos</option>
              <option value="TODOS">Todos</option>
            </select>

            <select
              value={fTec}
              onChange={(e) => setFTec(e.target.value)}
              className="px-2 py-1.5 border border-slate-200 rounded-lg bg-slate-50/70"
            >
              <option value="TODOS">Técnico: Todos</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>

            <select
              value={fAcesso}
              onChange={(e) => setFAcesso(e.target.value)}
              className="px-2 py-1.5 border border-slate-200 rounded-lg bg-slate-50/70"
            >
              <option value="TODOS">Acessos: Todos</option>
              <option value="COM_ACESSO">Com acessos</option>
              <option value="SEM_ACESSO">Sem acessos</option>
              <option value="PENDENTE">Pendentes rev.</option>
            </select>

            <select
              value={fModuloId}
              onChange={(e) => setFModuloId(e.target.value)}
              className="px-2 py-1.5 border border-slate-200 rounded-lg bg-slate-50/70"
            >
              <option value="TODOS">Módulo: Todos</option>
              {modulos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome_curto || m.nome}
                </option>
              ))}
            </select>

            {fModuloId !== "TODOS" ? (
              <select
                value={fModuloStatus}
                onChange={(e) => setFModuloStatus(e.target.value)}
                className="px-2 py-1.5 border border-sky-300 rounded-lg bg-sky-50 text-sky-900 font-semibold"
              >
                <option value="UTILIZA">Utiliza</option>
                <option value="NAO_UTILIZA">Não utiliza</option>
                <option value="A_VERIFICAR">A verificar</option>
              </select>
            ) : grupos.length > 1 ? (
              <select
                value={grupoFiltro}
                onChange={(e) => setGrupoFiltro(e.target.value)}
                className="px-2 py-1.5 border border-slate-200 rounded-lg bg-slate-50/70"
              >
                <option value="TODOS">Grupo: Todos</option>
                {grupos.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            ) : (
              <button
                onClick={clearFilters}
                className="px-2 py-1.5 text-slate-600 hover:text-[#0284C7] border border-slate-200 rounded-lg flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Limpar
              </button>
            )}
          </div>
        </div>
      )}

      {/* Chips discretos de filtros ativos (quando painel está fechado) */}
      {!showFilters && activeFilterChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1 shrink-0">
          {activeFilterChips.map((ch) => (
            <span
              key={ch.key}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900 text-[11px] font-semibold"
            >
              {ch.label}
              <button onClick={ch.clear} className="hover:text-red-600">
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <button
            onClick={clearFilters}
            className="text-[11px] font-semibold text-slate-500 hover:text-[#0284C7] ml-1"
          >
            Limpar tudo
          </button>
        </div>
      )}

      {/* Barra de alterações pendentes na edição rápida */}
      {quickEdit && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-amber-950 font-medium">
            <strong>Edição rápida:</strong> clique nos ícones dos módulos para alternar o status.
            {pendingCount > 0 && (
              <span className="ml-2 font-bold text-amber-900">
                ({pendingCount} alteração(ões) pendente(s))
              </span>
            )}
          </div>
          {pendingCount > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPendingChanges({})}
                className="px-2.5 py-1 text-xs font-semibold bg-white border border-amber-300 rounded-lg text-amber-900"
              >
                Descartar
              </button>
              <button
                disabled={savingQuick}
                onClick={saveQuickChanges}
                className="px-3 py-1 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1"
              >
                <Save className="w-3.5 h-3.5" />
                {savingQuick ? "Salvando..." : "Salvar alterações"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tabela Comparativa Moderna e Ampla */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden flex-1 flex flex-col min-h-0">
        {loading ? (
          <TableSkeleton rows={10} />
        ) : filteredClientes.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700">
              Nenhum cliente encontrado com os filtros atuais.
            </p>
            {activeFilterChips.length > 0 && (
              <button
                onClick={clearFilters}
                className="px-3 py-1.5 text-xs font-semibold bg-[#0284C7] text-white rounded-lg"
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <div
            onScroll={() => {
              if (menuState) setMenuState(null);
            }}
            className={`overflow-auto flex-1 ${
              fullscreen ? "max-h-[calc(100vh-110px)]" : "max-h-[calc(100vh-175px)]"
            }`}
          >
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 z-20 bg-[#0F294A] text-white">
                <tr>
                  <th className="sticky left-0 z-30 bg-[#0F294A] px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider min-w-[235px] max-w-[260px] border-r border-slate-700/80 shadow-[2px_0_8px_-2px_rgba(0,0,0,0.25)]">
                    Município / Entidade
                  </th>
                  {visibleModulos.map((m) => (
                    <th
                      key={m.id}
                      title={m.nome}
                      className="px-1.5 py-2 text-[10px] font-semibold text-center leading-tight min-w-[66px] max-w-[88px] border-r border-slate-700/50 last:border-r-0"
                    >
                      <div className="line-clamp-3">{m.nome_curto || m.nome}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClientes.map((c) => (
                  <tr
                    key={c.id}
                    className={`even:bg-slate-50/55 odd:bg-white hover:bg-sky-50/60 transition-colors ${
                      c.situacao === "INATIVO" ? "opacity-60" : ""
                    }`}
                  >
                    {/* Primeira coluna fixa com sombra suave */}
                    <td
                      className={`sticky left-0 z-10 bg-inherit px-3 border-r border-slate-200/90 shadow-[2px_0_8px_-3px_rgba(15,23,42,0.08)] ${
                        compacto ? "py-1.5" : "py-2.5"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            onClick={() => onOpenFicha(c.id)}
                            className="text-xs font-bold text-[#0F294A] hover:text-[#0284C7] text-left truncate block max-w-[165px] transition-colors"
                            title={`Abrir ficha completa de ${c.entidade_nome}`}
                          >
                            {c.entidade_nome}
                          </button>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5 text-[9px] font-bold uppercase tracking-tight">
                            <span
                              className={`px-1.5 py-0.2 rounded ${
                                c.tipo_aplicacao === "WEB"
                                  ? "bg-sky-100/90 text-sky-800"
                                  : c.tipo_aplicacao === "DESKTOP"
                                    ? "bg-slate-200/80 text-slate-700"
                                    : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {TIPO_APLICACAO_LABELS[c.tipo_aplicacao] || c.tipo_aplicacao}
                            </span>
                            <span
                              className={`px-1.5 py-0.2 rounded ${
                                c.hospedagem === "DATA_CENTER_FIORILLI"
                                  ? "bg-indigo-100 text-indigo-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {c.hospedagem === "DATA_CENTER_FIORILLI"
                                ? "DC FIORILLI"
                                : c.hospedagem === "SERVIDOR_PROPRIO"
                                  ? "PRÓPRIO"
                                  : "HOSP. ?"}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-teal-50 text-teal-800 border border-teal-200/60">
                              {FIREBIRD_LABELS[c.versao_firebird] || c.versao_firebird}
                            </span>
                          </div>
                        </div>

                        {/* APENAS 2 controles: Botão Acesso (chave) + Menu 3 pontos (...) */}
                        <div className="flex items-center gap-1 shrink-0 relative">
                          {user.permissoes.consultar_credenciais && (
                            <button
                              onClick={() => setAcessoTarget(c)}
                              title={`Acessos de ${c.entidade_nome} (${c.total_acessos} cadastrado(s))`}
                              className={`relative p-1.5 rounded-lg border transition-colors ${
                                c.total_acessos > 0
                                  ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                                  : "bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              }`}
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={(e) => handleOpenRowMenu(c, e.currentTarget)}
                            title="Mais ações"
                            className={`p-1.5 rounded-lg border transition-colors ${
                              menuState?.cliente.id === c.id
                                ? "border-[#0284C7] bg-sky-50 text-[#0284C7]"
                                : "border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                            }`}
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* Status dos Módulos em Pílulas Modernas */}
                    {visibleModulos.map((m) => {
                      const st = getCellStatus(c, m.id);
                      const isDirty = Boolean(pendingChanges[`${c.id}:${m.id}`]);
                      return (
                        <td
                          key={m.id}
                          onClick={() => toggleCell(c, m.id)}
                          title={`${c.entidade_nome} — ${m.nome}: ${STATUS_MODULO_LABELS[st] || st}`}
                          className={`text-center border-r border-slate-100/80 last:border-r-0 ${
                            compacto ? "py-1.5" : "py-2.5"
                          } ${quickEdit ? "cursor-pointer hover:bg-amber-100/70" : ""} ${
                            isDirty ? "bg-amber-100/80 ring-1 ring-inset ring-amber-400" : ""
                          }`}
                        >
                          <div className="flex items-center justify-center">
                            <StatusPill status={st} />
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Rodapé Discreto com Legenda (não rouba espaço do topo!) */}
        <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-4 h-4 rounded bg-emerald-100 text-emerald-700 inline-flex items-center justify-center">
                <Check className="w-3 h-3 stroke-[2.5]" />
              </span>
              Utiliza
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-4 h-4 rounded bg-red-50 text-red-500 inline-flex items-center justify-center">
                <X className="w-3 h-3 stroke-[2.5]" />
              </span>
              Não utiliza
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-4 h-4 rounded bg-amber-100 text-amber-700 inline-flex items-center justify-center">
                <HelpCircle className="w-3 h-3" />
              </span>
              A verificar
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-4 h-4 rounded bg-slate-200 text-slate-500 inline-flex items-center justify-center">
                <Minus className="w-3 h-3" />
              </span>
              N/A
            </span>
          </div>
          <span>
            Exibindo <strong>{filteredClientes.length}</strong> de {clientes.length} •{" "}
            {visibleModulos.length} colunas visíveis
          </span>
        </div>
      </div>

      {/* Menu Flutuante de Ações (Portal em document.body com z-[9999] — sempre acima da tabela e colunas sticky) */}
      {menuState &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[9998]"
              onClick={() => setMenuState(null)}
            />
            <div
              style={{ top: menuState.top, left: menuState.left }}
              className="fixed z-[9999] w-[212px] bg-white border border-slate-200 rounded-xl shadow-2xl py-1.5 text-xs"
            >
              <div className="px-3 py-1.5 border-b border-slate-100 mb-1">
                <p className="text-[11px] font-bold text-[#0F294A] truncate">
                  {menuState.cliente.entidade_nome}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const id = menuState.cliente.id;
                  setMenuState(null);
                  onOpenFicha(id);
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium"
              >
                <Eye className="w-3.5 h-3.5 text-[#0284C7]" /> Consultar ficha completa
              </button>
              {user.permissoes.editar_clientes && (
                <button
                  type="button"
                  onClick={() => {
                    const target = menuState.cliente;
                    setMenuState(null);
                    setEditingCliente(target);
                    setShowFormModal(true);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium"
                >
                  <Edit3 className="w-3.5 h-3.5 text-slate-600" /> Editar município
                </button>
              )}
              {user.permissoes.inativar_clientes && (
                <button
                  type="button"
                  onClick={() => handleToggleSituacao(menuState.cliente)}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-amber-700 font-medium"
                >
                  <Power className="w-3.5 h-3.5" />
                  {menuState.cliente.situacao === "ATIVO"
                    ? "Inativar município"
                    : "Reativar município"}
                </button>
              )}
              {user.permissoes.excluir_clientes && (
                <button
                  type="button"
                  onClick={() => handleDeleteCliente(menuState.cliente)}
                  className="w-full px-3 py-2 text-left hover:bg-red-50 flex items-center gap-2 text-red-600 font-medium border-t border-slate-100 mt-1 pt-2"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Excluir definitivamente
                </button>
              )}
            </div>
          </>,
          document.body
        )}

      {/* Modal Novo / Editar Município */}
      {showFormModal && (
        <ClienteFormModal
          sistemaSigla={sistema.sigla}
          sistemaNome={sistema.nome}
          modulos={modulos}
          tecnicos={tecnicos}
          editingCliente={editingCliente}
          onClose={() => setShowFormModal(false)}
          onSaved={() => {
            setShowFormModal(false);
            loadClientes(true);
          }}
        />
      )}

      {/* Modal de Acessos */}
      {acessoTarget && (
        <AcessosModal
          clienteId={acessoTarget.id}
          clienteNome={acessoTarget.entidade_nome}
          sistemaSigla={sistema.sigla}
          user={user}
          onClose={() => setAcessoTarget(null)}
          onChanged={() => loadClientes(true)}
        />
      )}
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  if (status === "UTILIZA") {
    return (
      <span
        aria-label="Utiliza"
        className="w-5 h-5 rounded-md bg-emerald-100/90 text-emerald-700 inline-flex items-center justify-center"
      >
        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
      </span>
    );
  }
  if (status === "NAO_UTILIZA") {
    return (
      <span
        aria-label="Não utiliza"
        className="w-5 h-5 rounded-md bg-red-50/90 text-red-400 inline-flex items-center justify-center"
      >
        <X className="w-3 h-3 stroke-[2.5]" />
      </span>
    );
  }
  if (status === "NAO_SE_APLICA") {
    return (
      <span
        aria-label="Não se aplica"
        className="w-5 h-5 rounded-md bg-slate-100 text-slate-400 inline-flex items-center justify-center"
      >
        <Minus className="w-3 h-3" />
      </span>
    );
  }
  return (
    <span
      aria-label="A verificar"
      className="w-5 h-5 rounded-md bg-amber-100 text-amber-700 inline-flex items-center justify-center"
    >
      <HelpCircle className="w-3.5 h-3.5" />
    </span>
  );
}

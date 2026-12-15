"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  KeyRound,
  MoreVertical,
  CheckCircle2,
  XCircle,
  HelpCircle,
  MinusCircle,
  FileDown,
  FileSpreadsheet,
  SlidersHorizontal,
  Save,
  RotateCcw,
  Edit3,
  Eye,
  Power,
  Trash2,
  X,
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
  const [clientes, setClientes] = useState<ClienteRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filtros
  const [busca, setBusca] = useState("");
  const [fTipo, setFTipo] = useState("TODOS");
  const [fHosp, setFHosp] = useState("TODOS");
  const [fFb, setFFb] = useState("TODOS");
  const [fTec, setFTec] = useState(initialTecnicoFilter ? String(initialTecnicoFilter) : "TODOS");
  const [fSituacao, setFSituacao] = useState("ATIVO");
  const [fModuloId, setFModuloId] = useState("TODOS");
  const [fModuloStatus, setFModuloStatus] = useState("TODOS");
  const [fAcesso, setFAcesso] = useState("TODOS");

  // Visualização e colunas
  const [compacto, setCompacto] = useState(false);
  const [grupoFiltro, setGrupoFiltro] = useState("TODOS");
  const [hiddenCols, setHiddenCols] = useState<number[]>([]);
  const [showColPicker, setShowColPicker] = useState(false);

  // Modo edição rápida
  const [quickEdit, setQuickEdit] = useState(false);
  const [pendingChanges, setPendingChanges] = useState<Record<string, string>>({});
  const [savingQuick, setSavingQuick] = useState(false);

  // Modais e menu de 3 pontos
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingCliente, setEditingCliente] = useState<ClienteRow | null>(null);
  const [acessoTarget, setAcessoTarget] = useState<ClienteRow | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);

  useEffect(() => {
    if (initialTecnicoFilter) {
      setFTec(String(initialTecnicoFilter));
      onClearInitialTecnico?.();
    }
  }, [initialTecnicoFilter, onClearInitialTecnico]);

  async function loadClientes() {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/clientes?sistema=${sistema.sigla}&situacao=${fSituacao}`
      );
      const data = await res.json();
      setClientes(data.clientes || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClientes();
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
        if (fModuloStatus !== "TODOS" && st !== fModuloStatus) return false;
        if (fModuloStatus === "TODOS" && st !== "UTILIZA") return false;
      }
      if (fAcesso === "COM_ACESSO" && c.total_acessos === 0) return false;
      if (fAcesso === "SEM_ACESSO" && c.total_acessos > 0) return false;
      if (fAcesso === "PENDENTE" && c.acessos_pendentes === 0) return false;
      return true;
    });
  }, [clientes, busca, fTipo, fHosp, fFb, fTec, fModuloId, fModuloStatus, fAcesso]);

  function clearFilters() {
    setBusca("");
    setFTipo("TODOS");
    setFHosp("TODOS");
    setFFb("TODOS");
    setFTec("TODOS");
    setFSituacao("ATIVO");
    setFModuloId("TODOS");
    setFModuloStatus("TODOS");
    setFAcesso("TODOS");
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
      await loadClientes();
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
      setOpenMenuId(null);
      await loadClientes();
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
      setOpenMenuId(null);
      await loadClientes();
    } else {
      const d = await res.json();
      alert(d.error || "Sem permissão para excluir.");
    }
  }

  const pendingCount = Object.keys(pendingChanges).length;

  return (
    <div className="space-y-4">
      {/* Cabeçalho do Sistema */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="w-2.5 h-10 rounded-full shrink-0"
            style={{ backgroundColor: sistema.cor }}
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-[#0F294A]">
                {sistema.nome} — {sistema.sigla}
              </h2>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                {filteredClientes.length} registro(s)
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {sistema.descricao} • Clique no nome do município para abrir a ficha completa
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user.permissoes.cadastrar_clientes && (
            <button
              onClick={() => {
                setEditingCliente(null);
                setShowFormModal(true);
              }}
              className="px-3.5 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Novo município
            </button>
          )}

          {user.permissoes.editar_clientes && (
            <button
              onClick={() => {
                if (quickEdit && pendingCount > 0) {
                  if (!confirm("Descartar alterações não salvas?")) return;
                  setPendingChanges({});
                }
                setQuickEdit((v) => !v);
              }}
              className={`px-3 py-2 text-xs font-semibold rounded-lg border flex items-center gap-1.5 ${
                quickEdit
                  ? "bg-amber-100 border-amber-400 text-amber-900"
                  : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              {quickEdit ? "Sair da edição rápida" : "Edição rápida"}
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
                className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg flex items-center gap-1.5"
              >
                <FileDown className="w-3.5 h-3.5 text-red-600" /> PDF
              </button>
              <button
                onClick={() =>
                  exportSistemaExcel({
                    sistemaSigla: sistema.sigla,
                    clientes: filteredClientes,
                    modulos: visibleModulos,
                  })
                }
                className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Excel
              </button>
            </>
          )}
        </div>
      </div>

      {/* Barra de alterações pendentes na edição rápida */}
      {quickEdit && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-amber-950 font-medium">
            Modo de edição rápida ativo: clique diretamente nos ícones dos módulos para alternar (Utiliza → Não utiliza → A verificar → N/A).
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
                className="px-3 py-1 text-xs font-semibold bg-white border border-amber-300 rounded-lg text-amber-900"
              >
                Descartar
              </button>
              <button
                disabled={savingQuick}
                onClick={saveQuickChanges}
                className="px-3.5 py-1 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1"
              >
                <Save className="w-3.5 h-3.5" />
                {savingQuick ? "Salvando..." : "Salvar alterações"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Filtros combinados */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Pesquisar município (ignora acentos)..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            />
          </div>

          <select
            value={fTipo}
            onChange={(e) => setFTipo(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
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
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="TODOS">Hospedagem: Todas</option>
            <option value="SERVIDOR_PROPRIO">Servidor Próprio</option>
            <option value="DATA_CENTER_FIORILLI">Data Center Fiorilli</option>
            <option value="A_VERIFICAR">A verificar</option>
          </select>

          <select
            value={fFb}
            onChange={(e) => setFFb(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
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
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="ATIVO">Ativos</option>
            <option value="INATIVO">Inativos</option>
            <option value="TODOS">Todos</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={fTec}
              onChange={(e) => setFTec(e.target.value)}
              className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="TODOS">Técnico: Todos</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>

            <select
              value={fModuloId}
              onChange={(e) => setFModuloId(e.target.value)}
              className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white max-w-[200px]"
            >
              <option value="TODOS">Filtrar por módulo...</option>
              {modulos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>

            {fModuloId !== "TODOS" && (
              <select
                value={fModuloStatus}
                onChange={(e) => setFModuloStatus(e.target.value)}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="UTILIZA">Utiliza</option>
                <option value="NAO_UTILIZA">Não utiliza</option>
                <option value="A_VERIFICAR">A verificar</option>
              </select>
            )}

            <select
              value={fAcesso}
              onChange={(e) => setFAcesso(e.target.value)}
              className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="TODOS">Acessos: Todos</option>
              <option value="COM_ACESSO">Com acessos cadastrados</option>
              <option value="SEM_ACESSO">Sem acessos</option>
              <option value="PENDENTE">Acessos pendentes de revisão</option>
            </select>

            {grupos.length > 1 && (
              <select
                value={grupoFiltro}
                onChange={(e) => setGrupoFiltro(e.target.value)}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="TODOS">Grupo de colunas: Todos</option>
                {grupos.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 relative">
            <button
              onClick={() => setCompacto((v) => !v)}
              className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-700"
            >
              {compacto ? "Visão detalhada" : "Visão compacta"}
            </button>
            <button
              onClick={() => setShowColPicker((v) => !v)}
              className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Colunas
            </button>
            <button
              onClick={clearFilters}
              className="px-2.5 py-1 text-xs text-slate-600 hover:text-[#0284C7] flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Limpar
            </button>

            {showColPicker && (
              <div className="absolute right-0 top-8 z-30 w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Colunas visíveis</span>
                  <button
                    onClick={() => setShowColPicker(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1">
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
                  className="w-full py-1 text-xs font-semibold text-[#0284C7] hover:bg-sky-50 rounded"
                >
                  Restaurar padrão
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Legenda compacta e objetiva */}
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 pt-1">
          <span className="flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Utiliza
          </span>
          <span className="flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5 text-red-500" /> Não utiliza
          </span>
          <span className="flex items-center gap-1">
            <HelpCircle className="w-3.5 h-3.5 text-amber-500" /> A verificar
          </span>
          <span className="flex items-center gap-1">
            <MinusCircle className="w-3.5 h-3.5 text-slate-400" /> Não se aplica
          </span>
        </div>
      </div>

      {/* Tabela Comparativa */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Carregando clientes de {sistema.nome}...
          </div>
        ) : filteredClientes.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700">
              Nenhum cliente encontrado com os filtros atuais.
            </p>
            <p className="text-xs text-slate-500">
              Utilize o botão &ldquo;+ Novo município&rdquo; acima ou importe dados existentes no menu Importação.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[68vh]">
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 z-20 bg-[#0F294A] text-white">
                <tr>
                  <th className="sticky left-0 z-30 bg-[#0F294A] px-3 py-2.5 text-xs font-bold min-w-[230px] max-w-[260px] border-r border-slate-700">
                    Município / Entidade
                  </th>
                  {visibleModulos.map((m) => (
                    <th
                      key={m.id}
                      title={m.nome}
                      className="px-1.5 py-2 text-[10px] font-semibold text-center leading-tight min-w-[68px] max-w-[92px] border-r border-slate-700/60"
                    >
                      <div className="line-clamp-3">{m.nome_curto || m.nome}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredClientes.map((c) => (
                  <tr
                    key={c.id}
                    className={`hover:bg-sky-50/50 transition-colors ${
                      c.situacao === "INATIVO" ? "opacity-65 bg-slate-50" : "bg-white"
                    }`}
                  >
                    {/* Primeira coluna fixa: Nome + Etiquetas discretas + Botão Acesso + Menu (...) */}
                    <td
                      className={`sticky left-0 z-10 bg-inherit px-3 border-r border-slate-200 ${
                        compacto ? "py-1.5" : "py-2.5"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            onClick={() => onOpenFicha(c.id)}
                            className="text-xs font-bold text-[#0F294A] hover:text-[#0284C7] text-left truncate block max-w-[165px]"
                            title={`Abrir ficha completa de ${c.entidade_nome}`}
                          >
                            {c.entidade_nome}
                          </button>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5 text-[9.5px] font-semibold uppercase tracking-tight">
                            <span
                              className={`px-1 py-0.2 rounded ${
                                c.tipo_aplicacao === "WEB"
                                  ? "bg-sky-100 text-sky-800"
                                  : c.tipo_aplicacao === "DESKTOP"
                                    ? "bg-slate-200 text-slate-700"
                                    : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {TIPO_APLICACAO_LABELS[c.tipo_aplicacao] || c.tipo_aplicacao}
                            </span>
                            <span
                              className={`px-1 py-0.2 rounded ${
                                c.hospedagem === "DATA_CENTER_FIORILLI"
                                  ? "bg-indigo-100 text-indigo-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {c.hospedagem === "DATA_CENTER_FIORILLI"
                                ? "DC FIORILLI"
                                : c.hospedagem === "SERVIDOR_PROPRIO"
                                  ? "SRV PRÓPRIO"
                                  : "HOSP. ?"}
                            </span>
                            <span className="px-1 py-0.2 rounded bg-teal-50 text-teal-800">
                              {FIREBIRD_LABELS[c.versao_firebird] || c.versao_firebird}
                            </span>
                          </div>
                        </div>

                        {/* APENAS 2 controles: Botão Acesso (chave) + Menu de 3 pontos (...) */}
                        <div className="flex items-center gap-1 shrink-0 relative">
                          {user.permissoes.consultar_credenciais && (
                            <button
                              onClick={() => setAcessoTarget(c)}
                              title={`Acessos de ${c.entidade_nome} (${c.total_acessos} cadastrado(s))`}
                              className={`relative p-1.5 rounded-lg border transition-colors ${
                                c.total_acessos > 0
                                  ? "bg-sky-50 border-sky-200 text-[#0284C7] hover:bg-sky-100"
                                  : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                              }`}
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              {c.total_acessos > 0 && (
                                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500" />
                              )}
                            </button>
                          )}

                          <button
                            onClick={() =>
                              setOpenMenuId(openMenuId === c.id ? null : c.id)
                            }
                            title="Mais ações"
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>

                          {openMenuId === c.id && (
                            <div className="absolute right-0 top-8 z-40 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-1 text-xs">
                              <button
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onOpenFicha(c.id);
                                }}
                                className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#0284C7]" /> Consultar ficha completa
                              </button>
                              {user.permissoes.editar_clientes && (
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setEditingCliente(c);
                                    setShowFormModal(true);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-slate-600" /> Editar município
                                </button>
                              )}
                              {user.permissoes.inativar_clientes && (
                                <button
                                  onClick={() => handleToggleSituacao(c)}
                                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-amber-700"
                                >
                                  <Power className="w-3.5 h-3.5" />
                                  {c.situacao === "ATIVO"
                                    ? "Inativar município"
                                    : "Reativar município"}
                                </button>
                              )}
                              {user.permissoes.excluir_clientes && (
                                <button
                                  onClick={() => handleDeleteCliente(c)}
                                  className="w-full px-3 py-2 text-left hover:bg-red-50 flex items-center gap-2 text-red-600 border-t border-slate-100"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Excluir definitivamente
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Status dos Módulos */}
                    {visibleModulos.map((m) => {
                      const st = getCellStatus(c, m.id);
                      const isDirty = Boolean(pendingChanges[`${c.id}:${m.id}`]);
                      return (
                        <td
                          key={m.id}
                          onClick={() => toggleCell(c, m.id)}
                          title={`${c.entidade_nome} — ${m.nome}: ${STATUS_MODULO_LABELS[st] || st}`}
                          className={`text-center border-r border-slate-100 ${
                            compacto ? "py-1.5" : "py-2.5"
                          } ${quickEdit ? "cursor-pointer hover:bg-amber-100/60" : ""} ${
                            isDirty ? "bg-amber-100/80 ring-1 ring-inset ring-amber-400" : ""
                          }`}
                        >
                          <div className="flex items-center justify-center">
                            <StatusIcon status={st} />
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
      </div>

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
            loadClientes();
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
          onChanged={loadClientes}
        />
      )}
    </div>
  );
}

function StatusIcon({ status }: { status: string }) {
  if (status === "UTILIZA") {
    return (
      <CheckCircle2
        aria-label="Utiliza"
        className="w-4 h-4 text-emerald-600"
      />
    );
  }
  if (status === "NAO_UTILIZA") {
    return (
      <XCircle
        aria-label="Não utiliza"
        className="w-4 h-4 text-red-500/85"
      />
    );
  }
  if (status === "NAO_SE_APLICA") {
    return (
      <MinusCircle
        aria-label="Não se aplica"
        className="w-4 h-4 text-slate-400"
      />
    );
  }
  return (
    <HelpCircle
      aria-label="A verificar"
      className="w-4 h-4 text-amber-500"
    />
  );
}


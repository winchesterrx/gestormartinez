"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  KeyRound,
  Search,
  ExternalLink,
  ShieldAlert,
  Plus,
  X,
  ChevronDown,
  ChevronRight,
  Building2,
} from "lucide-react";
import type { AcessoItem, ClienteRow, UserSession } from "@/types";
import { normalizeText, TIPO_ACESSO_LABELS } from "@/lib/utils";
import { AcessosModal, ValidationBadge } from "./AcessosModal";

const SYS_BADGE_COLOR: Record<string, string> = {
  SIS: "bg-teal-100 text-teal-800 border-teal-200",
  SIE: "bg-blue-100 text-blue-800 border-blue-200",
  SAS: "bg-amber-100 text-amber-800 border-amber-200",
  SBB: "bg-purple-100 text-purple-800 border-purple-200",
};

interface GroupedMunicipio {
  entidadeId: number;
  nome: string;
  uf: string;
  sistemas: {
    clienteId: number;
    sigla: string;
    nome: string;
    acessos: AcessoItem[];
  }[];
  totalAcessos: number;
  totalPendentes: number;
}

export function AcessosCentralView({ user }: { user: UserSession }) {
  const [acessos, setAcessos] = useState<AcessoItem[]>([]);
  const [clientes, setClientes] = useState<ClienteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [fSistema, setFSistema] = useState("TODOS");
  const [fStatus, setFStatus] = useState("TODOS");
  const [expandedEntIds, setExpandedEntIds] = useState<number[]>([]);

  const [selected, setSelected] = useState<{
    clienteId: number;
    clienteNome: string;
    sistemaSigla: string;
  } | null>(null);

  // Seletor de Município Único → Sistema para cadastrar novo acesso
  const [showPicker, setShowPicker] = useState(false);
  const [pickerBusca, setPickerBusca] = useState("");
  const [pickerEntId, setPickerEntId] = useState<number | null>(null);
  const [pickerClienteId, setPickerClienteId] = useState("");

  async function load() {
    setLoading(true);
    try {
      const [aRes, cRes] = await Promise.all([
        fetch("/api/acessos"),
        fetch("/api/clientes?situacao=ATIVO"),
      ]);
      if (aRes.ok) {
        const d = await aRes.json();
        setAcessos(d.acessos || []);
      }
      if (cRes.ok) {
        const cd = await cRes.json();
        setClientes(cd.clientes || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // Agrupa TODOS os acessos e sistemas por MUNICÍPIO ÚNICO (nunca duplica nem triplica!)
  const groupedMunicipios = useMemo<GroupedMunicipio[]>(() => {
    const map = new Map<number, GroupedMunicipio>();

    for (const c of clientes) {
      if (fSistema !== "TODOS" && c.sistema_sigla !== fSistema) continue;
      if (!map.has(c.entidade_id)) {
        map.set(c.entidade_id, {
          entidadeId: c.entidade_id,
          nome: c.entidade_nome,
          uf: c.uf,
          sistemas: [],
          totalAcessos: 0,
          totalPendentes: 0,
        });
      }
      const grp = map.get(c.entidade_id)!;
      if (!grp.sistemas.some((s) => s.clienteId === c.id)) {
        grp.sistemas.push({
          clienteId: c.id,
          sigla: c.sistema_sigla,
          nome: c.sistema_nome,
          acessos: [],
        });
      }
    }

    for (const a of acessos) {
      if (fSistema !== "TODOS" && a.sistema_sigla !== fSistema) continue;
      if (fStatus !== "TODOS" && a.status_validacao !== fStatus) continue;
      const entId = a.entidade_id;
      if (!entId || !map.has(entId)) continue;
      const grp = map.get(entId)!;
      const sysEntry = grp.sistemas.find((s) => s.clienteId === a.cliente_id);
      if (sysEntry) {
        sysEntry.acessos.push(a);
        grp.totalAcessos++;
        if (a.status_validacao === "A_VERIFICAR" || a.status_validacao === "DESATUALIZADO") {
          grp.totalPendentes++;
        }
      }
    }

    const q = normalizeText(busca);
    return Array.from(map.values())
      .filter((g) => {
        if (fStatus !== "TODOS" && g.totalAcessos === 0) return false;
        if (!q) return true;
        if (normalizeText(`${g.nome} ${g.uf}`).includes(q)) return true;
        return g.sistemas.some((s) =>
          s.acessos.some((a) =>
            normalizeText(
              `${a.descricao} ${a.id_remoto || ""} ${a.ip_externo || ""} ${a.url || ""}`
            ).includes(q)
          )
        );
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [clientes, acessos, busca, fSistema, fStatus]);

  // Municípios únicos para o seletor de "+ Novo Acesso"
  const uniqueEntitiesForPicker = useMemo(() => {
    const map = new Map<number, { entId: number; nome: string; uf: string; vinculos: ClienteRow[] }>();
    for (const c of clientes) {
      if (!map.has(c.entidade_id)) {
        map.set(c.entidade_id, {
          entId: c.entidade_id,
          nome: c.entidade_nome,
          uf: c.uf,
          vinculos: [],
        });
      }
      map.get(c.entidade_id)!.vinculos.push(c);
    }
    const q = normalizeText(pickerBusca);
    return Array.from(map.values())
      .filter((e) => !q || normalizeText(`${e.nome} ${e.uf}`).includes(q))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [clientes, pickerBusca]);

  const selectedPickerEntity = uniqueEntitiesForPicker.find(
    (e) => e.entId === pickerEntId
  );

  function toggleExpand(entId: number) {
    setExpandedEntIds((prev) =>
      prev.includes(entId) ? prev.filter((id) => id !== entId) : [...prev, entId]
    );
  }

  function openSelectedClientAccess() {
    const cli = clientes.find((c) => String(c.id) === pickerClienteId);
    if (!cli) return;
    setShowPicker(false);
    setSelected({
      clienteId: cli.id,
      clienteNome: cli.entidade_nome,
      sistemaSigla: cli.sistema_sigla,
    });
  }

  if (!user.permissoes.consultar_credenciais) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600 flex flex-col items-center gap-2">
        <ShieldAlert className="w-8 h-8 text-amber-500" />
        Você não possui permissão para consultar acessos cadastrados.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Barra Superior Compacta */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0284C7]" />
            <span className="text-sm font-extrabold text-[#0F294A]">
              Central de Acessos por Município
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
              {groupedMunicipios.length} municípios únicos
            </span>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar município, AnyDesk, IP ou link..."
              className="w-full pl-8 pr-3 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0284C7]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={fSistema}
            onChange={(e) => setFSistema(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="TODOS">Setor: Todos</option>
            <option value="SIS">Saúde (SIS)</option>
            <option value="SIE">Ensino (SIE)</option>
            <option value="SAS">Social (SAS)</option>
            <option value="SBB">Biblioteca (SBB)</option>
          </select>

          <select
            value={fStatus}
            onChange={(e) => setFStatus(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="TODOS">Validação: Todas</option>
            <option value="VALIDADO">Validado</option>
            <option value="A_VERIFICAR">A verificar</option>
            <option value="DESATUALIZADO">Desatualizado</option>
            <option value="INDISPONIVEL">Indisponível</option>
          </select>

          {user.permissoes.alterar_credenciais && (
            <button
              onClick={() => {
                setPickerBusca("");
                const first = uniqueEntitiesForPicker[0];
                setPickerEntId(first ? first.entId : null);
                setPickerClienteId(first?.vinculos[0] ? String(first.vinculos[0].id) : "");
                setShowPicker(true);
              }}
              className="px-3 py-1.5 text-xs font-bold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg flex items-center gap-1 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Novo Acesso
            </button>
          )}
        </div>
      </div>

      {/* Lista Agrupada por Município Único (zero duplicação!) */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Carregando acessos...
        </div>
      ) : groupedMunicipios.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          Nenhum município encontrado com os filtros atuais.
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm divide-y divide-slate-100 overflow-hidden">
          {groupedMunicipios.map((g) => {
            const expanded = expandedEntIds.includes(g.entidadeId);
            return (
              <div key={g.entidadeId}>
                {/* Linha Única do Município */}
                <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/80 transition-colors">
                  <button
                    onClick={() => toggleExpand(g.entidadeId)}
                    className="flex items-center gap-2.5 text-left min-w-[200px] flex-1"
                  >
                    {expanded ? (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <Building2 className="w-4 h-4 text-[#0F294A] shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-[#0F294A]">
                        {g.nome}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1">({g.uf})</span>
                    </div>
                    <span className="text-[11px] text-slate-500 ml-1">
                      • {g.totalAcessos} acesso(s)
                    </span>
                  </button>

                  {/* Botões diretos por Setor dentro daquele Município único */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {g.sistemas.map((s) => (
                      <button
                        key={s.clienteId}
                        onClick={() =>
                          setSelected({
                            clienteId: s.clienteId,
                            clienteNome: g.nome,
                            sistemaSigla: s.sigla,
                          })
                        }
                        title={`Abrir acessos de ${s.nome} (${s.sigla}) de ${g.nome}`}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 hover:brightness-95 transition-all ${
                          SYS_BADGE_COLOR[s.sigla] || "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        <KeyRound className="w-3 h-3" />
                        {s.sigla}
                        <span className="opacity-75 font-semibold">({s.acessos.length})</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Detalhe expandido com TODOS os acessos daquele município separados por setor */}
                {expanded && (
                  <div className="bg-slate-50/70 px-6 py-3 border-t border-slate-100 space-y-2.5">
                    {g.sistemas.map((s) => (
                      <div
                        key={s.clienteId}
                        className="bg-white rounded-xl border border-slate-200/80 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                              SYS_BADGE_COLOR[s.sigla] || "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {s.nome.toUpperCase()} — {s.sigla}
                          </span>
                          <button
                            onClick={() =>
                              setSelected({
                                clienteId: s.clienteId,
                                clienteNome: g.nome,
                                sistemaSigla: s.sigla,
                              })
                            }
                            className="text-[11px] font-semibold text-[#0284C7] hover:underline"
                          >
                            Abrir painel / Revelar senhas →
                          </button>
                        </div>

                        {s.acessos.length === 0 ? (
                          <p className="text-[11px] text-slate-400">
                            Nenhum acesso cadastrado neste setor ainda.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                            {s.acessos.map((a) => (
                              <div
                                key={a.id}
                                className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px] space-y-1"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-bold text-slate-800 truncate">
                                    {a.descricao}
                                  </span>
                                  <ValidationBadge status={a.status_validacao} />
                                </div>
                                <div className="text-slate-500 font-mono text-[10.5px]">
                                  <span>{TIPO_ACESSO_LABELS[a.tipo] || a.tipo}</span>
                                  {a.id_remoto && <div>ID: {a.id_remoto}</div>}
                                  {a.ip_externo && (
                                    <div>
                                      IP: {a.ip_externo}
                                      {a.porta ? `:${a.porta}` : ""}
                                    </div>
                                  )}
                                  {a.url && (
                                    <a
                                      href={a.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[#0284C7] hover:underline inline-flex items-center gap-1"
                                    >
                                      Abrir link <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Selecionar Município Único + Setor para Novo Acesso */}
      {showPicker && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F294A]">
                Novo Acesso — Escolher Município e Setor
              </h3>
              <button
                onClick={() => setShowPicker(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={pickerBusca}
              onChange={(e) => setPickerBusca(e.target.value)}
              placeholder="Buscar município..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  1. Município ({uniqueEntitiesForPicker.length} únicos)
                </label>
                <select
                  value={pickerEntId ?? ""}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setPickerEntId(id);
                    const ent = uniqueEntitiesForPicker.find((x) => x.entId === id);
                    setPickerClienteId(ent?.vinculos[0] ? String(ent.vinculos[0].id) : "");
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                >
                  {uniqueEntitiesForPicker.map((ent) => (
                    <option key={ent.entId} value={ent.entId}>
                      {ent.nome} ({ent.uf})
                    </option>
                  ))}
                </select>
              </div>

              {selectedPickerEntity && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    2. Setor / Sistema de {selectedPickerEntity.nome}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {selectedPickerEntity.vinculos.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setPickerClienteId(String(v.id))}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                          pickerClienteId === String(v.id)
                            ? "bg-[#0F294A] text-white border-[#0F294A]"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:border-[#0284C7]"
                        }`}
                      >
                        {v.sistema_nome} ({v.sistema_sigla})
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowPicker(false)}
                className="px-3.5 py-1.5 text-xs bg-slate-100 rounded-xl font-semibold"
              >
                Cancelar
              </button>
              <button
                disabled={!pickerClienteId}
                onClick={openSelectedClientAccess}
                className="px-4 py-1.5 text-xs font-bold bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white rounded-xl"
              >
                Continuar para Cadastro do Acesso
              </button>
            </div>
          </div>
        </div>
      )}

      {selected && (
        <AcessosModal
          clienteId={selected.clienteId}
          clienteNome={selected.clienteNome}
          sistemaSigla={selected.sistemaSigla}
          user={user}
          onClose={() => setSelected(null)}
          onChanged={load}
        />
      )}
    </div>
  );
}

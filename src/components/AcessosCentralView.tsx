"use client";

import React, { useEffect, useMemo, useState } from "react";
import { KeyRound, Search, ExternalLink, ShieldAlert, Plus, X } from "lucide-react";
import type { AcessoItem, ClienteRow, UserSession } from "@/types";
import { normalizeText, TIPO_ACESSO_LABELS } from "@/lib/utils";
import { AcessosModal, ValidationBadge } from "./AcessosModal";

export function AcessosCentralView({ user }: { user: UserSession }) {
  const [acessos, setAcessos] = useState<AcessoItem[]>([]);
  const [clientes, setClientes] = useState<ClienteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [fSistema, setFSistema] = useState("TODOS");
  const [fStatus, setFStatus] = useState("TODOS");

  const [selected, setSelected] = useState<{
    clienteId: number;
    clienteNome: string;
    sistemaSigla: string;
  } | null>(null);

  // Seletor de cliente para cadastrar novo acesso vinculado
  const [showPicker, setShowPicker] = useState(false);
  const [pickerBusca, setPickerBusca] = useState("");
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

  const filtered = useMemo(() => {
    const q = normalizeText(busca);
    return acessos.filter((a) => {
      if (fSistema !== "TODOS" && a.sistema_sigla !== fSistema) return false;
      if (fStatus !== "TODOS" && a.status_validacao !== fStatus) return false;
      if (q) {
        const hay = normalizeText(
          `${a.cliente_nome || ""} ${a.descricao} ${a.id_remoto || ""} ${a.ip_externo || ""} ${a.url || ""}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [acessos, busca, fSistema, fStatus]);

  const pickerClientes = useMemo(() => {
    const q = normalizeText(pickerBusca);
    if (!q) return clientes;
    return clientes.filter((c) =>
      normalizeText(`${c.entidade_nome} ${c.sistema_sigla} ${c.sistema_nome}`).includes(q)
    );
  }, [clientes, pickerBusca]);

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
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#0284C7]" /> Central de Acessos
          </h2>
          <p className="text-xs text-slate-500">
            Todos os acessos são vinculados diretamente a um cliente cadastrado. Credenciais criptografadas com AES-256-GCM.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
            {filtered.length} registro(s)
          </span>
          {user.permissoes.alterar_credenciais && (
            <button
              onClick={() => {
                setPickerBusca("");
                setPickerClienteId(clientes[0] ? String(clientes[0].id) : "");
                setShowPicker(true);
              }}
              className="px-3.5 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Novo Acesso (vincular cliente)
            </button>
          )}
        </div>
      </div>

      {/* Modal rápido para escolher o Cliente já cadastrado ao criar Novo Acesso */}
      {showPicker && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F294A]">
                Selecionar Cliente para Novo Acesso
              </h3>
              <button
                onClick={() => setShowPicker(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Escolha o município/cliente já cadastrado ao qual este novo acesso (AnyDesk, RDP, Servidor ou Link) ficará vinculado:
            </p>
            {clientes.length === 0 ? (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Nenhum cliente ativo cadastrado ainda. Cadastre primeiro um município em Saúde, Ensino, Social ou Biblioteca.
              </div>
            ) : (
              <>
                <input
                  type="text"
                  value={pickerBusca}
                  onChange={(e) => setPickerBusca(e.target.value)}
                  placeholder="Filtrar cliente..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <select
                  value={pickerClienteId}
                  onChange={(e) => setPickerClienteId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {pickerClientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.entidade_nome} ({c.uf}) — {c.sistema_nome} ({c.sistema_sigla})
                    </option>
                  ))}
                </select>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setShowPicker(false)}
                    className="px-3 py-1.5 text-xs bg-slate-100 rounded-lg"
                  >
                    Cancelar
                  </button>
                  <button
                    disabled={!pickerClienteId}
                    onClick={openSelectedClientAccess}
                    className="px-4 py-1.5 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white rounded-lg"
                  >
                    Continuar para Cadastro do Acesso
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar município, descrição, ID remoto, IP ou URL..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={fSistema}
          onChange={(e) => setFSistema(e.target.value)}
          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="TODOS">Todos os sistemas</option>
          <option value="SIS">Saúde (SIS)</option>
          <option value="SIE">Ensino (SIE)</option>
          <option value="SAS">Social (SAS)</option>
          <option value="SBB">Biblioteca (SBB)</option>
        </select>
        <select
          value={fStatus}
          onChange={(e) => setFStatus(e.target.value)}
          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="TODOS">Validação: Todas</option>
          <option value="VALIDADO">Validado</option>
          <option value="A_VERIFICAR">A verificar</option>
          <option value="DESATUALIZADO">Desatualizado</option>
          <option value="INDISPONIVEL">Indisponível</option>
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Carregando...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Nenhum acesso encontrado. Clique em &ldquo;+ Novo Acesso (vincular cliente)&rdquo; para cadastrar.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-2.5">Município</th>
                <th className="px-3 py-2.5">Sistema</th>
                <th className="px-3 py-2.5">Tipo / Descrição</th>
                <th className="px-3 py-2.5">Endereço / ID / Link</th>
                <th className="px-3 py-2.5">Validação</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-bold text-[#0F294A]">{a.cliente_nome}</td>
                  <td className="px-3 py-2.5">
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[10px]">
                      {a.sistema_sigla}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-slate-800">{a.descricao}</div>
                    <div className="text-[11px] text-slate-500">
                      {TIPO_ACESSO_LABELS[a.tipo] || a.tipo}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700">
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
                  </td>
                  <td className="px-3 py-2.5">
                    <ValidationBadge status={a.status_validacao} />
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      onClick={() =>
                        setSelected({
                          clienteId: a.cliente_id,
                          clienteNome: a.cliente_nome || "",
                          sistemaSigla: a.sistema_sigla || "",
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#0F294A] hover:bg-[#163A66] text-white font-semibold"
                    >
                      Abrir painel
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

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

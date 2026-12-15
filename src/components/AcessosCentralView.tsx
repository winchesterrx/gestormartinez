"use client";

import React, { useEffect, useMemo, useState } from "react";
import { KeyRound, Search, ExternalLink, ShieldAlert } from "lucide-react";
import type { AcessoItem, UserSession } from "@/types";
import { normalizeText, TIPO_ACESSO_LABELS } from "@/lib/utils";
import { AcessosModal, ValidationBadge } from "./AcessosModal";

export function AcessosCentralView({ user }: { user: UserSession }) {
  const [acessos, setAcessos] = useState<AcessoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [fSistema, setFSistema] = useState("TODOS");
  const [fStatus, setFStatus] = useState("TODOS");
  const [selected, setSelected] = useState<{
    clienteId: number;
    clienteNome: string;
    sistemaSigla: string;
  } | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/acessos");
      if (res.ok) {
        const d = await res.json();
        setAcessos(d.acessos || []);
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
            Consulta consolidada de servidores, AnyDesks, RDPs e links. Credenciais só são reveladas sob demanda com auditoria.
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
          {filtered.length} registro(s)
        </span>
      </div>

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
            Nenhum acesso encontrado.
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


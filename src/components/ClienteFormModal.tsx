"use client";

import React, { useEffect, useState } from "react";
import { X, AlertCircle } from "lucide-react";
import type { ClienteRow, ModuloItem, TecnicoItem } from "@/types";

interface Props {
  sistemaSigla: "SIS" | "SIE" | "SAS" | "SBB";
  sistemaNome: string;
  modulos: ModuloItem[];
  tecnicos: TecnicoItem[];
  editingCliente?: ClienteRow | null;
  onClose: () => void;
  onSaved: () => void;
}

interface EntidadeOption {
  id: number;
  nome: string;
  uf: string;
  sistemas_vinculados: string | null;
}

export function ClienteFormModal({
  sistemaSigla,
  sistemaNome,
  modulos,
  tecnicos,
  editingCliente,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(editingCliente);
  const [modoEntidade, setModoEntidade] = useState<"nova" | "existente">("nova");
  const [entidades, setEntidades] = useState<EntidadeOption[]>([]);
  const [entidadeId, setEntidadeId] = useState<string>("");
  const [nome, setNome] = useState(editingCliente?.entidade_nome || "");
  const [uf, setUf] = useState(editingCliente?.uf || "SP");
  const [tipoEntidade, setTipoEntidade] = useState(editingCliente?.tipo_entidade || "PREFEITURA");
  const [tipoAplicacao, setTipoAplicacao] = useState(editingCliente?.tipo_aplicacao || "WEB");
  const [hospedagem, setHospedagem] = useState(editingCliente?.hospedagem || "SERVIDOR_PROPRIO");
  const [versaoFirebird, setVersaoFirebird] = useState(
    editingCliente?.versao_firebird || (sistemaSigla === "SIS" ? "5.0" : "2.5")
  );
  const [versaoSistema, setVersaoSistema] = useState(editingCliente?.versao_sistema || "");
  const [tecnicoId, setTecnicoId] = useState<string>(
    editingCliente?.tecnico_responsavel_id ? String(editingCliente.tecnico_responsavel_id) : ""
  );
  const [situacao, setSituacao] = useState<"ATIVO" | "INATIVO">(
    editingCliente?.situacao || "ATIVO"
  );
  const [observacoes, setObservacoes] = useState(editingCliente?.observacoes || "");
  const [modStatus, setModStatus] = useState<Record<number, string>>(() => {
    const init: Record<number, string> = {};
    for (const m of modulos) {
      init[m.id] = editingCliente?.modulos?.[m.id] || "A_VERIFICAR";
    }
    return init;
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEdit) {
      fetch("/api/entidades")
        .then((r) => r.json())
        .then((d) => setEntidades(d.entidades || []));
    }
  }, [isEdit]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (isEdit && editingCliente) {
        const res = await fetch(`/api/clientes/${editingCliente.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nome,
            uf,
            tipo_aplicacao: tipoAplicacao,
            hospedagem,
            versao_firebird: versaoFirebird,
            versao_sistema: versaoSistema || null,
            tecnico_responsavel_id: tecnicoId ? Number(tecnicoId) : null,
            situacao,
            observacoes: observacoes || null,
            versao: editingCliente.versao,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Erro ao atualizar cliente.");
          return;
        }
        // Salva módulos alterados
        const alteracoes = Object.entries(modStatus).map(([mid, st]) => ({
          modulo_id: Number(mid),
          status: st,
        }));
        await fetch(`/api/clientes/${editingCliente.id}/modulos`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ alteracoes }),
        });
      } else {
        const payload = {
          entidade_id: modoEntidade === "existente" && entidadeId ? Number(entidadeId) : null,
          nome: modoEntidade === "nova" ? nome : undefined,
          uf,
          tipo_entidade: tipoEntidade,
          sistema_sigla: sistemaSigla,
          tipo_aplicacao: tipoAplicacao,
          hospedagem,
          versao_firebird: versaoFirebird,
          versao_sistema: versaoSistema || null,
          tecnico_responsavel_id: tecnicoId ? Number(tecnicoId) : null,
          situacao,
          observacoes: observacoes || null,
          modulos: Object.fromEntries(
            Object.entries(modStatus).map(([k, v]) => [String(k), v])
          ),
        };
        const res = await fetch("/api/clientes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Erro ao cadastrar cliente.");
          return;
        }
      }
      onSaved();
    } catch {
      setError("Erro de comunicação com o servidor.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-[#0F294A] text-white rounded-t-xl">
          <div>
            <h2 className="text-base font-bold">
              {isEdit
                ? `Editar Município — ${editingCliente?.entidade_nome}`
                : `Novo Município / Entidade — ${sistemaNome} (${sistemaSigla})`}
            </h2>
            <p className="text-xs text-slate-300">
              Todas as alterações são gravadas no banco central e auditadas.
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-white/10 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!isEdit && entidades.length > 0 && (
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setModoEntidade("nova")}
                className={`px-3 py-1.5 rounded-lg font-semibold border ${
                  modoEntidade === "nova"
                    ? "bg-[#0F294A] text-white border-[#0F294A]"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                Cadastrar nova entidade
              </button>
              <button
                type="button"
                onClick={() => setModoEntidade("existente")}
                className={`px-3 py-1.5 rounded-lg font-semibold border ${
                  modoEntidade === "existente"
                    ? "bg-[#0F294A] text-white border-[#0F294A]"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                Vincular entidade já cadastrada em outro sistema
              </button>
            </div>
          )}

          {!isEdit && modoEntidade === "existente" ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Selecione a entidade existente
              </label>
              <select
                required
                value={entidadeId}
                onChange={(e) => setEntidadeId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="">-- Selecione --</option>
                {entidades.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.nome} ({ent.uf}) {ent.sistemas_vinculados ? `— Já usa: ${ent.sistemas_vinculados}` : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Município ou Entidade *
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  placeholder="Ex.: Fernandópolis ou CIMPE Penápolis"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">UF</label>
                <input
                  type="text"
                  maxLength={2}
                  required
                  value={uf}
                  onChange={(e) => setUf(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg uppercase"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo</label>
                <select
                  value={tipoEntidade}
                  onChange={(e) => setTipoEntidade(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="PREFEITURA">Prefeitura</option>
                  <option value="CONSORCIO">Consórcio</option>
                  <option value="AUTARQUIA">Autarquia</option>
                  <option value="CAMARA">Câmara</option>
                  <option value="INSTITUICAO_PUBLICA">Instituição Pública</option>
                  <option value="OUTRO">Outro</option>
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipo de Aplicação
              </label>
              <select
                value={tipoAplicacao}
                onChange={(e) => setTipoAplicacao(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="WEB">Web</option>
                <option value="DESKTOP">Desktop</option>
                <option value="HIBRIDO">Híbrido</option>
                <option value="A_VERIFICAR">A verificar</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Hospedagem
              </label>
              <select
                value={hospedagem}
                onChange={(e) => setHospedagem(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="SERVIDOR_PROPRIO">Servidor Próprio</option>
                <option value="DATA_CENTER_FIORILLI">Data Center Fiorilli</option>
                <option value="A_VERIFICAR">A verificar</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Versão do Firebird
              </label>
              <select
                value={versaoFirebird}
                onChange={(e) => setVersaoFirebird(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="5.0">Firebird 5.0</option>
                <option value="3.0">Firebird 3.0</option>
                <option value="2.5">Firebird 2.5</option>
                <option value="NAO_INFORMADO">Não informado</option>
                <option value="A_VERIFICAR">A verificar</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Versão do Sistema
              </label>
              <input
                type="text"
                value={versaoSistema}
                onChange={(e) => setVersaoSistema(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                placeholder="Ex.: 7.5.2026"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Técnico Responsável
              </label>
              <select
                value={tecnicoId}
                onChange={(e) => setTecnicoId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="">Não atribuído</option>
                {tecnicos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Situação
              </label>
              <select
                value={situacao}
                onChange={(e) => setSituacao(e.target.value as "ATIVO" | "INATIVO")}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="ATIVO">Ativo</option>
                <option value="INATIVO">Inativo</option>
              </select>
            </div>
          </div>

          {/* Módulos */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-700 uppercase">
                Módulos de {sistemaNome}
              </label>
              <div className="flex gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setModStatus(
                      Object.fromEntries(modulos.map((m) => [m.id, "UTILIZA"]))
                    )
                  }
                  className="text-emerald-700 hover:underline"
                >
                  Marcar todos Sim
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setModStatus(
                      Object.fromEntries(modulos.map((m) => [m.id, "NAO_UTILIZA"]))
                    )
                  }
                  className="text-red-700 hover:underline"
                >
                  Marcar todos Não
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setModStatus(
                      Object.fromEntries(modulos.map((m) => [m.id, "A_VERIFICAR"]))
                    )
                  }
                  className="text-amber-700 hover:underline"
                >
                  Todos A verificar
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto p-2 bg-slate-50 rounded-lg border border-slate-200">
              {modulos.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-slate-200"
                >
                  <span className="text-xs font-medium text-slate-700 truncate" title={m.nome}>
                    {m.nome}
                  </span>
                  <select
                    value={modStatus[m.id] || "A_VERIFICAR"}
                    onChange={(e) =>
                      setModStatus((prev) => ({ ...prev, [m.id]: e.target.value }))
                    }
                    className="text-xs border border-slate-300 rounded px-1.5 py-0.5 bg-white shrink-0"
                  >
                    <option value="UTILIZA">Utiliza</option>
                    <option value="NAO_UTILIZA">Não utiliza</option>
                    <option value="A_VERIFICAR">A verificar</option>
                    <option value="NAO_SE_APLICA">N/A</option>
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Observações Técnicas
            </label>
            <textarea
              rows={3}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              placeholder="Particularidades de atendimento, regras específicas, observações não sensíveis..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 rounded-lg"
            >
              {saving ? "Salvando..." : isEdit ? "Salvar Alterações" : "Cadastrar Município"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Plus,
  KeyRound,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Trash2,
  Edit3,
  ShieldAlert,
  Check,
  Server,
  Globe,
} from "lucide-react";
import type { AcessoItem, UserSession } from "@/types";
import { TIPO_ACESSO_LABELS, VALIDACAO_ACESSO_LABELS, formatDateTimeBR } from "@/lib/utils";

interface Props {
  clienteId: number;
  clienteNome: string;
  sistemaSigla: string;
  user: UserSession;
  onClose: () => void;
  onChanged?: () => void;
}

const LINK_TYPES = new Set([
  "SISWEB", "SIEWEB", "SASWEB", "SBB", "ESTOQUE_PUBLICO", "LINK_WEB", "ESUS_PEC",
]);

export function AcessosModal({
  clienteId,
  clienteNome,
  sistemaSigla,
  user,
  onClose,
  onChanged,
}: Props) {
  const [acessos, setAcessos] = useState<AcessoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<AcessoItem | null>(null);
  const [revealed, setRevealed] = useState<Record<number, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [descricao, setDescricao] = useState("");
  const [tipo, setTipo] = useState("ANYDESK");
  const [categoriaLink, setCategoriaLink] = useState("SISTEMA_WEB");
  const [nomeServidor, setNomeServidor] = useState("");
  const [ipInterno, setIpInterno] = useState("");
  const [ipExterno, setIpExterno] = useState("");
  const [porta, setPorta] = useState("");
  const [host, setHost] = useState("");
  const [idRemoto, setIdRemoto] = useState("");
  const [usuarioAcesso, setUsuarioAcesso] = useState("");
  const [credencial, setCredencial] = useState("");
  const [url, setUrl] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [statusValidacao, setStatusValidacao] = useState("A_VERIFICAR");
  const [saving, setSaving] = useState(false);

  async function loadAcessos() {
    setLoading(true);
    try {
      const res = await fetch(`/api/clientes/${clienteId}/acessos`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sem permissão para consultar acessos.");
        return;
      }
      setAcessos(data.acessos || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAcessos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteId]);

  function openNewForm(defaultType = "ANYDESK") {
    setEditing(null);
    setDescricao("");
    setTipo(defaultType);
    setCategoriaLink("SISTEMA_WEB");
    setNomeServidor("");
    setIpInterno("");
    setIpExterno("");
    setPorta("");
    setHost("");
    setIdRemoto("");
    setUsuarioAcesso("");
    setCredencial("");
    setUrl("");
    setObservacoes("");
    setStatusValidacao("A_VERIFICAR");
    setShowForm(true);
    setError(null);
  }

  function openEditForm(ac: AcessoItem) {
    setEditing(ac);
    setDescricao(ac.descricao);
    setTipo(ac.tipo);
    setCategoriaLink(ac.categoria_link || "SISTEMA_WEB");
    setNomeServidor(ac.nome_servidor || "");
    setIpInterno(ac.ip_interno || "");
    setIpExterno(ac.ip_externo || "");
    setPorta(ac.porta || "");
    setHost(ac.host || "");
    setIdRemoto(ac.id_remoto || "");
    setUsuarioAcesso(ac.usuario_acesso || "");
    setCredencial(""); // nunca pré-carrega senha
    setUrl(ac.url || "");
    setObservacoes(ac.observacoes || "");
    setStatusValidacao(ac.status_validacao);
    setShowForm(true);
    setError(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        descricao,
        tipo,
        categoria_link: LINK_TYPES.has(tipo) ? categoriaLink : null,
        nome_servidor: nomeServidor || null,
        ip_interno: ipInterno || null,
        ip_externo: ipExterno || null,
        porta: porta || null,
        host: host || null,
        id_remoto: idRemoto || null,
        usuario_acesso: usuarioAcesso || null,
        credencial: credencial || undefined,
        url: url || null,
        observacoes: observacoes || null,
        status_validacao: statusValidacao,
      };
      const endpoint = editing
        ? `/api/acessos/${editing.id}`
        : `/api/clientes/${clienteId}/acessos`;
      const res = await fetch(endpoint, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao salvar acesso.");
        return;
      }
      setShowForm(false);
      await loadAcessos();
      onChanged?.();
    } finally {
      setSaving(false);
    }
  }

  async function handleReveal(id: number, copyAfter = false) {
    if (revealed[id] && !copyAfter) {
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    const res = await fetch(`/api/acessos/${id}/revelar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: copyAfter ? "COPIA" : "REVELACAO" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Sem permissão para revelar credencial.");
      return;
    }
    if (copyAfter) {
      await navigator.clipboard.writeText(data.credencial);
      triggerCopied(`cred-${id}`);
    } else {
      setRevealed((prev) => ({ ...prev, [id]: data.credencial }));
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Confirma a exclusão definitiva deste registro de acesso?")) return;
    const res = await fetch(`/api/acessos/${id}`, { method: "DELETE" });
    if (res.ok) {
      await loadAcessos();
      onChanged?.();
    }
  }

  function triggerCopied(key: string) {
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  async function copyText(val: string, key: string, acessoId?: number, campoLabel?: string) {
    await navigator.clipboard.writeText(val);
    triggerCopied(key);
    if (acessoId && campoLabel) {
      fetch(`/api/acessos/${acessoId}/registrar-uso`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campo: campoLabel, operacao: "COPIA_ACESSO" }),
      }).catch(() => {});
    }
  }

  const acessosRemotos = acessos.filter((a) => !LINK_TYPES.has(a.tipo) || a.id_remoto || a.ip_externo || a.ip_interno);
  const linksWeb = acessos.filter((a) => Boolean(a.url));

  const isLinkType = LINK_TYPES.has(tipo);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#0F294A] text-white rounded-t-xl">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#0284C7] flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                Acessos e Links — {clienteNome} ({sistemaSigla})
              </h2>
              <p className="text-xs text-slate-300">
                Credenciais criptografadas com AES-256-GCM • Revelações registradas na auditoria
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {user.permissoes.alterar_credenciais && !showForm && (
              <>
                <button
                  onClick={() => openNewForm("ANYDESK")}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Novo Acesso
                </button>
                <button
                  onClick={() => openNewForm("LINK_WEB")}
                  className="px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg flex items-center gap-1.5"
                >
                  <Globe className="w-3.5 h-3.5" /> Novo Link
                </button>
              </>
            )}
            <button onClick={onClose} className="p-1.5 hover:bg-white/10 rounded-lg">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Formulário de Novo/Editar Acesso */}
          {showForm && (
            <form
              onSubmit={handleSave}
              className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F294A]">
                  {editing ? "Editar Acesso" : "Cadastrar Novo Acesso / Link"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Fechar formulário
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipo de Acesso *
                  </label>
                  <select
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {Object.entries(TIPO_ACESSO_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Descrição *
                  </label>
                  <input
                    type="text"
                    required
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    placeholder="Ex.: Servidor Principal da Saúde, Computador da Farmácia, Link SISWEB..."
                  />
                </div>
              </div>

              {isLinkType ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      URL (http:// ou https://)
                    </label>
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      placeholder="https://..."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Categoria do Link
                    </label>
                    <select
                      value={categoriaLink}
                      onChange={(e) => setCategoriaLink(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="SISTEMA_WEB">Sistema Web</option>
                      <option value="ESTOQUE_PUBLICO">Estoque Público</option>
                      <option value="LINK_INTERNO">Link Interno</option>
                      <option value="LINK_EXTERNO">Link Externo</option>
                      <option value="APLICATIVO">Aplicativo</option>
                      <option value="BACKUP">Backup</option>
                      <option value="DOCUMENTACAO">Documentação</option>
                      <option value="OUTRO">Outro</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ID Remoto (AnyDesk / TeamViewer)
                    </label>
                    <input
                      type="text"
                      value={idRemoto}
                      onChange={(e) => setIdRemoto(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      IP Externo / Host
                    </label>
                    <input
                      type="text"
                      value={ipExterno}
                      onChange={(e) => setIpExterno(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Porta
                    </label>
                    <input
                      type="text"
                      value={porta}
                      onChange={(e) => setPorta(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      placeholder="Ex.: 3389, 3050"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      IP Interno
                    </label>
                    <input
                      type="text"
                      value={ipInterno}
                      onChange={(e) => setIpInterno(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nome do Servidor
                    </label>
                    <input
                      type="text"
                      value={nomeServidor}
                      onChange={(e) => setNomeServidor(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      URL (opcional)
                    </label>
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Usuário
                  </label>
                  <input
                    type="text"
                    value={usuarioAcesso}
                    onChange={(e) => setUsuarioAcesso(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {editing ? "Nova Senha (deixe vazio p/ manter)" : "Senha / Credencial (será criptografada)"}
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={credencial}
                    onChange={(e) => setCredencial(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    placeholder="••••••••"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status de Validação
                  </label>
                  <select
                    value={statusValidacao}
                    onChange={(e) => setStatusValidacao(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {Object.entries(VALIDACAO_ACESSO_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observações Técnicas (não armazene senhas neste campo)
                </label>
                <textarea
                  rows={2}
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  placeholder="Ex.: Solicitar liberação ao TI municipal antes de conectar..."
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg"
                >
                  {saving ? "Salvando..." : "Salvar Acesso"}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="text-sm text-slate-500">Carregando acessos...</div>
          ) : (
            <>
              {/* Seção 1: Servidores e Acessos Remotos */}
              <section>
                <h3 className="text-xs font-bold text-[#0F294A] uppercase tracking-wide mb-3 flex items-center gap-2">
                  <Server className="w-4 h-4 text-[#0284C7]" />
                  Servidores e Acessos Remotos ({acessosRemotos.length})
                </h3>
                {acessosRemotos.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-lg p-4">
                    Nenhum acesso remoto ou servidor cadastrado para este cliente.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {acessosRemotos.map((ac) => (
                      <div
                        key={ac.id}
                        className="border border-slate-200 rounded-xl p-4 bg-white shadow-sm space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-sky-100 text-sky-800">
                                {TIPO_ACESSO_LABELS[ac.tipo] || ac.tipo}
                              </span>
                              <ValidationBadge status={ac.status_validacao} />
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 mt-1">
                              {ac.descricao}
                            </h4>
                          </div>
                          <div className="flex items-center gap-1">
                            {user.permissoes.alterar_credenciais && (
                              <button
                                onClick={() => openEditForm(ac)}
                                title="Editar acesso"
                                className="p-1.5 text-slate-500 hover:text-[#0284C7] hover:bg-slate-100 rounded"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {user.permissoes.excluir_credenciais && (
                              <button
                                onClick={() => handleDelete(ac.id)}
                                title="Excluir acesso"
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          {ac.id_remoto && (
                            <CopyField
                              label="ID Remoto"
                              value={ac.id_remoto}
                              copied={copiedKey === `id-${ac.id}`}
                              onCopy={() => copyText(ac.id_remoto!, `id-${ac.id}`, ac.id, "ID Remoto (AnyDesk/TeamViewer)")}
                            />
                          )}
                          {ac.ip_externo && (
                            <CopyField
                              label="IP Externo / Host"
                              value={ac.porta ? `${ac.ip_externo}:${ac.porta}` : ac.ip_externo}
                              copied={copiedKey === `ipext-${ac.id}`}
                              onCopy={() =>
                                copyText(
                                  ac.porta ? `${ac.ip_externo}:${ac.porta}` : ac.ip_externo!,
                                  `ipext-${ac.id}`,
                                  ac.id,
                                  "IP Externo / Área Remota"
                                )
                              }
                            />
                          )}
                          {ac.ip_interno && (
                            <CopyField
                              label="IP Interno"
                              value={ac.ip_interno}
                              copied={copiedKey === `ipint-${ac.id}`}
                              onCopy={() => copyText(ac.ip_interno!, `ipint-${ac.id}`, ac.id, "IP Interno")}
                            />
                          )}
                          {ac.nome_servidor && (
                            <div className="bg-slate-50 rounded p-2">
                              <span className="text-[10px] text-slate-500 block">Servidor</span>
                              <span className="font-mono font-medium text-slate-800">{ac.nome_servidor}</span>
                            </div>
                          )}
                          {ac.usuario_acesso && (
                            <CopyField
                              label="Usuário"
                              value={ac.usuario_acesso}
                              copied={copiedKey === `usr-${ac.id}`}
                              onCopy={() => copyText(ac.usuario_acesso!, `usr-${ac.id}`, ac.id, "Usuário de Acesso")}
                            />
                          )}
                          {Boolean(ac.tem_credencial) && (
                            <div className="bg-slate-50 rounded p-2 col-span-2 flex items-center justify-between gap-2">
                              <div>
                                <span className="text-[10px] text-slate-500 block">
                                  Credencial Protegida
                                </span>
                                <span className="font-mono text-xs font-semibold text-slate-900">
                                  {revealed[ac.id] || "••••••••••••"}
                                </span>
                              </div>
                              {user.permissoes.revelar_credenciais && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleReveal(ac.id, false)}
                                    className="px-2 py-1 text-[11px] font-medium bg-white border border-slate-300 hover:border-[#0284C7] rounded flex items-center gap-1"
                                  >
                                    {revealed[ac.id] ? (
                                      <>
                                        <EyeOff className="w-3 h-3" /> Ocultar
                                      </>
                                    ) : (
                                      <>
                                        <Eye className="w-3 h-3" /> Revelar
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReveal(ac.id, true)}
                                    className="px-2 py-1 text-[11px] font-medium bg-[#0F294A] text-white hover:bg-[#163A66] rounded flex items-center gap-1"
                                  >
                                    {copiedKey === `cred-${ac.id}` ? (
                                      <>
                                        <Check className="w-3 h-3" /> Copiada
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" /> Copiar
                                      </>
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {ac.observacoes && (
                          <p className="text-xs text-slate-600 bg-amber-50/70 border border-amber-100 rounded p-2">
                            {ac.observacoes}
                          </p>
                        )}
                        <div className="text-[10px] text-slate-400">
                          Atualizado em {formatDateTimeBR(ac.atualizado_em)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Seção 2: Links Web (sempre em seção própria abaixo dos acessos remotos!) */}
              <section>
                <h3 className="text-xs font-bold text-[#0F294A] uppercase tracking-wide mb-3 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-teal-600" />
                  Links dos Sistemas e Serviços ({linksWeb.length})
                </h3>
                {linksWeb.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-lg p-4">
                    Nenhum link cadastrado para este cliente.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {linksWeb.map((lk) => (
                      <div
                        key={`lk-${lk.id}`}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 border border-slate-200 rounded-lg bg-white"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              {lk.descricao}
                            </span>
                            {lk.categoria_link && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                {lk.categoria_link.replace(/_/g, " ")}
                              </span>
                            )}
                            <ValidationBadge status={lk.status_validacao} />
                          </div>
                          <p className="text-xs text-[#0284C7] truncate mt-0.5">
                            {lk.url}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={lk.url!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Abrir
                          </a>
                          <button
                            type="button"
                            onClick={() => copyText(lk.url!, `url-${lk.id}`)}
                            className="px-2.5 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center gap-1"
                          >
                            {copiedKey === `url-${lk.id}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            Copiar
                          </button>
                          {user.permissoes.alterar_credenciais && (
                            <button
                              type="button"
                              onClick={() => openEditForm(lk)}
                              className="p-1.5 text-slate-500 hover:text-[#0284C7] rounded"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function CopyField({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="bg-slate-50 rounded p-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <span className="text-[10px] text-slate-500 block">{label}</span>
        <span className="font-mono font-medium text-slate-800 truncate block">
          {value}
        </span>
      </div>
      <button
        type="button"
        onClick={onCopy}
        title={`Copiar ${label}`}
        className="p-1 text-slate-400 hover:text-[#0284C7] shrink-0"
      >
        {copied ? (
          <Check className="w-3.5 h-3.5 text-emerald-600" />
        ) : (
          <Copy className="w-3.5 h-3.5" />
        )}
      </button>
    </div>
  );
}

export function ValidationBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    VALIDADO: "bg-emerald-100 text-emerald-800",
    A_VERIFICAR: "bg-amber-100 text-amber-800",
    DESATUALIZADO: "bg-orange-100 text-orange-800",
    INDISPONIVEL: "bg-red-100 text-red-800",
    INATIVO: "bg-slate-200 text-slate-600",
  };
  return (
    <span
      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
        styles[status] || "bg-slate-100 text-slate-700"
      }`}
    >
      {VALIDACAO_ACESSO_LABELS[status] || status}
    </span>
  );
}


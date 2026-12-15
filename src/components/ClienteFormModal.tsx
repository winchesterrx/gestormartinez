"use client";

import React, { useEffect, useState } from "react";
import { X, AlertCircle, MapPin, Plus, Trash2, Search, UserPlus } from "lucide-react";
import type { ClienteRow, ModuloItem, TecnicoItem } from "@/types";
import { MapsPreview } from "./MapsPreview";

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

interface InlineContato {
  nome: string;
  cargo: string;
  setor: string;
  telefone: string;
  whatsapp: string;
  email: string;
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

  // Dados da Entidade & Endereço Completo
  const [nome, setNome] = useState(editingCliente?.entidade_nome || "");
  const [uf, setUf] = useState(editingCliente?.uf || "SP");
  const [tipoEntidade, setTipoEntidade] = useState(
    editingCliente?.tipo_entidade || "PREFEITURA"
  );
  const [cep, setCep] = useState(editingCliente?.cep || "");
  const [logradouro, setLogradouro] = useState(editingCliente?.logradouro || "");
  const [numero, setNumero] = useState(editingCliente?.numero || "");
  const [complemento, setComplemento] = useState(editingCliente?.complemento || "");
  const [bairro, setBairro] = useState(editingCliente?.bairro || "");
  const [cidade, setCidade] = useState(
    editingCliente?.cidade || editingCliente?.entidade_nome || ""
  );
  const [mapsUrl, setMapsUrl] = useState(editingCliente?.maps_url || "");
  const [buscandoCep, setBuscandoCep] = useState(false);

  // Infraestrutura
  const [tipoAplicacao, setTipoAplicacao] = useState(
    editingCliente?.tipo_aplicacao || "WEB"
  );
  const [hospedagem, setHospedagem] = useState(
    editingCliente?.hospedagem || "SERVIDOR_PROPRIO"
  );
  const [versaoFirebird, setVersaoFirebird] = useState(
    editingCliente?.versao_firebird || (sistemaSigla === "SIS" ? "5.0" : "2.5")
  );
  const [versaoSistema, setVersaoSistema] = useState(
    editingCliente?.versao_sistema || ""
  );
  const [tecnicoId, setTecnicoId] = useState<string>(
    editingCliente?.tecnico_responsavel_id
      ? String(editingCliente.tecnico_responsavel_id)
      : ""
  );
  const [situacao, setSituacao] = useState<"ATIVO" | "INATIVO">(
    editingCliente?.situacao || "ATIVO"
  );
  const [observacoes, setObservacoes] = useState(editingCliente?.observacoes || "");

  // Módulos
  const [modStatus, setModStatus] = useState<Record<number, string>>(() => {
    const init: Record<number, string> = {};
    for (const m of modulos) {
      init[m.id] = editingCliente?.modulos?.[m.id] || "A_VERIFICAR";
    }
    return init;
  });

  // Contatos iniciais (pessoas / cargos / telefones)
  const [contatos, setContatos] = useState<InlineContato[]>([]);
  const [cNome, setCNome] = useState("");
  const [cCargo, setCCargo] = useState("");
  const [cSetor, setCSetor] = useState("");
  const [cTel, setCTel] = useState("");
  const [cWhats, setCWhats] = useState("");
  const [cEmail, setCEmail] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEdit) {
      fetch("/api/entidades")
        .then((r) => r.json())
        .then((d) => setEntidades(d.entidades || []));
    }
  }, [isEdit]);

  async function buscarCep() {
    const clean = cep.replace(/\D/g, "");
    if (clean.length !== 8) return;
    setBuscandoCep(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      if (res.ok) {
        const d = await res.json();
        if (!d.erro) {
          if (d.logradouro) setLogradouro(d.logradouro);
          if (d.bairro) setBairro(d.bairro);
          if (d.localidade) setCidade(d.localidade);
          if (d.uf) setUf(d.uf);
        }
      }
    } catch {
      // ignora erro de rede do ViaCEP
    } finally {
      setBuscandoCep(false);
    }
  }

  function addInlineContato() {
    if (!cNome.trim()) return;
    setContatos((prev) => [
      ...prev,
      {
        nome: cNome.trim(),
        cargo: cCargo.trim(),
        setor: cSetor.trim(),
        telefone: cTel.trim(),
        whatsapp: cWhats.trim(),
        email: cEmail.trim(),
      },
    ]);
    setCNome("");
    setCCargo("");
    setCSetor("");
    setCTel("");
    setCWhats("");
    setCEmail("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const contatosFinais = [...contatos];
      if (cNome.trim()) {
        contatosFinais.push({
          nome: cNome.trim(),
          cargo: cCargo.trim(),
          setor: cSetor.trim(),
          telefone: cTel.trim(),
          whatsapp: cWhats.trim(),
          email: cEmail.trim(),
        });
      }

      if (isEdit && editingCliente) {
        const res = await fetch(`/api/clientes/${editingCliente.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nome,
            uf,
            cep: cep || null,
            logradouro: logradouro || null,
            numero: numero || null,
            complemento: complemento || null,
            bairro: bairro || null,
            cidade: cidade || null,
            maps_url: mapsUrl || null,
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
        const alteracoes = Object.entries(modStatus).map(([mid, st]) => ({
          modulo_id: Number(mid),
          status: st,
        }));
        await fetch(`/api/clientes/${editingCliente.id}/modulos`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ alteracoes }),
        });
        // Salva novos contatos adicionados durante a edição
        for (const ct of contatosFinais) {
          await fetch(`/api/clientes/${editingCliente.id}/contatos`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(ct),
          });
        }
      } else {
        const payload = {
          entidade_id:
            modoEntidade === "existente" && entidadeId ? Number(entidadeId) : null,
          nome: modoEntidade === "nova" ? nome : undefined,
          uf,
          cep: cep || null,
          logradouro: logradouro || null,
          numero: numero || null,
          complemento: complemento || null,
          bairro: bairro || null,
          cidade: cidade || nome || null,
          maps_url: mapsUrl || null,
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
          contatos: contatosFinais,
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
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-[#0F294A] text-white rounded-t-xl">
          <div>
            <h2 className="text-base font-bold">
              {isEdit
                ? `Editar Cliente — ${editingCliente?.entidade_nome}`
                : `Novo Cliente Completo — ${sistemaNome} (${sistemaSigla})`}
            </h2>
            <p className="text-xs text-slate-300">
              Cadastro completo com endereço, visualização em tempo real no Google Maps, pessoas/cargos, infraestrutura e módulos.
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-white/10 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-5 flex-1">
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

          {/* 1. Identificação e Endereço + Mapa em Tempo Real */}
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
                    {ent.nome} ({ent.uf}){" "}
                    {ent.sistemas_vinculados
                      ? `— Já usa: ${ent.sistemas_vinculados}`
                      : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3 bg-slate-50/70 p-4 rounded-xl border border-slate-200">
              <h3 className="text-xs font-bold text-[#0F294A] uppercase flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#0284C7]" /> Identificação, Endereço e Google Maps
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Município ou Entidade *
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => {
                      setNome(e.target.value);
                      if (!cidade) setCidade(e.target.value);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    placeholder="Ex.: Fernandópolis ou CIMPE Penápolis"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    UF
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    required
                    value={uf}
                    onChange={(e) => setUf(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white uppercase"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipo
                  </label>
                  <select
                    value={tipoEntidade}
                    onChange={(e) => setTipoEntidade(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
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

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    CEP
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={cep}
                      onChange={(e) => setCep(e.target.value)}
                      onBlur={buscarCep}
                      placeholder="00000-000"
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      onClick={buscarCep}
                      disabled={buscandoCep}
                      title="Buscar endereço pelo CEP"
                      className="px-2.5 py-2 bg-[#0F294A] text-white rounded-lg hover:bg-[#163A66]"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Logradouro (Rua / Avenida / Praça)
                  </label>
                  <input
                    type="text"
                    value={logradouro}
                    onChange={(e) => setLogradouro(e.target.value)}
                    placeholder="Ex.: Rua Brasil"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Número
                  </label>
                  <input
                    type="text"
                    value={numero}
                    onChange={(e) => setNumero(e.target.value)}
                    placeholder="Ex.: 1230"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Bairro
                  </label>
                  <input
                    type="text"
                    value={bairro}
                    onChange={(e) => setBairro(e.target.value)}
                    placeholder="Centro"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cidade
                  </label>
                  <input
                    type="text"
                    value={cidade}
                    onChange={(e) => setCidade(e.target.value)}
                    placeholder="Ex.: Fernandópolis"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Complemento
                  </label>
                  <input
                    type="text"
                    value={complemento}
                    onChange={(e) => setComplemento(e.target.value)}
                    placeholder="Paço Municipal / Secretaria"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Link do Google Maps (opcional — se vazio, é gerado automaticamente pelo endereço)
                </label>
                <input
                  type="url"
                  value={mapsUrl}
                  onChange={(e) => setMapsUrl(e.target.value)}
                  placeholder="https://maps.google.com/..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>

              {/* Visualização em Tempo Real do Google Maps */}
              <MapsPreview
                nome={nome}
                logradouro={logradouro}
                numero={numero}
                bairro={bairro}
                cidade={cidade}
                uf={uf}
                cep={cep}
                mapsUrl={mapsUrl}
                height="h-44"
              />
            </div>
          )}

          {/* 2. Pessoas / Cargos e Contatos */}
          <div className="space-y-3 bg-slate-50/70 p-4 rounded-xl border border-slate-200">
            <h3 className="text-xs font-bold text-[#0F294A] uppercase flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-[#0284C7]" /> Pessoas, Cargos e Contatos do Cliente
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
              <input
                value={cNome}
                onChange={(e) => setCNome(e.target.value)}
                placeholder="Nome da pessoa"
                className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <input
                value={cCargo}
                onChange={(e) => setCCargo(e.target.value)}
                placeholder="Cargo (ex.: Secretário, TI)"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <input
                value={cSetor}
                onChange={(e) => setCSetor(e.target.value)}
                placeholder="Setor"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <input
                value={cTel}
                onChange={(e) => setCTel(e.target.value)}
                placeholder="Telefone / WhatsApp"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <button
                type="button"
                onClick={addInlineContato}
                className="px-3 py-1.5 text-xs font-semibold bg-[#0F294A] hover:bg-[#163A66] text-white rounded-lg flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Incluir
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                value={cWhats}
                onChange={(e) => setCWhats(e.target.value)}
                placeholder="WhatsApp (opcional, se diferente do telefone)"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="E-mail do contato (opcional)"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>

            {contatos.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {contatos.map((ct, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900">{ct.nome}</span>
                      {ct.cargo && <span className="text-slate-600"> — {ct.cargo}</span>}
                      {ct.setor && <span className="text-slate-500"> ({ct.setor})</span>}
                      <div className="text-[11px] text-slate-500">
                        {[ct.telefone, ct.whatsapp, ct.email].filter(Boolean).join(" • ")}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setContatos((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-slate-400 hover:text-red-600 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Infraestrutura Técnica */}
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

          {/* 4. Módulos */}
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 bg-slate-50 rounded-lg border border-slate-200">
              {modulos.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-slate-200"
                >
                  <span
                    className="text-xs font-medium text-slate-700 truncate"
                    title={m.nome}
                  >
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
              rows={2}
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
              {saving
                ? "Salvando..."
                : isEdit
                  ? "Salvar Alterações"
                  : "Cadastrar Cliente"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

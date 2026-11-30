"use client";

import { useState } from "react";
import { X, Pencil, Loader2, Search, Shuffle, Clock, ChevronRight, ChevronDown, Trash2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { getApiErrorMessage } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { useLeadHistory, useUpdateLead, useDeleteLeadHistory } from "@/hooks/use-leads";
import { useDistribuirLead, useAgendarLead } from "@/hooks/use-lead-queue";
import { useKanbanColumns, useMoveCard, perguntarDataAgendamento, perguntarMotivoPerda } from "@/hooks/use-kanban";
import { useProperties } from "@/hooks/use-properties";
import { useUsers } from "@/hooks/use-users";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import type { Lead } from "@/types";
import { RANKINGS, rankingDoScore, consultarSerasa } from "@/components/leads/ranking-badge";

// Times (captação/oferta do corretor). Marcados na origem do lead — não contam
// no Custo por Lead (source "manual"), só identificam de qual time veio o lead.
const TIMES = ["Tati", "Helen", "Allan", "Marisa", "Isabelle", "Isaac", "Andre", "Edjane"];

export function LeadDetailDrawer({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const [current, setCurrent] = useState<Lead>(lead);
  const [editing, setEditing] = useState(false);
  const { data: history, isLoading } = useLeadHistory(current.id);
  const isDiretor = getStoredUser()?.role === "diretor";
  const distribuir = useDistribuirLead();
  const agendar = useAgendarLead();
  const { data: allUsers } = useUsers();
  const { data: colunas } = useKanbanColumns();
  const mover = useMoveCard();
  const [filaMsg, setFilaMsg] = useState("");
  const [quando, setQuando] = useState("");
  const apagarHist = useDeleteLeadHistory();
  const [histErro, setHistErro] = useState("");

  // Só Diretor (o backend também barra). Afeta a "data na etapa" do Kanban.
  const apagarHistorico = async (historyId?: string) => {
    const msg = historyId
      ? "Apagar este item do histórico? Não dá pra desfazer."
      : "Apagar TODO o histórico deste lead? Não dá pra desfazer.";
    if (!window.confirm(msg)) return;
    setHistErro("");
    try {
      await apagarHist.mutateAsync({ leadId: current.id, historyId });
    } catch (err) {
      setHistErro(getApiErrorMessage(err, "Falha ao apagar o histórico."));
    }
  };

  // Esteira do Kanban: mover o lead pela pipeline sem sair do drawer.
  const cols = colunas ?? [];
  const idxAtual = cols.findIndex((c) => c.key === current.status);
  const colAtual = idxAtual >= 0 ? cols[idxAtual] : undefined;
  const proxima = idxAtual >= 0 && idxAtual < cols.length - 1 ? cols[idxAtual + 1] : undefined;

  const moverPara = async (status: string) => {
    if (!status || status === current.status) return;
    // Agendamento: pergunta o dia (igual ao Kanban). Cancelou → não muda a etapa.
    const dataAgendamento = status === "agendamento" ? perguntarDataAgendamento(current.name) : undefined;
    if (dataAgendamento === null) return;
    // Sem interesse: justificativa obrigatória (só o Diretor vê).
    const motivo = status === "venda_perdida" ? perguntarMotivoPerda(current.name) : undefined;
    if (motivo === null) return;
    try {
      await mover.mutateAsync({ leadId: current.id, status, order: 0, dataAgendamento, motivo });
      setCurrent((c) => ({ ...c, status: status as Lead["status"] }));
    } catch {
      /* silencioso — o board revalida sozinho */
    }
  };

  const handleDistribuir = async (swat = false, sdr = false) => {
    setFilaMsg("");
    try {
      const r = await distribuir.mutateAsync({ leadId: current.id, swat, sdr });
      if (r.status === "distribuido") {
        const u = (allUsers ?? []).find((x) => x.id === r.assignedToId);
        setFilaMsg(`Distribuído${swat ? " na SWAT" : ""} para ${u?.name ?? "corretor de plantão"}.`);
        setCurrent((c) => ({
          ...c,
          responsavelId: r.assignedToId,
          responsavel: u ? { id: u.id, name: u.name } : c.responsavel,
        }));
      } else if (r.status === "aguardando") {
        setFilaMsg("Ninguém de plantão agora — ficou aguardando e será distribuído quando abrir o turno.");
      } else if (r.status === "ja_na_fila") {
        setFilaMsg("Esse lead já está na fila.");
      } else if (r.status === "sem_telefone") {
        setFilaMsg("Lead sem telefone — não dá para distribuir.");
      } else {
        setFilaMsg("A fila está desligada. Ligue em Fila de Leads.");
      }
    } catch (err) {
      setFilaMsg(getApiErrorMessage(err, "Falha ao distribuir o lead."));
    }
  };

  const handleAgendar = async () => {
    setFilaMsg("");
    if (!quando) {
      setFilaMsg("Escolha a data e a hora para agendar.");
      return;
    }
    // datetime-local vem sem fuso ("2026-09-14T15:30") → vira ISO no fuso do navegador.
    const iso = new Date(quando).toISOString();
    try {
      const r = await agendar.mutateAsync({ leadId: current.id, quando: iso });
      if (r.status === "agendado") {
        setFilaMsg(`Agendado para ${new Date(quando).toLocaleString("pt-BR")}. Cai no rodízio nesse horário (se houver plantão).`);
        setQuando("");
      } else if (r.status === "horario_invalido") {
        setFilaMsg("Escolha um horário no futuro.");
      } else if (r.status === "ja_na_fila") {
        setFilaMsg("Esse lead já está na fila.");
      } else if (r.status === "sem_telefone") {
        setFilaMsg("Lead sem telefone — não dá para agendar.");
      } else {
        setFilaMsg("A fila está desligada. Ligue em Fila de Leads.");
      }
    } catch (err) {
      setFilaMsg(getApiErrorMessage(err, "Falha ao agendar o lead."));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" style={{ background: "rgba(0,0,0,0.4)" }} onClick={onClose}>
      <div
        className="w-full max-w-md h-full overflow-y-auto p-6"
        style={{ background: "var(--card)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold" style={{ background: "var(--primary)", color: "white" }}>
              {current.name.split(" ").map((n) => n[0]).slice(0, 2).join("")}
            </div>
            <div>
              <div className="font-semibold" style={{ color: "var(--foreground)" }}>{current.name}</div>
              <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>{current.cidade || "—"}</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {!editing && (
              <button onClick={() => setEditing(true)} className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ color: "var(--muted-foreground)" }} title="Editar lead">
                <Pencil size={16} />
              </button>
            )}
            <button onClick={onClose} style={{ color: "var(--muted-foreground)" }}><X size={20} /></button>
          </div>
        </div>

        {editing ? (
          <LeadEditForm
            lead={current}
            onCancel={() => setEditing(false)}
            onSaved={(updated) => {
              setCurrent((c) => ({ ...c, ...updated }));
              setEditing(false);
            }}
          />
        ) : (
          <>
            {/* Esteira do Kanban — muda a etapa sem sair daqui (arrastar no board segue valendo). */}
            {cols.length > 0 && (
              <div className="mb-5 p-3 rounded-xl border" style={{ borderColor: "var(--border)", background: "var(--secondary)" }}>
                <div className="text-xs mb-1.5" style={{ color: "var(--muted-foreground)" }}>Etapa no Kanban</div>
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={current.status}
                    onChange={(e) => moverPara(e.target.value)}
                    disabled={mover.isPending}
                    className="flex-1 min-w-[10rem] px-3 py-2 rounded-lg border text-sm outline-none"
                    style={{ background: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)" }}
                  >
                    {cols.map((c) => (
                      <option key={c.key} value={c.key}>{c.emoji} {c.title}</option>
                    ))}
                  </select>
                  {proxima && (
                    <button
                      onClick={() => moverPara(proxima.key)}
                      disabled={mover.isPending}
                      className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium disabled:opacity-60 whitespace-nowrap"
                      style={{ background: "var(--primary)", color: "white" }}
                      title={`Avançar para ${proxima.title}`}
                    >
                      {mover.isPending ? <Loader2 size={15} className="animate-spin" /> : <ChevronRight size={15} />}
                      {proxima.emoji} {proxima.title}
                    </button>
                  )}
                </div>
                <div className="text-xs mt-1.5" style={{ color: "var(--muted-foreground)" }}>
                  {colAtual ? `Está em "${colAtual.title}".` : ""} {proxima ? `Clique pra avançar pra "${proxima.title}".` : "Última etapa."}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 mb-6 text-sm">
              <Detail label="Telefone" value={current.phone} />
              <Detail label="E-mail" value={current.email || "—"} />
              <Detail label="Empreendimento" value={current.empreendimento || "—"} />
              <Detail label="Origem" value={current.origem || "—"} />
              <Detail label="Responsável" value={current.responsavel?.name || "—"} />
              <Detail label="Score" value={current.score != null ? String(current.score) : "—"} />
              <Detail label="Renda" value={current.renda ? formatCurrency(current.renda) : "—"} />
              <Detail label="FGTS" value={current.fgts ? formatCurrency(current.fgts) : "—"} />
              <Detail label="Valor da venda" value={current.valorVenda ? formatCurrency(current.valorVenda) : "—"} />
              <Detail label="Data da venda" value={current.dataVenda ? new Date(String(current.dataVenda).slice(0, 10) + "T00:00:00").toLocaleDateString("pt-BR") : "—"} />
              <Detail label="CPF" value={current.cpf || "—"} />
              <Detail label="Ranking" value={(current as any).ranking || "—"} />
              <Detail label="Estado civil" value={current.estadoCivil || "—"} />
              <Detail label="Endereço" value={[current.logradouro, current.numero, current.bairro, current.cidade, current.estado].filter(Boolean).join(", ") || "—"} />
            </div>

            {isDiretor && (
              <div className="mb-6 p-3 rounded-xl border" style={{ borderColor: "var(--border)", background: "var(--secondary)" }}>
                <button
                  onClick={() => handleDistribuir(false)}
                  disabled={distribuir.isPending}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium disabled:opacity-60"
                  style={{ background: "var(--primary)", color: "white" }}
                >
                  {distribuir.isPending ? <Loader2 size={16} className="animate-spin" /> : <Shuffle size={16} />}
                  Distribuir pela fila (rodízio de plantão)
                </button>
                <button
                  onClick={() => handleDistribuir(true)}
                  disabled={distribuir.isPending}
                  className="w-full mt-2 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium disabled:opacity-60"
                  style={{ background: "#dc2626", color: "white" }}
                  title="Cai no rodízio só entre os SWAT de plantão (prazo de 15 min)"
                >
                  {distribuir.isPending ? <Loader2 size={16} className="animate-spin" /> : <Shuffle size={16} />}
                  Distribuir pela SWAT
                </button>
                <button
                  onClick={() => handleDistribuir(false, true)}
                  disabled={distribuir.isPending}
                  className="w-full mt-2 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium disabled:opacity-60"
                  style={{ background: "#0284c7", color: "white" }}
                  title="Cai no rodízio só entre os SDR de plantão (prazo de 15 min)"
                >
                  {distribuir.isPending ? <Loader2 size={16} className="animate-spin" /> : <Shuffle size={16} />}
                  Distribuir pela SDR
                </button>

                <div className="mt-3 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
                  <div className="text-xs mb-1.5" style={{ color: "var(--muted-foreground)" }}>
                    Agendar para um horário (cai no rodízio na hora marcada):
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="datetime-local"
                      value={quando}
                      onChange={(e) => setQuando(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-lg border text-sm outline-none"
                      style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }}
                    />
                    <button
                      onClick={handleAgendar}
                      disabled={agendar.isPending}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium disabled:opacity-60"
                      style={{ background: "var(--secondary)", color: "var(--foreground)", borderColor: "var(--border)", borderWidth: 1 }}
                    >
                      {agendar.isPending ? <Loader2 size={16} className="animate-spin" /> : <Clock size={16} />}
                      Agendar
                    </button>
                  </div>
                </div>

                {filaMsg && (
                  <div className="text-xs mt-2 text-center" style={{ color: "var(--muted-foreground)" }}>{filaMsg}</div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between mb-3">
              <h4 className="font-semibold" style={{ color: "var(--foreground)" }}>Histórico</h4>
              {isDiretor && (history ?? []).length > 0 && (
                <button
                  onClick={() => apagarHistorico()}
                  disabled={apagarHist.isPending}
                  className="flex items-center gap-1 text-xs disabled:opacity-60"
                  style={{ color: "#ef4444" }}
                  title="Apagar todo o histórico (só Diretor)"
                >
                  <Trash2 size={13} /> Limpar tudo
                </button>
              )}
            </div>
            {histErro && <p className="text-xs mb-2" style={{ color: "#ef4444" }}>{histErro}</p>}
            {isLoading && <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Carregando...</p>}
            <div className="space-y-3">
              {(history ?? []).map((h) => (
                <div key={h.id} className="flex gap-3 group">
                  <div className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ background: "var(--primary)" }} />
                  <div className="flex-1">
                    <div className="text-sm" style={{ color: "var(--foreground)" }}>{h.description}</div>
                    <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                      {new Date(h.createdAt).toLocaleString("pt-BR")}
                    </div>
                  </div>
                  {isDiretor && (
                    <button
                      onClick={() => apagarHistorico(h.id)}
                      disabled={apagarHist.isPending}
                      className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 disabled:opacity-60"
                      style={{ color: "var(--muted-foreground)" }}
                      title="Apagar este item (só Diretor)"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
              {!isLoading && (history ?? []).length === 0 && (
                <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Sem histórico ainda.</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function LeadEditForm({
  lead,
  onCancel,
  onSaved,
}: {
  lead: Lead;
  onCancel: () => void;
  onSaved: (updated: Partial<Lead>) => void;
}) {
  const updateLead = useUpdateLead();
  const isDiretor = getStoredUser()?.role === "diretor";
  const { data: properties } = useProperties();
  const { data: teamUsers } = useUsers();
  const { data: settings } = useSettings();
  const updateSettings = useUpdateSettings();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [respOpen, setRespOpen] = useState(false);
  const [origemAberta, setOrigemAberta] = useState(false);
  const [respQuery, setRespQuery] = useState("");

  // Origens extras (times) cadastradas pelo Diretor; fallback pros times padrão.
  const origens =
    settings?.leadOrigens && settings.leadOrigens.length
      ? settings.leadOrigens
      : [...TIMES.map((n) => `Time ${n}`), "Corujão"];

  const [form, setForm] = useState({
    name: lead.name ?? "",
    phone: lead.phone ?? "",
    whatsapp: lead.whatsapp ?? "",
    email: lead.email ?? "",
    responsavelId: lead.responsavelId ?? lead.responsavel?.id ?? "",
    propertyId: lead.propertyId ?? "",
    empreendimento: lead.empreendimento ?? "",
    source: lead.source ?? "",
    origem: lead.origem ?? "",
    cidade: lead.cidade ?? "",
    renda: lead.renda != null ? String(lead.renda) : "",
    fgts: lead.fgts != null ? String(lead.fgts) : "",
    valorVenda: lead.valorVenda != null ? String(lead.valorVenda) : "",
    dataVenda: lead.dataVenda ? String(lead.dataVenda).slice(0, 10) : "",
    cpf: lead.cpf ?? "",
    ranking: (lead as any).ranking ?? "",
    dataNascimento: lead.dataNascimento ?? "",
    estadoCivil: lead.estadoCivil ?? "",
    cep: lead.cep ?? "",
    logradouro: lead.logradouro ?? "",
    numero: lead.numero ?? "",
    complemento: lead.complemento ?? "",
    bairro: lead.bairro ?? "",
    estado: lead.estado ?? "",
    observacoes: lead.observacoes ?? "",
  });
  const [cepLoading, setCepLoading] = useState(false);
  const set = (k: string, v: string) => setForm((s) => ({ ...s, [k]: v }));

  // Se o lead tem empreendimento em texto mas sem vínculo, avisa.
  const semVinculo = !form.propertyId && !!lead.empreendimento;

  const pickProperty = (id: string) => {
    const p = (properties ?? []).find((x) => x.id === id);
    setForm((s) => ({ ...s, propertyId: id, empreendimento: p?.name ?? (id ? s.empreendimento : "") }));
  };

  // Preenche o endereço pelo CEP (ViaCEP, grátis, sem chave). Edição manual segue liberada.
  const buscaCep = async (raw: string) => {
    const cep = raw.replace(/\D/g, "");
    if (cep.length !== 8) return;
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await res.json();
      if (!d.erro) {
        setForm((s) => ({
          ...s,
          logradouro: d.logradouro || s.logradouro,
          bairro: d.bairro || s.bairro,
          cidade: d.localidade || s.cidade,
          estado: d.uf || s.estado,
        }));
      }
    } catch {
      /* silencioso — permite preencher manualmente */
    } finally {
      setCepLoading(false);
    }
  };

  // Busca de responsável (lupa) — filtra os corretores pelo nome.
  const filteredUsers = (teamUsers ?? []).filter((u) =>
    (u.name || "").toLowerCase().includes(respQuery.toLowerCase())
  );
  const selectedRespName = (teamUsers ?? []).find((u) => u.id === form.responsavelId)?.name;
  const pickResp = (id: string) => {
    set("responsavelId", id);
    setRespOpen(false);
    setRespQuery("");
  };

  const save = async () => {
    if (!form.name.trim() || !form.phone.trim()) {
      setError("Nome e telefone são obrigatórios.");
      return;
    }
    setSaving(true);
    setError("");
    const payload: Partial<Lead> = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      whatsapp: form.whatsapp.trim() || undefined,
      email: form.email.trim() || undefined,
      propertyId: form.propertyId || undefined,
      empreendimento: form.empreendimento.trim() || undefined,
      source: form.source || undefined,
      origem: form.origem.trim() || undefined,
      cidade: form.cidade.trim() || undefined,
      renda: form.renda !== "" ? Number(form.renda) : undefined,
      fgts: form.fgts !== "" ? Number(form.fgts) : undefined,
      valorVenda: form.valorVenda !== "" ? Number(form.valorVenda) : undefined,
      dataVenda: form.dataVenda || undefined,
      cpf: form.cpf.trim() || undefined,
      ranking: form.ranking || undefined,
      dataNascimento: form.dataNascimento || undefined,
      estadoCivil: form.estadoCivil || undefined,
      cep: form.cep.trim() || undefined,
      logradouro: form.logradouro.trim() || undefined,
      numero: form.numero.trim() || undefined,
      complemento: form.complemento.trim() || undefined,
      bairro: form.bairro.trim() || undefined,
      estado: form.estado.trim() || undefined,
      observacoes: form.observacoes.trim() || undefined,
      responsavelId: form.responsavelId || undefined,
    };
    try {
      await updateLead.mutateAsync({ id: lead.id, ...payload });
      const respUser = (teamUsers ?? []).find((u) => u.id === form.responsavelId);
      const responsavel = form.responsavelId ? (respUser ? { id: respUser.id, name: respUser.name } : undefined) : null;
      onSaved({ ...payload, responsavel });
    } catch (err) {
      setError(getApiErrorMessage(err, "Falha ao salvar o lead."));
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = { background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" };

  return (
    <div className="space-y-3">
      {error && <div className="text-sm p-2 rounded-lg" style={{ background: "#ef444422", color: "#ef4444" }}>{error}</div>}

      <Field label="Nome *">
        <input value={form.name} onChange={(e) => set("name", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Telefone *"><input value={form.phone} onChange={(e) => set("phone", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
        <Field label="WhatsApp"><input value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
      </div>
      <Field label="E-mail"><input value={form.email} onChange={(e) => set("email", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>

      <Field label="Responsável (corretor/atendente)">
        <div className="relative">
          {respOpen ? (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg border" style={inputStyle}>
              <Search size={14} style={{ color: "var(--muted-foreground)" }} />
              <input
                autoFocus
                value={respQuery}
                onChange={(e) => setRespQuery(e.target.value)}
                onBlur={() => setTimeout(() => setRespOpen(false), 150)}
                placeholder="Buscar corretor pelo nome..."
                className="flex-1 bg-transparent outline-none text-sm"
                style={{ color: "var(--foreground)" }}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => { setRespOpen(true); setRespQuery(""); }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border text-sm"
              style={inputStyle}
            >
              <Search size={14} style={{ color: "var(--muted-foreground)" }} />
              <span className="flex-1 text-left" style={{ color: selectedRespName ? "var(--foreground)" : "var(--muted-foreground)" }}>
                {selectedRespName || "— Sem responsável —"}
              </span>
            </button>
          )}
          {respOpen && (
            <div className="absolute z-20 left-0 right-0 mt-1 rounded-lg border max-h-52 overflow-y-auto" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickResp("")} className="w-full text-left px-3 py-2 text-sm" style={{ color: "var(--muted-foreground)" }}>
                — Sem responsável —
              </button>
              {filteredUsers.map((u) => (
                <button key={u.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickResp(u.id)} className="w-full text-left px-3 py-2 text-sm" style={{ color: "var(--foreground)" }}>
                  {u.name}{u.role ? ` · ${u.role}` : ""}
                </button>
              ))}
              {filteredUsers.length === 0 && (
                <div className="px-3 py-2 text-sm" style={{ color: "var(--muted-foreground)" }}>Nenhum corretor encontrado.</div>
              )}
            </div>
          )}
        </div>
        <div className="text-xs mt-1" style={{ color: "var(--muted-foreground)" }}>Ao fechar a venda, ela é contada para o responsável no ranking.</div>
      </Field>

      <Field label="Empreendimento (imóvel)">
        <select value={form.propertyId} onChange={(e) => pickProperty(e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle}>
          <option value="">— Selecione o imóvel —</option>
          {(properties ?? []).map((p) => (
            <option key={p.id} value={p.id}>{p.name}{p.cidade ? ` · ${p.cidade}` : ""}</option>
          ))}
        </select>
        {semVinculo && (
          <div className="text-xs mt-1" style={{ color: "var(--muted-foreground)" }}>Atual (texto): {lead.empreendimento}</div>
        )}
        {(properties ?? []).length === 0 && (
          <div className="text-xs mt-1" style={{ color: "var(--muted-foreground)" }}>Nenhum imóvel cadastrado ainda — cadastre em “Imóveis”.</div>
        )}
      </Field>

      <Field label="Origem do lead (de onde veio / time)">
        {(() => {
          // Lista própria (não <select>): dentro dela o Diretor apaga time com a lixeira.
          type Opc = { v: string; label: string };
          const pagos: Opc[] = [
            { v: "facebook", label: "📘 Facebook (anúncio)" },
            { v: "instagram", label: "📸 Instagram (anúncio)" },
            { v: "tiktok", label: "🎵 TikTok (anúncio)" },
            { v: "anuncio", label: "🎯 Anúncio/Ads (outro)" },
            { v: "formulario_meta", label: "📝 Formulário Meta" },
          ];
          const semCusto: Opc[] = [
            { v: "manual", label: "✋ Manual / oferta do corretor" },
            { v: "whatsapp", label: "💬 WhatsApp orgânico" },
          ];
          const atual = (() => {
            if (form.source === "anuncio")
              return form.origem === "instagram" ? "instagram" : form.origem === "facebook" ? "facebook" : form.origem === "tiktok" ? "tiktok" : "anuncio";
            if (origens.some((o) => o.toLowerCase() === (form.origem || "").toLowerCase())) return `custom:${form.origem}`;
            if (form.source === "time" && form.origem) return `custom:${form.origem}`;
            return form.source || "manual";
          })();
          const rotulo =
            [...pagos, ...semCusto].find((o) => o.v === atual)?.label ??
            (atual.startsWith("custom:") ? `👥 ${atual.slice(7)}` : "✋ Manual / oferta do corretor");
          const escolher = (v: string) => {
            setOrigemAberta(false);
            // Time/captação: source "time" (não conta no painel nem no custo; não mistura).
            if (v.startsWith("custom:")) {
              set("source", "time");
              set("origem", v.slice(7));
              return;
            }
            const mapa: Record<string, { source: string; origem: string }> = {
              facebook: { source: "anuncio", origem: "facebook" },
              instagram: { source: "anuncio", origem: "instagram" },
              tiktok: { source: "anuncio", origem: "tiktok" },
              anuncio: { source: "anuncio", origem: "anuncio" },
              formulario_meta: { source: "formulario_meta", origem: "formulario_meta" },
              manual: { source: "manual", origem: "manual" },
              whatsapp: { source: "whatsapp", origem: "whatsapp" },
            };
            const m = mapa[v] ?? mapa.manual;
            set("source", m.source);
            set("origem", m.origem);
          };
          const apagarTime = async (alvo: string) => {
            if (!window.confirm(`Apagar o "${alvo}" da lista? Os leads que já têm essa origem continuam com ela.`)) return;
            try {
              await updateSettings.mutateAsync({ leadOrigens: origens.filter((o) => o !== alvo) });
            } catch {
              setError("Falha ao apagar a origem.");
            }
          };
          const adicionar = async () => {
            const novo = window.prompt("Nome da nova origem (ex.: Time João, Indicação, Placa):")?.trim();
            if (!novo) return;
            try {
              if (!origens.some((o) => o.toLowerCase() === novo.toLowerCase())) {
                await updateSettings.mutateAsync({ leadOrigens: [...origens, novo] });
              }
              escolher(`custom:${novo}`);
            } catch {
              setError("Falha ao adicionar a origem.");
            }
          };
          const titulo = (t: string) => (
            <div className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--muted-foreground)" }}>{t}</div>
          );
          const item = (o: Opc) => (
            <button
              key={o.v}
              type="button"
              onClick={() => escolher(o.v)}
              className="w-full text-left px-3 py-2 text-sm rounded-lg"
              style={{ background: atual === o.v ? "var(--secondary)" : "transparent", color: "var(--foreground)" }}
            >
              {o.label}
            </button>
          );
          return (
            <div className="relative">
              <button
                type="button"
                onClick={() => setOrigemAberta((a) => !a)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg border text-sm outline-none text-left"
                style={inputStyle}
              >
                <span className="truncate">{rotulo}</span>
                <ChevronDown size={16} style={{ color: "var(--muted-foreground)" }} />
              </button>
              {origemAberta && (
                <div
                  className="absolute z-30 left-0 right-0 mt-1 rounded-xl border p-1 max-h-80 overflow-y-auto"
                  style={{ background: "var(--card)", borderColor: "var(--border)", boxShadow: "0 16px 40px rgba(0,0,0,.45)", backdropFilter: "blur(12px)" }}
                >
                  {/* Origens PAGAS (contam no Custo por Lead) — só o Diretor marca. */}
                  {isDiretor && (
                    <>
                      {titulo("Anúncio pago (conta no custo)")}
                      {pagos.map(item)}
                    </>
                  )}
                  {titulo("Sem custo")}
                  {semCusto.map(item)}
                  {origens.length > 0 && titulo("Times / captação (não conta no custo)")}
                  {origens.map((o) => (
                    <div
                      key={o}
                      className="flex items-center rounded-lg"
                      style={{ background: atual === `custom:${o}` ? "var(--secondary)" : "transparent" }}
                    >
                      <button type="button" onClick={() => escolher(`custom:${o}`)} className="flex-1 text-left px-3 py-2 text-sm" style={{ color: "var(--foreground)" }}>
                        👥 {o}
                      </button>
                      {isDiretor && (
                        <button
                          type="button"
                          onClick={() => apagarTime(o)}
                          title={`Apagar ${o} da lista`}
                          className="p-2 mr-1 rounded-lg"
                          style={{ color: "#ef4444" }}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                  {isDiretor && (
                    <button type="button" onClick={adicionar} className="w-full text-left px-3 py-2 text-sm rounded-lg font-medium" style={{ color: "var(--primary)" }}>
                      ＋ Adicionar origem
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}
        <div className="text-xs mt-1" style={{ color: "var(--muted-foreground)" }}>
          {isDiretor
            ? "Anúncio pago entra no Custo por Lead. Times/captação não contam. Abra a lista: ＋ cria origem e 🗑 apaga time."
            : "Marque de qual time/captação veio o lead."}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Renda (R$)"><input type="number" value={form.renda} onChange={(e) => set("renda", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
        <Field label="FGTS (R$)"><input type="number" value={form.fgts} onChange={(e) => set("fgts", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor da venda (R$)">
          <input type="number" value={form.valorVenda} onChange={(e) => set("valorVenda", e.target.value)} placeholder="Preencha ao fechar a venda" className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} />
        </Field>
        <Field label="Data da venda">
          <input type="date" value={form.dataVenda} onChange={(e) => set("dataVenda", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} />
        </Field>
      </div>
      <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>Valor + data usados no VGV/campeão. A data preenche sozinha ao mover pra "Venda Ganha".</div>
      {/* Cadastro completo (financiamento / Subir Pasta para Análise) */}
      <div className="pt-2 mt-1 border-t space-y-3" style={{ borderColor: "var(--border)" }}>
        <div className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>Cadastro completo (financiamento)</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="CPF"><input value={form.cpf} onChange={(e) => set("cpf", e.target.value)} placeholder="000.000.000-00" className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
          <Field label="Nascimento"><input type="date" value={form.dataNascimento} onChange={(e) => set("dataNascimento", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Score Serasa (preenche o ranking)">
            <div className="flex gap-2">
              <input
                inputMode="numeric"
                placeholder="ex.: 742"
                onChange={(e) => {
                  const r = rankingDoScore(e.target.value);
                  if (r) set("ranking", r);
                }}
                className="w-full px-3 py-2 rounded-lg border text-sm outline-none"
                style={inputStyle}
              />
              <button type="button" onClick={() => consultarSerasa(form.cpf)} className="px-2 rounded-lg border text-xs whitespace-nowrap" style={{ borderColor: "var(--border)", color: "var(--foreground)" }} title="Copia o CPF e abre o Serasa">
                🔎 Serasa
              </button>
            </div>
          </Field>
          <Field label="Ranking do cliente">
            <select value={form.ranking} onChange={(e) => set("ranking", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle}>
              <option value="">—</option>
              {(form.ranking && !RANKINGS.includes(form.ranking) ? [form.ranking, ...RANKINGS] : RANKINGS).map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Estado civil">
          <select value={form.estadoCivil} onChange={(e) => set("estadoCivil", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle}>
            <option value="">—</option>
            <option value="solteiro">Solteiro(a)</option>
            <option value="casado">Casado(a)</option>
            <option value="divorciado">Divorciado(a)</option>
            <option value="viuvo">Viúvo(a)</option>
            <option value="uniao_estavel">União estável</option>
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="CEP">
            <input value={form.cep} onChange={(e) => set("cep", e.target.value)} onBlur={(e) => buscaCep(e.target.value)} placeholder="00000-000" className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} />
            {cepLoading && <div className="text-xs mt-1" style={{ color: "var(--muted-foreground)" }}>Buscando endereço…</div>}
          </Field>
          <Field label="Número"><input value={form.numero} onChange={(e) => set("numero", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
        </div>
        <Field label="Rua / Logradouro"><input value={form.logradouro} onChange={(e) => set("logradouro", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bairro"><input value={form.bairro} onChange={(e) => set("bairro", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
          <Field label="Complemento"><input value={form.complemento} onChange={(e) => set("complemento", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cidade"><input value={form.cidade} onChange={(e) => set("cidade", e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
          <Field label="Estado (UF)"><input value={form.estado} onChange={(e) => set("estado", e.target.value)} maxLength={2} placeholder="SP" className="w-full px-3 py-2 rounded-lg border text-sm outline-none" style={inputStyle} /></Field>
        </div>
      </div>

      <Field label="Observações">
        <textarea value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} rows={2} className="w-full px-3 py-2 rounded-lg border text-sm outline-none resize-none" style={inputStyle} />
      </Field>

      <div className="flex gap-2 pt-2">
        <button onClick={onCancel} className="flex-1 px-4 py-2.5 rounded-xl border text-sm font-medium" style={{ borderColor: "var(--border)", color: "var(--foreground)" }}>Cancelar</button>
        <button onClick={save} disabled={saving} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-60" style={{ background: "var(--primary)", color: "white" }}>
          {saving && <Loader2 size={16} className="animate-spin" />} Salvar
        </button>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>{label}</div>
      <div style={{ color: "var(--foreground)" }}>{value}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs mb-1" style={{ color: "var(--muted-foreground)" }}>{label}</div>
      {children}
    </div>
  );
}

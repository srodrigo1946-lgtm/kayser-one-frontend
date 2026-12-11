"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api, getApiErrorMessage } from "@/lib/api";
import { avatarUrl } from "@/hooks/use-profile";
import { getInitials } from "@/lib/utils";
import { useEquipeHoje, ha, UM_DIA as DIA, type LeadEsperando as Esperando, type PessoaEquipe } from "@/hooks/use-gestao";

// Etapas na ordem do Kanban (funil da pessoa, ao clicar no cartão).
const ETAPAS: [string, string, string][] = [
  ["novo_lead", "Novo Lead", "#6366f1"],
  ["primeiro_contato", "Primeiro Contato", "#8b5cf6"],
  ["em_atendimento", "Em Atendimento", "#3b82f6"],
  ["documentacao", "Documentação", "#06b6d4"],
  ["agendamento", "Agendamento", "#10b981"],
  ["visita_agendada", "Visita Agendada", "#f59e0b"],
  ["visita_realizada", "Visita Realizada", "#84cc16"],
  ["simulacao", "Simulação", "#f97316"],
  ["subida_pasta", "Subida de Pasta", "#ec4899"],
  ["aprovacao", "Aprovação", "#22c55e"],
  ["reprovacao", "Reprovação", "#f97316"],
  ["venda_ganha", "Venda Ganha", "#16a34a"],
  ["venda_perdida", "Venda Perdida", "#ef4444"],
];
import { Header } from "@/components/layout/header";

/** Minha equipe hoje (08/12): tudo do time numa tela + leads esquecidos com botão Transferir. */
export default function EquipeHojePage() {
  const { data, isLoading } = useEquipeHoje();
  const qc = useQueryClient();
  const [destino, setDestino] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [enviando, setEnviando] = useState<string | null>(null);
  const [aberto, setAberto] = useState<PessoaEquipe | null>(null);
  const [gaveta, setGaveta] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: KeyboardEvent) => e.key === "Escape" && setAberto(null);
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [aberto]);

  const pessoas = data?.pessoas ?? [];
  const esquecidos = (data?.esperando ?? []).filter((e) => Date.now() - new Date(e.desde).getTime() >= DIA);
  const esperandoHoje = (data?.esperando ?? []).filter((e) => Date.now() - new Date(e.desde).getTime() < DIA);
  const parados = pessoas.filter((p) => !p.ultimaMsgEm || Date.now() - new Date(p.ultimaMsgEm).getTime() >= 2 * DIA);

  const transferir = async (lead: Esperando) => {
    const para = destino[lead.id];
    if (!para) return setMsg("Escolha para quem transferir.");
    setEnviando(lead.id);
    setMsg("");
    try {
      await api.post("/leads/transferir", { leadIds: [lead.id], responsavelId: para });
      setMsg(`✅ ${lead.nome} transferido para ${pessoas.find((p) => p.id === para)?.nome ?? "o novo corretor"}.`);
      qc.invalidateQueries({ queryKey: ["equipe-hoje"] });
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["kanban"] });
    } catch (err) {
      setMsg(getApiErrorMessage(err, "Não consegui transferir."));
    } finally {
      setEnviando(null);
    }
  };

  const card = { background: "var(--card)", borderColor: "var(--border)" };
  const fraco = { color: "var(--muted-foreground)" };

  return (
    <div>
      <Header title="Minha equipe hoje" subtitle="Plantão, respostas pendentes e visitas do dia" />
      <div className="p-4 lg:p-6 max-w-6xl mx-auto">
        <p className="text-sm mb-4" style={fraco}>
          Quem está no plantão, quem tem cliente esperando resposta, as visitas do dia e quem está parado. Atualiza sozinho a cada minuto.
        </p>
        {msg && <p className="text-sm mb-3" style={{ color: "var(--foreground)" }}>{msg}</p>}

        {isLoading ? (
          <Loader2 className="animate-spin" />
        ) : (
          <>
            {/* Lead esquecido: cliente falou e ninguém respondeu há 24 h ou mais. */}
            <section className="mb-6 rounded-2xl border p-4" style={{ ...card, borderColor: esquecidos.length ? "#f87171" : "var(--border)" }}>
              <button
                type="button"
                onClick={() => setGaveta((g) => !g)}
                disabled={!esquecidos.length}
                aria-expanded={gaveta}
                className="w-full flex items-center justify-between gap-2 text-left"
              >
                <span className="font-bold" style={{ color: esquecidos.length ? "#f87171" : "var(--foreground)" }}>
                  {esquecidos.length ? `🚨 ${esquecidos.length} lead(s) esquecido(s) — cliente sem resposta há 24 h ou mais` : "✅ Nenhum lead esquecido"}
                </span>
                {esquecidos.length > 0 && (
                  <span className="flex items-center gap-1 text-xs font-semibold shrink-0" style={{ color: "#facc15" }}>
                    {gaveta ? "Fechar" : "Abrir"}
                    <ChevronDown className="w-4 h-4 transition-transform" style={{ transform: gaveta ? "rotate(180deg)" : "none" }} />
                  </span>
                )}
              </button>
              {gaveta && esquecidos.length > 0 && (
                <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                  {esquecidos.map((e) => (
                    <div key={e.id} className="py-2 flex flex-wrap items-center gap-2">
                      <div className="flex-1 min-w-[180px]">
                        <Link href={`/whatsapp?lead=${e.id}`} className="font-semibold hover:underline" style={{ color: "var(--foreground)" }}>{e.nome}</Link>
                        <div className="text-xs" style={fraco}>
                          com {e.responsavel ?? "ninguém"} · esperando {ha(e.desde)}{e.texto ? ` · "${e.texto}"` : ""}
                        </div>
                      </div>
                      <select
                        value={destino[e.id] ?? ""}
                        onChange={(ev) => setDestino((d) => ({ ...d, [e.id]: ev.target.value }))}
                        className="text-sm rounded-lg border px-2 py-1"
                        style={{ background: "var(--background)", borderColor: "var(--border)", color: "var(--foreground)" }}
                        aria-label={`Transferir ${e.nome} para`}
                      >
                        <option value="">Transferir para…</option>
                        {pessoas.filter((p) => p.id !== e.responsavelId).map((p) => (
                          <option key={p.id} value={p.id}>{p.nome}{p.plantao === "no_stand" ? " (no plantão)" : ""}</option>
                        ))}
                      </select>
                      <button
                        onClick={() => transferir(e)}
                        disabled={enviando === e.id}
                        className="text-sm font-bold px-3 py-1 rounded-lg disabled:opacity-60"
                        style={{ background: "#facc15", color: "#0a0a0a" }}
                      >
                        {enviando === e.id ? "…" : "Transferir"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Uma linha por pessoa do time. */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mb-6">
              {pessoas.map((p) => {
                const parado = parados.includes(p);
                const foto = p.temFoto ? avatarUrl(p.id) : null;
                return (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setAberto(p)}
                    title={`Ver o funil de ${p.nome}`}
                    className="block w-full text-left rounded-2xl border p-4 transition-colors hover:border-[#facc15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#facc15]"
                    style={{ ...card, borderColor: parado ? "#f59e0b" : "var(--border)" }}
                  >
                    <div className="flex items-center gap-3 mb-3">
                      {foto ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={foto} alt="" className="w-10 h-10 rounded-full object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold" style={{ background: "var(--muted)", color: "var(--foreground)" }}>
                          {getInitials(p.nome)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold truncate" style={{ color: "var(--foreground)" }}>{p.nome}</div>
                        <div className="text-xs" style={fraco}>
                          {p.plantao === "no_stand" ? `🟢 No plantão${p.stand ? ` · ${p.stand}` : ""}` : p.plantao === "saiu" ? "🟠 Saiu do stand" : "⚪ Sem check-in hoje"}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <div className="text-lg font-bold" style={{ color: p.esperando ? "#f87171" : "var(--foreground)" }}>{p.esperando}</div>
                        <div className="text-[11px]" style={fraco}>esperando resposta</div>
                      </div>
                      <div>
                        <div className="text-lg font-bold" style={{ color: "var(--foreground)" }}>{p.visitasHoje}</div>
                        <div className="text-[11px]" style={fraco}>visitas hoje</div>
                      </div>
                      <div>
                        <div className="text-sm font-bold pt-1" style={{ color: parado ? "#f59e0b" : "var(--foreground)" }}>{ha(p.ultimaMsgEm)}</div>
                        <div className="text-[11px]" style={fraco}>última mensagem</div>
                      </div>
                    </div>
                    {parado && <div className="text-xs mt-2 font-semibold" style={{ color: "#f59e0b" }}>Sem mandar mensagem há 2 dias ou mais</div>}
                  </button>
                );
              })}
              {pessoas.length === 0 && <p className="text-sm" style={fraco}>Ninguém na sua equipe ainda.</p>}
            </div>

            {/* Esperando há mais de 30 min (ainda dentro das 24 h). */}
            <section className="rounded-2xl border p-4" style={card}>
              <h2 className="font-bold mb-1" style={{ color: "var(--foreground)" }}>
                ⏳ Esperando resposta há mais de 30 min ({esperandoHoje.length})
              </h2>
              {esperandoHoje.length === 0 ? (
                <p className="text-sm" style={fraco}>Ninguém esperando agora.</p>
              ) : (
                <div className="divide-y">
                  {esperandoHoje.map((e) => (
                    <Link key={e.id} href={`/whatsapp?lead=${e.id}`} className="py-2 flex gap-2 items-baseline hover:opacity-80">
                      <span className="font-semibold" style={{ color: "var(--foreground)" }}>{e.nome}</span>
                      <span className="text-xs truncate" style={fraco}>com {e.responsavel ?? "ninguém"} · {ha(e.desde)}{e.texto ? ` · "${e.texto}"` : ""}</span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Funil da pessoa: abre ao clicar no cartão. */}
      {aberto && (() => {
        const f = aberto.funil ?? {};
        const total = Object.values(f).reduce((s, n) => s + n, 0);
        const maior = Math.max(1, ...Object.values(f));
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,.6)" }} onClick={() => setAberto(null)}>
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Funil de ${aberto.nome}`}
              className="w-full max-w-md rounded-2xl border p-5 max-h-[90vh] overflow-y-auto"
              style={card}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 mb-1">
                <h2 className="font-bold" style={{ color: "var(--foreground)" }}>Funil de {aberto.nome}</h2>
                <button onClick={() => setAberto(null)} className="text-sm px-2" style={fraco} aria-label="Fechar">✕</button>
              </div>
              <p className="text-xs mb-4" style={fraco}>{total} cliente(s) com essa pessoa, por etapa.</p>
              <div className="space-y-2">
                {ETAPAS.map(([k, nome, cor]) => {
                  const n = f[k] ?? 0;
                  return (
                    <div key={k} className="flex items-center gap-2 text-xs">
                      <span className="w-32 shrink-0" style={{ color: n ? "var(--foreground)" : "var(--muted-foreground)" }}>{nome}</span>
                      <div className="flex-1 h-4 rounded-full overflow-hidden" style={{ background: "var(--secondary)" }}>
                        <div className="h-full rounded-full" style={{ width: `${(n / maior) * 100}%`, background: cor }} />
                      </div>
                      <span className="w-8 text-right font-bold" style={{ color: n ? "var(--foreground)" : "var(--muted-foreground)" }}>{n}</span>
                    </div>
                  );
                })}
              </div>
              {/* Perdeu pela automação (últimos 30 dias). */}
              <div className="mt-5 rounded-xl border p-3" style={{ borderColor: "#f8717155", background: "#f871710d" }}>
                <div className="text-sm font-bold mb-2" style={{ color: "#f87171" }}>
                  Perdeu pela automação · últimos 30 dias
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[
                    [aberto.perdeu?.fila ?? 0, "estourou o tempo da fila"],
                    [aberto.perdeu?.bolsao ?? 0, "foram pro Bolsão"],
                    [aberto.perdeu?.semInteresse ?? 0, "sem interesse"],
                  ].map(([n, txt]) => (
                    <div key={txt}>
                      <div className="text-lg font-bold" style={{ color: n ? "#f87171" : "var(--foreground)" }}>{n}</div>
                      <div className="text-[11px]" style={fraco}>{txt}</div>
                    </div>
                  ))}
                </div>
              </div>
              <Link
                href={`/leads?responsavel=${aberto.id}`}
                className="mt-5 block text-center text-sm font-bold px-3 py-2 rounded-lg"
                style={{ background: "#facc15", color: "#0a0a0a" }}
              >
                Ver os clientes
              </Link>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

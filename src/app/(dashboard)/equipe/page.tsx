"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api, getApiErrorMessage } from "@/lib/api";
import { avatarUrl } from "@/hooks/use-profile";
import { getInitials } from "@/lib/utils";
import { useEquipeHoje, ha, UM_DIA as DIA, type LeadEsperando as Esperando } from "@/hooks/use-gestao";
import { Header } from "@/components/layout/header";

/** Minha equipe hoje (08/12): tudo do time numa tela + leads esquecidos com botão Transferir. */
export default function EquipeHojePage() {
  const { data, isLoading } = useEquipeHoje();
  const qc = useQueryClient();
  const [destino, setDestino] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [enviando, setEnviando] = useState<string | null>(null);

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
              <h2 className="font-bold mb-1" style={{ color: esquecidos.length ? "#f87171" : "var(--foreground)" }}>
                {esquecidos.length ? `🚨 ${esquecidos.length} lead(s) esquecido(s) — cliente sem resposta há 24 h ou mais` : "✅ Nenhum lead esquecido"}
              </h2>
              {esquecidos.length > 0 && (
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
                  <Link
                    key={p.id}
                    href={`/leads?responsavel=${p.id}`}
                    title={`Ver os clientes de ${p.nome}`}
                    className="block rounded-2xl border p-4 transition-colors hover:border-[#facc15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#facc15]"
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
                  </Link>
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
    </div>
  );
}

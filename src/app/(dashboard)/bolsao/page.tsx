"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { BolsaTransbordando } from "@/components/bolsao/bolsa-transbordando";
import { BloqueioBolsao } from "@/components/bolsao/bloqueio-bolsao";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getApiErrorMessage } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { Header } from "@/components/layout/header";

type BolsaoLead = { id: string; empreendimento: string; origem?: string; campanha?: string; desde?: string | null; name?: string; phone?: string; responsavel?: string };
type Bolsao = { podePegar: boolean; horas: number; leads: BolsaoLead[]; total?: number; limiteDia?: number; pegaramHoje?: { nome: string; total: number }[] };

const tempo = (iso?: string | null) => {
  if (!iso) return "";
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  return h < 1 ? "agora" : h < 24 ? `há ${h} h` : `há ${Math.floor(h / 24)} d`;
};

/** Bolsão: lead SWAT com o relógio da etapa zerado — só corretor pega (o 1º que clicar leva). */
export default function BolsaoPage() {
  const isDiretor = getStoredUser()?.role === "diretor";
  const router = useRouter();
  const qc = useQueryClient();
  const [msg, setMsg] = useState("");
  const [pegos, setPegos] = useState<string[]>([]);
  const { data, isLoading } = useQuery({
    queryKey: ["bolsao"],
    refetchInterval: 20_000,
    queryFn: async () => (await api.get<Bolsao>("/bolsao")).data,
  });
  const pegar = useMutation({
    mutationFn: async (id: string) => (await api.post<{ leadId: string }>(`/bolsao/pegar/${id}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bolsao"] });
      qc.invalidateQueries({ queryKey: ["kanban"] });
      qc.invalidateQueries({ queryKey: ["leads"] });
    },
  });
  const moverAgora = useMutation({
    mutationFn: async () => (await api.post<{ movidos: number }>("/bolsao/mover-agora")).data,
    onSuccess: (r) => {
      setMsg(`✅ ${r.movidos} lead(s) parados foram pro Bolsão agora.`);
      qc.invalidateQueries({ queryKey: ["bolsao"] });
    },
  });

  const leads = (data?.leads ?? []).filter((l) => !pegos.includes(l.id));
  // Total real no Bolsão (a lista vem com no máx. 300), já descontando o que acabei de pegar.
  const total = Math.max(0, (data?.total ?? data?.leads.length ?? 0) - ((data?.leads.length ?? 0) - leads.length));

  const handlePegar = async (id: string) => {
    setMsg("");
    try {
      await pegar.mutateAsync(id);
      setPegos((p) => [...p, id]);
      setMsg("🎯 Lead é seu! Ele entrou em Primeiro Contato.");
      router.push(`/whatsapp?lead=${id}`);
    } catch (err) {
      setMsg(getApiErrorMessage(err, "Não deu pra pegar esse lead."));
    }
  };

  return (
    <div>
      <Header title="Bolsão" subtitle="Leads parados que qualquer corretor pode pegar" />
      <div className="p-4 lg:p-6 max-w-5xl mx-auto">
        <p className="text-sm mb-4" style={{ color: "var(--muted-foreground)" }}>
          Lead da SWAT, da fila normal e de anúncio (Facebook e Google Ads) cai aqui sozinho quando o relógio da etapa zera: <b>Primeiro Contato 48h</b>, <b>Em Atendimento 72h</b>, <b>Agendamento 7 dias</b>, <b>Visita realizada 15 dias</b>, <b>Documentação 18 dias</b>, <b>Pasta, Aprovação e Reprovação 30 dias</b>. <b>Todos os corretores do K1 podem pegar</b>: o primeiro que clicar leva, e o lead entra em Primeiro Contato com você.
        </p>

        {isDiretor && (
          <button
            onClick={() => moverAgora.mutate()}
            disabled={moverAgora.isPending}
            className="mb-4 text-xs px-3 py-1.5 rounded-lg border disabled:opacity-60"
            style={{ borderColor: "var(--border)", color: "var(--foreground)" }}
            title="Normalmente roda sozinho de hora em hora"
          >
            {moverAgora.isPending ? "…" : "⏱️ Conferir parados agora"}
          </button>
        )}
        {msg && <p className="text-sm mb-3" style={{ color: "var(--foreground)" }}>{msg}</p>}

        {/* Quantidade de leads no Bolsão: só o Diretor vê (Rodrigo 28/11). */}
        {!isLoading && <BolsaTransbordando qtd={total} mostrarNumero={isDiretor} />}
        {!isLoading && (
          <p className="text-center text-sm font-semibold mb-5" style={{ color: leads.length ? "#f87171" : "var(--muted-foreground)" }}>
            {total
              ? isDiretor
                ? `${total} ${total === 1 ? "lead transbordou" : "leads transbordaram"} — o primeiro corretor que pegar leva.`
                : "Tem lead no Bolsão — o primeiro corretor que pegar leva."
              : "Bolsão fechado: nenhum lead parado agora. Quando o relógio de um lead da SWAT, da fila ou de anúncio zerar, ele cai aqui."}
          </p>
        )}

        {isLoading ? (
          <Loader2 className="animate-spin" />
        ) : leads.length === 0 ? null : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {leads.map((l) => (
              <div key={l.id} className="p-4 rounded-2xl border flex flex-col" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
                {/* Corretor vê só o empreendimento (Rodrigo 22/12); Diretor vê tudo. */}
                {isDiretor && <div className="font-semibold" style={{ color: "var(--foreground)" }}>{l.name}</div>}
                <div className={isDiretor ? "text-sm" : "font-semibold"} style={{ color: isDiretor ? "var(--muted-foreground)" : "var(--foreground)" }}>
                  {l.empreendimento ? `🏢 ${l.empreendimento}` : "Empreendimento não informado"}
                </div>
                {isDiretor && (
                  <div className="text-xs mt-1" style={{ color: "var(--muted-foreground)" }}>
                    {[l.campanha || l.origem, `no Bolsão ${tempo(l.desde)}`, l.phone].filter(Boolean).join(" · ")}
                  </div>
                )}
                {l.responsavel && (
                  <div className="text-xs mt-1 font-medium" style={{ color: "var(--primary)" }}>
                    👤 Corretor: {l.responsavel}
                  </div>
                )}
                {data?.podePegar && (
                  <button
                    onClick={() => handlePegar(l.id)}
                    disabled={pegar.isPending}
                    className="mt-3 w-full px-3 py-2.5 rounded-xl text-sm font-bold disabled:opacity-50"
                    style={{ background: "var(--primary)", color: "#0a0a0a" }}
                  >
                    🎯 Pegar lead
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {isDiretor && data?.pegaramHoje && (
          <div className="p-4 rounded-2xl border" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
            <div className="font-semibold" style={{ color: "var(--foreground)" }}>Quem pegou do Bolsão hoje</div>
            <div className="text-xs mb-3" style={{ color: "var(--muted-foreground)" }}>
              Cada corretor pega até {data.limiteDia ?? 20} leads por dia. Só você vê este quadro.
            </div>
            {data.pegaramHoje.length === 0 ? (
              <div className="text-sm" style={{ color: "var(--muted-foreground)" }}>Ninguém pegou lead do Bolsão hoje.</div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {data.pegaramHoje.map((p) => {
                  const lim = data.limiteDia ?? 20;
                  return (
                    <div key={p.nome} className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2" style={{ borderColor: "var(--border)" }}>
                      <span className="text-sm truncate" style={{ color: "var(--foreground)" }}>{p.nome}</span>
                      <b className="text-sm shrink-0" style={{ color: p.total >= lim ? "#ef4444" : "var(--primary)" }}>
                        {p.total}/{lim}
                      </b>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {isDiretor && <BloqueioBolsao />}
      </div>
    </div>
  );
}

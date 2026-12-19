"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, RefreshCw, X } from "lucide-react";
import { api } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { Header } from "@/components/layout/header";

type Painel = {
  enviados: number;
  faltam: number;
  rodando: boolean;
  motivoParada: string | null;
  eventos?: { abriu: number; video: number; vitrine: number; whats: number; clicaram: number };
  inicio: string | null;
  ultimo: string | null;
  vieram: number;
  responderam?: number;
  descadastros: number;
  etapas: { etapa: string; n: number }[];
  leads: { id: string; nome: string; etapa: string; vieramEm: string; corretor: string | null; comIa: boolean }[];
  interessados?: Pessoa[];
  sairam?: Pessoa[];
  resend: Record<string, number> | null;
};

type Pessoa = { id: string; nome: string; telefone: string | null; etapa: string; corretor: string | null; tipos?: string[]; ultimo: string; clicou?: boolean };
const TIPO: Record<string, string> = { video: "▶ vídeo", vitrine: "vitrine", whats: "WhatsApp", form: "formulário" };

const ETAPA: Record<string, string> = {
  novo_lead: "Novo Lead",
  primeiro_contato: "Primeiro Contato",
  em_atendimento: "Em Atendimento",
  agendamento: "Agendamento",
  visita_realizada: "Visita Realizada",
  documentacao: "Documentação",
  subida_pasta: "Subida de Pasta",
  aprovacao: "Aprovação",
  venda_ganha: "Venda Ganha",
  venda_perdida: "Venda Perdida",
};
const quando = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

/** Painel da campanha de e-mail Barra Olímpica (10/12) — só o Diretor. */
export default function CampanhaPage() {
  const isDiretor = getStoredUser()?.role === "diretor";
  const { data: p, isLoading } = useQuery({
    queryKey: ["campanha-painel"],
    queryFn: async () => (await api.get<Painel>("/campanha/barra-olimpica/painel")).data,
    refetchInterval: 30_000,
    enabled: isDiretor,
  });
  const qc = useQueryClient();
  const [puxando, setPuxando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [gaveta, setGaveta] = useState(false);
  // Caixa clicada → painel do lado com os clientes daquele número (19/12).
  const [lado, setLado] = useState<{ titulo: string; lista: Pessoa[] } | null>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setLado(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const atualizar = async () => {
    setPuxando(true);
    setAviso("");
    try {
      const { data } = await api.post<Painel & { marcados: number }>("/campanha/barra-olimpica/atualizar");
      qc.setQueryData(["campanha-painel"], data);
      setAviso(
        `Atualizado às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` +
          (data.marcados ? ` · ${data.marcados} lead(s) novo(s) achado(s) nas conversas` : " · nada novo nas conversas")
      );
    } catch {
      setAviso("Não consegui atualizar agora. Tente de novo.");
    } finally {
      setPuxando(false);
    }
  };
  if (!isDiretor)
    return (
      <div>
        <Header title="Campanha e-mail" />
        <p className="p-4 lg:p-6 text-sm" style={{ color: "var(--muted-foreground)" }}>Só o Diretor vê esta tela.</p>
      </div>
    );
  if (isLoading || !p)
    return (
      <div>
        <Header title="Campanha e-mail" subtitle="Barra Olímpica · só o Diretor vê" />
        <Loader2 className="m-6 animate-spin" style={{ color: "var(--primary)" }} />
      </div>
    );

  const total = p.enviados + p.faltam;
  const pct = total ? Math.round((p.enviados / total) * 100) : 0;
  const r = p.resend;
  const ev = p.eventos ?? { abriu: 0, video: 0, vitrine: 0, whats: 0, clicaram: 0 };
  const card = { background: "var(--card)", borderColor: "var(--border)" };
  const quem = (f: (l: Pessoa) => boolean) => (p.interessados ?? []).filter(f);
  const Num = ({ v, label, cor, lista }: { v: number | string; label: string; cor?: string; lista?: Pessoa[] }) => {
    const corpo = (
      <>
        <div className="text-2xl font-bold" style={{ color: cor ?? "var(--foreground)" }}>{v}</div>
        <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>{label}</div>
      </>
    );
    if (!lista) return <div className="rounded-xl border p-4 text-center" style={card}>{corpo}</div>;
    return (
      <button
        type="button"
        onClick={() => setLado({ titulo: label, lista })}
        title="Ver os clientes"
        className="rounded-xl border p-4 text-center hover:brightness-125 focus-visible:outline focus-visible:outline-2"
        style={{ ...card, borderColor: lado?.titulo === label ? "#facc15" : card.borderColor }}
      >
        {corpo}
      </button>
    );
  };

  return (
    <div>
      <Header title="Campanha e-mail" subtitle="Barra Olímpica · só o Diretor vê" />
      <div className="p-4 lg:p-6 space-y-5 max-w-5xl mx-auto">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
              Atualiza sozinho a cada 30 segundos.{aviso ? ` ${aviso}` : ""}
            </p>
          </div>
          <button
            onClick={atualizar}
            disabled={puxando}
            className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60"
            style={{ background: "#facc15", color: "#0a0a0a" }}
          >
            <RefreshCw className={`w-4 h-4 ${puxando ? "animate-spin" : ""}`} /> {puxando ? "Puxando…" : "Atualizar"}
          </button>
        </div>

        {/* O número que importa: quantos leads vieram do e-mail. */}
        <div className="rounded-2xl border p-5 flex flex-wrap items-center gap-6" style={{ ...card, borderColor: "#facc15" }}>
          <div>
            <div className="text-5xl font-bold" style={{ color: "#facc15" }}>{p.vieram}</div>
            <div className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>leads vieram do e-mail</div>
            <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>chamaram no WhatsApp pelo botão do e-mail</div>
          </div>
          <div className="text-sm" style={{ color: "var(--muted-foreground)" }}>
            Taxa de resposta: <b style={{ color: "var(--foreground)" }}>{p.enviados ? ((p.vieram / p.enviados) * 100).toFixed(1) : "0"}%</b> dos e-mails enviados
            <br />
            Mandaram qualquer mensagem no WhatsApp depois do e-mail: <b style={{ color: "var(--foreground)" }}>{p.responderam ?? 0}</b>
            <span className="text-xs"> (conta só os {Math.max(p.enviados - 200, 0)} com registro de envio)</span>
          </div>
        </div>

        <div className="rounded-2xl border p-4" style={card}>
          <div className="flex justify-between text-sm mb-2" style={{ color: "var(--foreground)" }}>
            <span>Envio {p.rodando ? "em andamento…" : p.faltam ? "parado" : "concluído ✅"}</span>
            <span>{p.enviados.toLocaleString("pt-BR")} de {total.toLocaleString("pt-BR")} ({pct}%)</span>
          </div>
          <div className="h-3 rounded-full overflow-hidden" style={{ background: "var(--secondary)" }}>
            <div className="h-full" style={{ width: `${pct}%`, background: "#facc15" }} />
          </div>
          <div className="text-xs mt-2" style={{ color: "var(--muted-foreground)" }}>
            Início {quando(p.inicio)} · último lote {quando(p.ultimo)}{p.faltam && !p.rodando ? ` · faltam ${p.faltam.toLocaleString("pt-BR")}` : ""}
          </div>
          {p.faltam > 0 && !p.rodando && (
            <div className="text-sm mt-2" style={{ color: "#f59e0b" }}>
              ⏸ Parado{p.motivoParada ? `: ${p.motivoParada}` : ""} Retoma sozinho todo dia às 9h (no plano grátis do Resend, ~100 por dia). Quem já recebeu não recebe de novo.
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Num v={p.enviados.toLocaleString("pt-BR")} label="E-mails enviados" />
          <Num v={ev.abriu} label="Abriram o e-mail" cor="#22c55e" lista={quem((l) => !!l.tipos?.includes("abriu"))} />
          <Num v={ev.clicaram} label="Clicaram em algo" cor="#38bdf8" lista={quem((l) => !!l.clicou)} />
          <Num v={p.descadastros} label="Pediram pra sair" cor="#f59e0b" lista={p.sairam ?? []} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Num v={ev.video} label="▶ Assistiram ao vídeo" lista={quem((l) => !!l.tipos?.includes("video"))} />
          <Num v={ev.vitrine} label="Abriram a vitrine" lista={quem((l) => !!l.tipos?.includes("vitrine"))} />
          <Num v={ev.whats} label="Clicaram no WhatsApp" lista={quem((l) => !!l.tipos?.includes("whats"))} />
        </div>

        {/* Painel do lado: clientes da caixa clicada. Esc ou clique fora fecha. */}
        {lado && (
          <div className="fixed inset-0 z-50 flex justify-end" style={{ background: "rgba(0,0,0,.5)" }} onClick={() => setLado(null)}>
            <aside
              role="dialog"
              aria-label={lado.titulo}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full max-w-md overflow-y-auto border-l p-5"
              style={{ background: "var(--card)", borderColor: "var(--border)" }}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <div className="font-semibold" style={{ color: "var(--foreground)" }}>{lado.titulo}</div>
                  <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                    {lado.lista.length} cliente(s) · clique no nome para abrir a conversa
                  </div>
                </div>
                <button type="button" onClick={() => setLado(null)} aria-label="Fechar" className="p-1 rounded-lg" style={{ color: "var(--muted-foreground)" }}>
                  <X size={20} />
                </button>
              </div>
              {!lado.lista.length ? (
                <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Ninguém por aqui ainda.</p>
              ) : (
                <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                  {lado.lista.map((l) => (
                    <div key={l.id} className="py-3 text-sm space-y-1">
                      <Link href={`/whatsapp?lead=${l.id}`} className="font-semibold hover:underline block" style={{ color: "var(--foreground)" }}>{l.nome}</Link>
                      <div style={{ color: "var(--muted-foreground)" }}>{l.telefone ?? "—"} · {quando(l.ultimo)}</div>
                      <div className="flex flex-wrap gap-x-3 text-xs">
                        <span style={{ color: "var(--muted-foreground)" }}>{ETAPA[l.etapa] ?? l.etapa}</span>
                        <span style={{ color: "#facc15" }}>{l.corretor ?? "sem corretor"}</span>
                        {!!l.tipos?.some((t) => t !== "abriu") && (
                          <span style={{ color: "#38bdf8" }}>{(l.tipos ?? []).filter((t) => t !== "abriu").map((t) => TIPO[t] ?? t).join(" · ")}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          </div>
        )}
        <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
          Aberturas e cliques contam só a partir do 3º lote (os 250 primeiros saíram antes do contador). Abertura é aproximada: quem bloqueia imagens no e-mail não é contado.
          {r ? ` Resend: ${r.delivered ?? 0} entregues, ${(r.bounced ?? 0) + (r.complained ?? 0)} devolvidos/spam.` : ""}
        </p>

        {/* Leads quentes: abriram ou clicaram. Quem clicou vem primeiro. */}
        <div className="rounded-2xl border p-4" style={card}>
          {/* Gaveta: fechada por padrão, abre no clique (mesmo jeito do Dashboard). */}
          <button type="button" onClick={() => setGaveta((v) => !v)} aria-expanded={gaveta} className="w-full flex items-center justify-between gap-3 text-left">
            <div>
              <div className="font-medium" style={{ color: "var(--foreground)" }}>
                🔥 Quem abriu ou clicou ({p.interessados?.length ?? 0})
              </div>
              <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                Leads mais quentes do e-mail: vale o corretor chamar. {gaveta ? "Clique no nome para abrir a conversa." : "Clique para ver a lista."}
              </div>
            </div>
            <span className="flex items-center gap-1 text-sm font-medium" style={{ color: "var(--primary)" }}>
              {gaveta ? "Fechar" : "Abrir"}
              <ChevronDown size={18} style={{ transform: gaveta ? "rotate(180deg)" : "none" }} />
            </span>
          </button>
          {!gaveta ? null : !p.interessados?.length ? (
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Ninguém abriu ainda.</p>
          ) : (
            <div className="divide-y mt-3" style={{ borderColor: "var(--border)" }}>
              {p.interessados.map((l) => (
                <div key={l.id} className="py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <Link href={`/whatsapp?lead=${l.id}`} className="font-semibold hover:underline" style={{ color: "var(--foreground)" }}>{l.nome}</Link>
                  <span style={{ color: "var(--muted-foreground)" }}>{l.telefone ?? "—"}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: l.clicou ? "#38bdf833" : "#22c55e33", color: l.clicou ? "#38bdf8" : "#22c55e" }}>
                    {(l.tipos ?? []).filter((t) => t !== "abriu").map((t) => TIPO[t] ?? t).join(" · ") || "abriu"}
                  </span>
                  <span style={{ color: "var(--muted-foreground)" }}>{quando(l.ultimo)}</span>
                  <span style={{ color: "var(--muted-foreground)" }}>{ETAPA[l.etapa] ?? l.etapa}</span>
                  <span style={{ color: "#facc15" }}>{l.corretor ?? "sem corretor"}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border p-4" style={card}>
          <div className="font-medium mb-3" style={{ color: "var(--foreground)" }}>Onde estão os leads que vieram</div>
          {p.etapas.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Ninguém chamou ainda.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {p.etapas.map((e) => (
                <span key={e.etapa} className="text-sm px-3 py-1 rounded-full border" style={{ borderColor: "var(--border)", color: "var(--foreground)" }}>
                  {ETAPA[e.etapa] ?? e.etapa}: <b>{e.n}</b>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border p-4" style={card}>
          <div className="font-medium mb-3" style={{ color: "var(--foreground)" }}>Leads que vieram do e-mail ({p.leads.length})</div>
          {p.leads.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Quando alguém chamar pelo botão do e-mail, aparece aqui.</p>
          ) : (
            <div className="divide-y" style={{ borderColor: "var(--border)" }}>
              {p.leads.map((l) => (
                <div key={l.id} className="py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <Link href={`/whatsapp?lead=${l.id}`} className="font-semibold hover:underline" style={{ color: "var(--foreground)" }}>{l.nome}</Link>
                  <span style={{ color: "var(--muted-foreground)" }}>{quando(l.vieramEm)}</span>
                  <span style={{ color: "var(--muted-foreground)" }}>{ETAPA[l.etapa] ?? l.etapa}</span>
                  <span style={{ color: l.comIa ? "#38bdf8" : "#facc15" }}>{l.comIa ? "🤖 com a IA" : l.corretor ?? "sem corretor"}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

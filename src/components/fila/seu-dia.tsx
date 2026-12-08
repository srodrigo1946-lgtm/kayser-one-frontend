"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { getStoredUser } from "@/lib/auth";
import { useMeuDia, ha } from "@/hooks/use-gestao";

const CHAVE = "k1-seu-dia";
const hoje = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

/**
 * "Seu dia" (08/12): ao abrir o K1 (1x por dia), mostra quem responder agora, follow-ups
 * vencidos e visitas de hoje, em ordem de urgência. Só aparece se tiver alguma coisa.
 */
export function SeuDia() {
  const ehDiretor = getStoredUser()?.role === "diretor";
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    if (!ehDiretor && localStorage.getItem(CHAVE) !== hoje()) setAberto(true);
  }, [ehDiretor]);
  const { data } = useMeuDia(aberto);

  const fechar = () => {
    localStorage.setItem(CHAVE, hoje());
    setAberto(false);
  };

  const vazio = data && !data.responder.length && !data.followupsTotal && !data.visitas.length;
  useEffect(() => {
    if (vazio) setAberto(false); // nada pra fazer: não abre (confere de novo na próxima vez que abrir o K1)
  }, [vazio]);

  if (!aberto || !data || vazio) return null;
  const linha = "flex items-baseline gap-2 py-1.5 hover:opacity-80";
  const fraco = { color: "var(--muted-foreground)" };
  return (
    <div className="fixed inset-0 z-[9996] flex items-center justify-center p-4 bg-black/60" onClick={fechar}>
      <div
        role="dialog"
        aria-label="Seu dia"
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border p-5"
        style={{ background: "var(--card)", borderColor: "var(--border)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-3">
          <div>
            <h2 className="text-lg font-bold" style={{ color: "var(--foreground)" }}>☀️ Seu dia</h2>
            <p className="text-xs" style={fraco}>Na ordem do que é mais urgente.</p>
          </div>
          <button onClick={fechar} aria-label="Fechar" style={fraco}><X className="w-5 h-5" /></button>
        </div>

        {data.responder.length > 0 && (
          <section className="mb-4">
            <h3 className="font-semibold mb-1" style={{ color: "#f87171" }}>💬 Responder agora ({data.responder.length})</h3>
            {data.responder.slice(0, 10).map((r) => (
              <Link key={r.id} href={`/whatsapp?lead=${r.id}`} onClick={fechar} className={linha}>
                <span className="font-medium" style={{ color: "var(--foreground)" }}>{r.nome}</span>
                <span className="text-xs truncate" style={fraco}>esperando {ha(r.desde)}{r.texto ? ` · "${r.texto}"` : ""}</span>
              </Link>
            ))}
          </section>
        )}

        {data.visitas.length > 0 && (
          <section className="mb-4">
            <h3 className="font-semibold mb-1" style={{ color: "var(--foreground)" }}>📅 Visitas e compromissos de hoje ({data.visitas.length})</h3>
            {data.visitas.map((v) => (
              <Link key={v.id} href={v.leadId ? `/whatsapp?lead=${v.leadId}` : "/agenda"} onClick={fechar} className={linha}>
                <span className="font-bold" style={{ color: "#facc15" }}>{hora(v.scheduledAt)}</span>
                <span style={{ color: "var(--foreground)" }}>{v.lead || v.title}</span>
                {v.location && <span className="text-xs truncate" style={fraco}>{v.location}</span>}
              </Link>
            ))}
          </section>
        )}

        {data.followupsTotal > 0 && (
          <section className="mb-4">
            <h3 className="font-semibold mb-1" style={{ color: "var(--foreground)" }}>🔁 Follow-up vencido ({data.followupsTotal})</h3>
            {data.followups.map((f) => (
              <Link key={f.id} href={`/whatsapp?lead=${f.id}`} onClick={fechar} className={linha}>
                <span style={{ color: "var(--foreground)" }}>{f.nome}</span>
                <span className="text-xs" style={fraco}>último contato {ha(f.lastContactAt)}</span>
              </Link>
            ))}
            {data.followupsTotal > data.followups.length && (
              <div className="text-xs" style={fraco}>e mais {data.followupsTotal - data.followups.length} no Kanban</div>
            )}
          </section>
        )}

        <button onClick={fechar} className="w-full py-2 rounded-xl font-bold" style={{ background: "#facc15", color: "#0a0a0a" }}>
          Começar o dia
        </button>
      </div>
    </div>
  );
}

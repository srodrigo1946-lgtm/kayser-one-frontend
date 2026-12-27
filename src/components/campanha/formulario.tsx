"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, MessageCircle } from "lucide-react";
import { api, TOKEN_KEY } from "@/lib/api";

/** Formulário público das campanhas (e-mail 10/12, SMS de Ano Novo 27/12): cai no K1. */
export function FormularioCampanha({ titulo, texto, canal }: { titulo: string; texto: string; canal?: "sms" }) {
  const [leadId, setLeadId] = useState("");
  const [f, setF] = useState({ nome: "", telefone: "", bairro: "Barra Olímpica", renda: "" });
  const [enviando, setEnviando] = useState(false);
  const [ok, setOk] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    setLeadId(new URLSearchParams(window.location.search).get("l") || "");
    // Conta 1 abertura por aparelho; quem está logado no K1 é da equipe e não conta.
    if (canal !== "sms") return;
    try {
      if (localStorage.getItem(TOKEN_KEY)) return;
      const aparelho = localStorage.getItem("campanha:aparelho") || crypto.randomUUID();
      localStorage.setItem("campanha:aparelho", aparelho);
      api.post("/campanha/sms/abriu", { aparelho }).catch(() => undefined);
    } catch {
      /* navegador sem armazenamento: só não conta */
    }
  }, [canal]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro("");
    if (f.nome.trim().length < 2 || f.telefone.replace(/\D/g, "").length < 10) {
      setErro("Preencha seu nome e o telefone com DDD.");
      return;
    }
    setEnviando(true);
    try {
      await api.post("/campanha/formulario", { ...f, ...(leadId ? { leadId } : {}), ...(canal ? { canal } : {}) });
      setOk(true);
    } catch {
      setErro("Não consegui enviar agora. Tente de novo em instantes.");
    } finally {
      setEnviando(false);
    }
  };

  const campo = "w-full rounded-lg border px-4 py-3 text-base outline-none focus:border-yellow-400";
  const estilo = { background: "#111", borderColor: "#333", color: "#fff" };

  return (
    <main className="min-h-screen flex items-center justify-center p-4" style={{ background: "#0a0a0a", color: "#fff" }}>
      <div className="w-full max-w-md rounded-2xl border p-6" style={{ background: "#141414", borderColor: "#facc15" }}>
        <p className="text-xs tracking-widest" style={{ color: "#facc15" }}>RODRIGO KAYSER · IMÓVEIS</p>
        {ok ? (
          <div className="text-center py-8 space-y-3">
            <CheckCircle2 className="w-14 h-14 mx-auto" style={{ color: "#22c55e" }} />
            <h1 className="text-xl font-bold">Recebemos seus dados!</h1>
            <p className="text-sm" style={{ color: "#bbb" }}>Um corretor vai falar com você pelo WhatsApp em breve.</p>
          </div>
        ) : (
          <form onSubmit={enviar} className="space-y-4 mt-3">
            <h1 className="text-xl font-bold leading-snug">{titulo}</h1>
            <p className="text-sm" style={{ color: "#bbb" }}>{texto}</p>
            <input className={campo} style={estilo} placeholder="Seu nome" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} maxLength={120} autoComplete="name" />
            <input className={campo} style={estilo} placeholder="WhatsApp com DDD" value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} maxLength={30} inputMode="tel" autoComplete="tel" />
            <input className={campo} style={estilo} placeholder="Bairro de interesse" value={f.bairro} onChange={(e) => setF({ ...f, bairro: e.target.value })} maxLength={120} />
            <input className={campo} style={estilo} placeholder="Renda bruta familiar (ex.: 8.000)" value={f.renda} onChange={(e) => setF({ ...f, renda: e.target.value })} maxLength={60} inputMode="decimal" />
            {erro && <p className="text-sm" style={{ color: "#f87171" }}>{erro}</p>}
            <button type="submit" disabled={enviando} className="w-full rounded-lg py-3 font-bold flex items-center justify-center gap-2 disabled:opacity-60" style={{ background: "#facc15", color: "#0a0a0a" }}>
              {enviando && <Loader2 className="w-4 h-4 animate-spin" />} Quero receber as opções
            </button>
            <p className="text-xs text-center" style={{ color: "#777" }}>Seus dados são usados só para o atendimento. CRECI 81540.</p>
          </form>
        )}
        {canal === "sms" && (
          <a
            href={"https://wa.me/5521997693841?text=" + encodeURIComponent("Olá! Ano novo, apê novo: quero ver as opções na Barra Olímpica.")}
            className="mt-4 w-full rounded-lg border py-3 px-4 flex items-center justify-center gap-3"
            style={{ borderColor: "#22c55e", color: "#fff" }}
          >
            <MessageCircle className="w-6 h-6 shrink-0" style={{ color: "#22c55e" }} />
            <span className="text-left leading-tight">
              <span className="block text-xs" style={{ color: "#bbb" }}>Prefere falar agora? Chame no WhatsApp</span>
              <span className="block text-xl font-bold">(21) 99769-3841</span>
            </span>
          </a>
        )}
      </div>
    </main>
  );
}

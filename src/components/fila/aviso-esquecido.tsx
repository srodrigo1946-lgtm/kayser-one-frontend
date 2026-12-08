"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertTriangle, X } from "lucide-react";
import { getStoredUser } from "@/lib/auth";
import { useEquipeHoje, UM_DIA, GESTORES, type LeadEsperando } from "@/hooks/use-gestao";
import { somLigado, tocarBip } from "@/hooks/use-new-lead-alert";

const CHAVE = "k1-esquecidos-vistos";

/**
 * Gestor: avisa quando um lead do time fica 24 h sem resposta (cliente falou por último),
 * com botão pra transferir na tela Minha equipe hoje (08/12). Cada lead avisa uma vez.
 */
export function AvisoEsquecido() {
  const router = useRouter();
  const pathname = usePathname();
  const gestor = GESTORES.includes(getStoredUser()?.role ?? "");
  const { data } = useEquipeHoje(gestor, 5 * 60_000);
  const [novos, setNovos] = useState<LeadEsperando[]>([]);

  useEffect(() => {
    if (!data) return;
    const esquecidos = data.esperando.filter((e) => Date.now() - new Date(e.desde).getTime() >= UM_DIA);
    let vistos: string[] = [];
    try {
      vistos = JSON.parse(localStorage.getItem(CHAVE) || "[]");
    } catch {
      vistos = [];
    }
    const lista = esquecidos.filter((e) => !vistos.includes(e.id));
    setNovos(lista);
    if (!lista.length) return;
    if (somLigado()) tocarBip();
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        const n = new Notification(`${lista.length} lead(s) esquecido(s) na equipe`, { body: "Cliente sem resposta há 24 h. Toque para transferir.", icon: "/icons/icon-192.png", tag: "k1-esquecidos" });
        n.onclick = () => {
          window.focus();
          router.push("/equipe");
          n.close();
        };
      }
    } catch {
      /* sem notificação do sistema: fica o aviso na tela */
    }
  }, [data, router]);

  const fechar = () => {
    try {
      const vistos: string[] = JSON.parse(localStorage.getItem(CHAVE) || "[]");
      // Guarda só os últimos 500 pra não crescer pra sempre.
      localStorage.setItem(CHAVE, JSON.stringify([...vistos, ...novos.map((n) => n.id)].slice(-500)));
    } catch {
      /* localStorage indisponível */
    }
    setNovos([]);
  };

  if (!gestor || !novos.length || pathname === "/equipe") return null;
  return (
    <div
      role="alert"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-[9997] rounded-2xl p-4 flex gap-3 items-start"
      style={{ background: "#111827", border: "1px solid #f87171", boxShadow: "0 10px 40px rgba(0,0,0,.5)" }}
    >
      <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "#f87171" }} />
      <div className="flex-1 min-w-0">
        <div className="font-bold text-white">
          {novos.length === 1 ? "1 lead esquecido na equipe" : `${novos.length} leads esquecidos na equipe`}
        </div>
        <div className="text-sm text-gray-300">
          Cliente sem resposta há 24 h ou mais:{" "}
          {novos.slice(0, 3).map((n) => `${n.nome} (${n.responsavel ?? "sem corretor"})`).join(", ")}
          {novos.length > 3 ? ` e mais ${novos.length - 3}` : ""}.
        </div>
        <button
          onClick={() => {
            fechar();
            router.push("/equipe");
          }}
          className="mt-2 px-3 py-1.5 rounded-lg text-sm font-bold"
          style={{ background: "#facc15", color: "#0a0a0a" }}
        >
          Transferir
        </button>
      </div>
      <button onClick={fechar} aria-label="Fechar aviso" className="text-gray-400 hover:text-white">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

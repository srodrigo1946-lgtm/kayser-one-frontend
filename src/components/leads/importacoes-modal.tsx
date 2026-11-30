"use client";

import { useEffect, useState } from "react";
import { X, Trash2, Loader2, FolderOpen } from "lucide-react";
import { api, getApiErrorMessage } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";

type Importacao = { id: string; nome: string; userName: string; total: number; restantes: number; createdAt: string };

/** Planilhas importadas + "Apagar todos desta planilha" (subiu errado). */
export function ImportacoesModal({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const qc = useQueryClient();
  const [lista, setLista] = useState<Importacao[] | null>(null);
  const [erro, setErro] = useState("");
  const [apagando, setApagando] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<Importacao[]>("/leads/import/lista")
      .then((r) => setLista(r.data))
      .catch((err) => setErro(getApiErrorMessage(err, "Não consegui listar as planilhas.")));
  }, []);

  const apagar = async (imp: Importacao) => {
    if (!window.confirm(`Apagar TODOS os ${imp.restantes} lead(s) da planilha "${imp.nome}"? Não dá pra desfazer — mas você pode subir a planilha de novo.`)) return;
    setApagando(imp.id);
    try {
      const { data } = await api.delete<{ removidos: number; mantidos?: number }>(`/leads/import/${imp.id}`);
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["kanban"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      setLista((l) => (data.mantidos ? (l ?? []).map((x) => (x.id === imp.id ? { ...x, restantes: data.mantidos! } : x)) : (l ?? []).filter((x) => x.id !== imp.id)));
      onDone(
        `🗑 Planilha "${imp.nome}": ${data.removidos} lead(s) removido(s).` +
          (data.mantidos ? ` ${data.mantidos} ficaram (já estão com outra pessoa — só o Diretor apaga).` : "")
      );
    } catch (err) {
      setErro(getApiErrorMessage(err, "Falha ao apagar a planilha."));
    } finally {
      setApagando(null);
    }
  };

  // Esqueceu de marcar "Mandar para a fila da minha equipe" ao subir: manda agora.
  const [mandando, setMandando] = useState<string | null>(null);
  const mandarParaFila = async (imp: Importacao) => {
    if (!window.confirm(`Mandar a planilha "${imp.nome}" para a Fila da Equipe de ${imp.userName?.trim() || "quem subiu"}? O K1 vai chamar cada cliente pelo WhatsApp (9h–22h) e quem disser "sim" vai pros corretores do rodízio.`)) return;
    setMandando(imp.id);
    try {
      const { data } = await api.post<{ naFila: number }>(`/leads/import/${imp.id}/fila-equipe`);
      onDone(`📣 Planilha "${imp.nome}": ${data.naFila} lead(s) na Fila da Equipe.`);
    } catch (err) {
      setErro(getApiErrorMessage(err, "Falha ao mandar para a fila."));
    } finally {
      setMandando(null);
    }
  };

  // Planilha do Diretor → Fila SDR (Rodrigo 30/11): leads ainda com o Diretor, em Novo Lead, entram na fila SDR (15 min).
  const isDiretor = getStoredUser()?.role === "diretor";
  const mandarParaSdr = async (imp: Importacao) => {
    if (!window.confirm(`Mandar a planilha "${imp.nome}" para a Fila SDR? Primeiro a IA Kayser chama cada cliente que ainda está com você (25 por hora, 9h–22h); quem disser SIM vai pros SDR de plantão (15 min), quem disser NÃO sai do Kayser.`)) return;
    setMandando(imp.id);
    try {
      const { data } = await api.post<{ naFila: number; marcados?: number }>(`/lead-queue/planilha/${imp.id}/sdr`);
      onDone(`🎧 Planilha "${imp.nome}": ${data.naFila} lead(s) pra IA Kayser chamar — SIM vai pra Fila SDR.${data.marcados && data.marcados > data.naFila ? ` (${data.marcados - data.naFila} já tinham sido chamados antes e não são chamados de novo.)` : ""}`);
    } catch (err) {
      setErro(getApiErrorMessage(err, "Falha ao mandar para a Fila SDR."));
    } finally {
      setMandando(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,.6)" }} onClick={onClose}>
      <div
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border p-5"
        style={{ background: "var(--card)", borderColor: "var(--border)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-1">
          <div className="font-semibold text-lg flex items-center gap-2" style={{ color: "var(--foreground)" }}>
            <FolderOpen size={18} /> Planilhas importadas
          </div>
          <button onClick={onClose} style={{ color: "var(--muted-foreground)" }}><X size={20} /></button>
        </div>
        <p className="text-xs mb-4" style={{ color: "var(--muted-foreground)" }}>
          Subiu a planilha errada? Apague todos os leads dela e suba de novo.
        </p>

        {erro && <p className="text-sm mb-3" style={{ color: "#ef4444" }}>{erro}</p>}
        {!lista && !erro && <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Carregando…</p>}
        {lista && lista.length === 0 && (
          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Nenhuma planilha importada ainda.</p>
        )}

        <div className="space-y-2">
          {(lista ?? []).map((imp) => (
            <div key={imp.id} className="flex items-center gap-3 p-3 rounded-xl border" style={{ borderColor: "var(--border)", background: "var(--secondary)" }}>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate" style={{ color: "var(--foreground)" }}>📄 {imp.nome}</div>
                <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                  {new Date(imp.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {imp.userName || "—"} ·{" "}
                  {imp.restantes} de {imp.total} lead(s) ainda no sistema
                </div>
              </div>
              <button
                onClick={() => mandarParaFila(imp)}
                disabled={!!mandando || imp.restantes === 0}
                className="px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 disabled:opacity-50 flex-shrink-0"
                style={{ background: "rgba(34,197,94,.12)", color: "#22c55e", border: "1px solid rgba(34,197,94,.35)" }}
                title="Mandar para a Fila da Equipe de quem subiu"
              >
                {mandando === imp.id ? <Loader2 size={15} className="animate-spin" /> : "📣"} Fila da equipe
              </button>
              {isDiretor && (
                <button
                  onClick={() => mandarParaSdr(imp)}
                  disabled={!!mandando || imp.restantes === 0}
                  className="px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 disabled:opacity-50 flex-shrink-0"
                  style={{ background: "rgba(56,189,248,.12)", color: "#38bdf8", border: "1px solid rgba(56,189,248,.35)" }}
                  title="Mandar os leads que estão com você para a Fila SDR"
                >
                  🎧 Fila SDR
                </button>
              )}
              <button
                onClick={() => apagar(imp)}
                disabled={!!apagando || imp.restantes === 0}
                className="px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 disabled:opacity-50 flex-shrink-0"
                style={{ background: "rgba(239,68,68,.12)", color: "#ef4444", border: "1px solid rgba(239,68,68,.35)" }}
              >
                {apagando === imp.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                Apagar todos
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

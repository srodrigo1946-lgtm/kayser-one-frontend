"use client";

import { useEffect, useState } from "react";
import { X, Trash2, Loader2, FolderOpen } from "lucide-react";
import { api, getApiErrorMessage } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";

type Importacao = {
  id: string;
  nome: string;
  userName: string;
  total: number;
  restantes: number;
  createdAt: string;
  naEquipe?: number;
  naSdr?: number;
  naSwat?: number;
  podeEquipe?: boolean;
  doDiretor?: boolean;
};
type Destino = "nenhuma" | "equipe" | "sdr" | "swat";
const destinoDe = (i: Importacao): Destino => (i.naSwat ? "swat" : i.naSdr ? "sdr" : i.naEquipe ? "equipe" : "nenhuma");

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
          (data.mantidos ? ` ${data.mantidos} ficaram (já estão com alguém fora do seu time — só o Diretor apaga).` : "")
      );
    } catch (err) {
      setErro(getApiErrorMessage(err, "Falha ao apagar a planilha."));
    } finally {
      setApagando(null);
    }
  };

  // Chave da planilha (Rodrigo 30/11): Nenhuma / Fila da equipe / Fila SDR. Troca só os leads que a IA ainda não chamou.
  const [mandando, setMandando] = useState<string | null>(null);
  const isDiretor = getStoredUser()?.role === "diretor";
  const NOME: Record<Destino, string> = { nenhuma: "nenhuma fila", equipe: "Fila da Equipe", sdr: "Fila SDR", swat: "Fila SWAT" };
  const nomeDe = (imp: Importacao, d: Destino) => (d === "nenhuma" && imp.doDiretor ? "fila normal" : NOME[d]);
  const trocar = async (imp: Importacao, destino: Destino) => {
    if (destino === destinoDe(imp)) return;
    const aviso =
      destino === "nenhuma"
        ? imp.doDiretor
          ? "Os clientes que a IA ainda não chamou voltam pro caminho normal (Corujão / fila de sempre)."
          : "A IA para de chamar os clientes dela que ainda não foram chamados."
        : `A IA Kayser chama cada cliente que ainda não foi chamado (9h–22h); quem disser SIM vai pra ${destino === "equipe" ? "os corretores do rodízio da equipe" : `${NOME[destino]} (15 min)`}, quem disser NÃO sai do Kayser.`;
    if (!window.confirm(`Passar a planilha "${imp.nome}" para ${nomeDe(imp, destino)}? ${aviso}`)) return;
    setMandando(imp.id);
    try {
      const { data } = await api.post<{ naFila: number }>(`/leads/import/${imp.id}/destino`, { destino });
      setLista((l) =>
        (l ?? []).map((x) =>
          x.id === imp.id
            ? {
                ...x,
                naEquipe: destino === "equipe" ? data.naFila : 0,
                naSdr: destino === "sdr" ? data.naFila : 0,
                naSwat: destino === "swat" ? data.naFila : 0,
              }
            : x
        )
      );
      onDone(
        destino === "nenhuma"
          ? `Planilha "${imp.nome}": ${imp.doDiretor ? "de volta pra fila normal" : "fora das filas"}.`
          : `Planilha "${imp.nome}": ${data.naFila} lead(s) pra IA chamar — SIM vai pra ${NOME[destino]}.`
      );
    } catch (err) {
      setErro(getApiErrorMessage(err, "Não consegui trocar a fila da planilha."));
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
          A chave mostra em qual fila cada planilha está — clique em outra pra trocar (vale pros clientes que a IA ainda não
          chamou). Subiu a planilha errada? Apague todos os leads dela e suba de novo.
        </p>

        {erro && <p className="text-sm mb-3" style={{ color: "#ef4444" }}>{erro}</p>}
        {!lista && !erro && <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Carregando…</p>}
        {lista && lista.length === 0 && (
          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Nenhuma planilha importada ainda.</p>
        )}

        <div className="space-y-2">
          {(lista ?? []).map((imp) => (
            <div key={imp.id} className="flex flex-wrap items-center gap-3 p-3 rounded-xl border" style={{ borderColor: "var(--border)", background: "var(--secondary)" }}>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate" style={{ color: "var(--foreground)" }}>📄 {imp.nome}</div>
                <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                  {new Date(imp.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {imp.userName || "—"} ·{" "}
                  {imp.restantes} de {imp.total} lead(s) ainda no sistema
                </div>
              </div>
              {/* Chave: em qual fila a planilha está (a acesa) — clicar em outra troca */}
              <div
                role="radiogroup"
                aria-label={`Fila da planilha ${imp.nome}`}
                className="flex rounded-xl border overflow-hidden flex-shrink-0"
                style={{ borderColor: "var(--border)" }}
              >
                {(
                  [
                    ["nenhuma", imp.doDiretor ? "Fila normal" : "Nenhuma", "var(--foreground)"],
                    ...(imp.podeEquipe ? [["equipe", "📣 Equipe", "#22c55e"]] : []),
                    ...(isDiretor && imp.doDiretor
                      ? [
                          ["sdr", "🎧 SDR", "#38bdf8"],
                          ["swat", "🛡 SWAT", "#facc15"],
                        ]
                      : []),
                  ] as [Destino, string, string][]
                ).map(([d, rotulo, cor]) => {
                  const ativo = destinoDe(imp) === d;
                  return (
                    <button
                      key={d}
                      role="radio"
                      aria-checked={ativo}
                      onClick={() => trocar(imp, d)}
                      disabled={!!mandando || imp.restantes === 0}
                      className="px-3 py-2 text-sm font-medium disabled:opacity-50"
                      style={ativo ? { background: `color-mix(in srgb, ${cor} 22%, transparent)`, color: cor } : { color: "var(--muted-foreground)" }}
                      title={`Passar pra ${nomeDe(imp, d)}`}
                    >
                      {mandando === imp.id && !ativo ? <Loader2 size={14} className="animate-spin inline" /> : rotulo}
                    </button>
                  );
                })}
              </div>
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

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileText, Image as ImageIcon, Download, Loader2, Upload, X, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api, getApiErrorMessage } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { usePastaCliente, abrirDocumento, TIPOS_DOC, equipeDoCliente } from "@/hooks/use-documentos";

/**
 * Pasta do cliente dentro da conversa (08/12): ver os documentos e enviar arquivo
 * (botão ou arrastar pra dentro da gaveta). Não manda nada pro cliente — é só a pasta.
 */
export function PastaClienteGaveta({ leadId, onClose }: { leadId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: pasta, isLoading } = usePastaCliente(leadId);
  const [tipo, setTipo] = useState("outro");
  const [msg, setMsg] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const arquivoRef = useRef<HTMLInputElement>(null);

  // A gaveta cobria o lado direito da conversa (fotos ficavam escondidas atrás dela e não dava
  // pra arrastar). Com ela aberta, a página encolhe pra caber as duas lado a lado (no celular não).
  useEffect(() => {
    if (window.innerWidth < 768) return;
    const raiz = document.documentElement;
    raiz.style.paddingRight = "28rem";
    return () => {
      raiz.style.paddingRight = "";
    };
  }, []);

  // Só o Diretor exclui (o backend também só deixa o Diretor).
  const isDiretor = getStoredUser()?.role === "diretor";
  const excluir = async (docId: string, tipo: string) => {
    if (!window.confirm(`Excluir "${tipo}" da pasta? Não dá pra desfazer.`)) return;
    try {
      await api.delete(`/documents/file/${docId}`);
      setMsg(`🗑️ ${tipo} excluído.`);
      qc.invalidateQueries({ queryKey: ["doc-pasta", leadId] });
      qc.invalidateQueries({ queryKey: ["doc-pastas"] });
    } catch (err) {
      setMsg(getApiErrorMessage(err, "Não consegui excluir."));
    }
  };

  // Foto/PDF arrastado da própria conversa (bolha do cliente) → pasta (08/12).
  const salvarDaConversa = async (messageId: string) => {
    setEnviando(true);
    setMsg("");
    try {
      await api.post(`/documents/da-mensagem/${messageId}`, { tipo });
      setMsg("✅ Documento da conversa salvo na pasta.");
      qc.invalidateQueries({ queryKey: ["doc-pasta", leadId] });
      qc.invalidateQueries({ queryKey: ["doc-pastas"] });
    } catch (err) {
      setMsg(getApiErrorMessage(err, "Não consegui salvar esse arquivo da conversa."));
    } finally {
      setEnviando(false);
    }
  };

  const enviar = async (files: FileList | File[]) => {
    const lista = Array.from(files);
    if (!lista.length) return;
    setEnviando(true);
    setMsg("");
    let ok = 0;
    for (const file of lista) {
      try {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("tipo", tipo);
        await api.post(`/documents/lead/${leadId}/upload`, fd);
        ok++;
      } catch (err) {
        setMsg(`${file.name}: ${getApiErrorMessage(err, "não consegui enviar")}`);
      }
    }
    if (ok) setMsg(`✅ ${ok} arquivo(s) salvo(s) na pasta.`);
    setEnviando(false);
    if (arquivoRef.current) arquivoRef.current.value = "";
    qc.invalidateQueries({ queryKey: ["doc-pasta", leadId] });
    qc.invalidateQueries({ queryKey: ["doc-pastas"] });
  };

  const fraco = { color: "var(--muted-foreground)" };
  return (
    // Sem fundo escuro: a conversa fica livre pra arrastar a foto/PDF do cliente pra cá.
    <aside
        className="fixed top-0 right-0 z-50 w-full max-w-md h-full overflow-y-auto border-l p-4 flex flex-col shadow-2xl"
        // --card é translúcido: fundo sólido pra conversa não aparecer por trás.
        style={{ background: "var(--background)", borderColor: arrastando ? "#facc15" : "var(--border)" }}
        onDragOver={(e) => {
          e.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastando(false);
          const msgId = e.dataTransfer.getData("application/x-k1-mensagem");
          if (msgId) salvarDaConversa(msgId);
          else enviar(e.dataTransfer.files);
        }}
      >
        <div className="flex items-start gap-2 mb-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold truncate" style={{ color: "var(--foreground)" }}>📁 {pasta?.nome ?? "Pasta do cliente"}</h2>
            {pasta && <div className="text-xs font-semibold" style={{ color: "#facc15" }}>{equipeDoCliente(pasta)}</div>}
          </div>
          <button onClick={onClose} aria-label="Fechar pasta" style={fraco}><X className="w-5 h-5" /></button>
        </div>

        <div
          className="rounded-xl border-2 border-dashed p-4 text-center mb-3"
          style={{ borderColor: arrastando ? "#facc15" : "var(--border)" }}
        >
          <p className="text-sm mb-2" style={{ color: "var(--foreground)" }}>
            {arrastando ? "Solte aqui para salvar na pasta" : "Arraste aqui a foto/PDF da conversa (ou do computador), ou clique em Enviar arquivo"}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
              className="rounded-lg border px-2 py-1 text-sm"
              style={{ background: "var(--background)", borderColor: "var(--border)", color: "var(--foreground)" }}
              aria-label="Tipo do documento"
            >
              {TIPOS_DOC.map((t) => (
                <option key={t.key} value={t.key}>{t.label}</option>
              ))}
            </select>
            <input ref={arquivoRef} type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => e.target.files && enviar(e.target.files)} />
            <button
              onClick={() => arquivoRef.current?.click()}
              disabled={enviando}
              className="flex items-center gap-1 text-sm font-bold px-3 py-1.5 rounded-lg disabled:opacity-60"
              style={{ background: "#facc15", color: "#0a0a0a" }}
            >
              {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Enviar arquivo
            </button>
          </div>
          <p className="text-[11px] mt-2" style={fraco}>Fica só na pasta do cliente — não é enviado no WhatsApp.</p>
        </div>
        {msg && <p className="text-sm mb-2" style={{ color: "var(--foreground)" }}>{msg}</p>}

        {isLoading ? (
          <Loader2 className="animate-spin" />
        ) : !pasta?.arquivos.length ? (
          <p className="text-sm" style={fraco}>Pasta vazia por enquanto.</p>
        ) : (
          <div className="divide-y flex-1" style={{ borderColor: "var(--border)" }}>
            {pasta.arquivos.map((a) => (
              <div key={a.id} className="py-2 flex items-center gap-2">
                {(a.contentType || "").startsWith("image/") ? <ImageIcon className="w-4 h-4 shrink-0" style={fraco} /> : <FileText className="w-4 h-4 shrink-0" style={fraco} />}
                <button onClick={() => abrirDocumento(a.id)} className="flex-1 min-w-0 text-left hover:underline">
                  <span className="block text-sm font-medium" style={{ color: "var(--foreground)" }}>{a.tipo}</span>
                  <span className="block text-xs truncate" style={fraco}>
                    {new Date(a.uploadedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </span>
                </button>
                <button onClick={() => abrirDocumento(a.id)} aria-label={`Abrir ${a.filename}`} title="Abrir" style={fraco}>
                  <Download className="w-4 h-4" />
                </button>
                {isDiretor && (
                  <button onClick={() => excluir(a.id, a.tipo)} aria-label={`Excluir ${a.tipo}`} title="Excluir" style={{ color: "#f87171" }}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <Link href={`/documentos?lead=${leadId}`} className="text-xs underline mt-3" style={fraco}>
          Abrir na aba Documentos
        </Link>
      </aside>
  );
}

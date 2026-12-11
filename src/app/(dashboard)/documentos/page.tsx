"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FolderOpen, Folder, FileText, Image as ImageIcon, Loader2, Search, Upload, Trash2, Download, MessageCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api, getApiErrorMessage } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { useUsers } from "@/hooks/use-users";
import { useLeads } from "@/hooks/use-leads";
import { usePastasClientes, usePastaCliente, abrirDocumento, TIPOS_DOC, equipeDoCliente } from "@/hooks/use-documentos";
import { Header } from "@/components/layout/header";

const data = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }) : "—";
const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/**
 * Documentos dos clientes (08/12): uma pasta por cliente (nome + telefone). Corretor/gerente
 * veem as da equipe; o Diretor vê todas, por nome ou data, com filtro de corretor e mês.
 * Os arquivos ficam no R2 em docs/Nome_Telefone/.
 */
export default function DocumentosPage() {
  const user = getStoredUser();
  const isDiretor = user?.role === "diretor";
  const gestor = ["diretor", "superintendente", "gerente_geral", "gerente"].includes(user?.role ?? "");
  const qc = useQueryClient();

  const [texto, setTexto] = useState("");
  const [busca, setBusca] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setBusca(texto.trim()), 400);
    return () => clearTimeout(t);
  }, [texto]);
  const [ordem, setOrdem] = useState(isDiretor ? "recente" : "nome");
  const [corretor, setCorretor] = useState("");
  const [mes, setMes] = useState("");
  const { data: todas, isLoading } = usePastasClientes({ busca, corretor, mes, ordem });
  // Pasta vazia = link pedido e cliente ainda não mandou nada: fica escondida, a não ser que peça.
  const [verVazias, setVerVazias] = useState(false);
  const vazias = (todas ?? []).filter((p) => !p.arquivos).length;
  const pastas = (todas ?? []).filter((p) => verVazias || busca || p.arquivos > 0);
  const { data: equipe } = useUsers();

  const [aberta, setAberta] = useState<string | null>(null);
  const { data: pasta, isLoading: abrindo } = usePastaCliente(aberta);

  // Deep-link /documentos?lead=<id>: abre a pasta do cliente (mesmo vazia).
  useEffect(() => {
    const lead = new URLSearchParams(window.location.search).get("lead");
    if (lead) setAberta(lead);
  }, []);

  // Nova pasta: procura o cliente nos leads.
  const [novaBusca, setNovaBusca] = useState("");
  const { data: leadsAchados } = useLeads({ search: novaBusca.trim().length >= 3 ? novaBusca.trim() : undefined, limit: 8 });

  const [tipo, setTipo] = useState("outro");
  const [msg, setMsg] = useState("");
  const [enviando, setEnviando] = useState(false);
  const arquivoRef = useRef<HTMLInputElement>(null);

  const enviar = async (file: File) => {
    if (!pasta?.leadId) return;
    setEnviando(true);
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("tipo", tipo);
      await api.post(`/documents/lead/${pasta.leadId}/upload`, fd);
      setMsg(`✅ ${file.name} salvo na pasta de ${pasta.nome}.`);
      qc.invalidateQueries({ queryKey: ["doc-pasta", aberta] });
      qc.invalidateQueries({ queryKey: ["doc-pastas"] });
    } catch (err) {
      setMsg(getApiErrorMessage(err, "Não consegui enviar o arquivo."));
    } finally {
      setEnviando(false);
      if (arquivoRef.current) arquivoRef.current.value = "";
    }
  };

  // Gerente → corretores dele (Diretor define quem cuida do cliente).
  const ativos = (equipe ?? []).filter((u: any) => u.active !== false);
  const gerentes = ativos.filter((u: any) => ["gerente", "gerente_geral", "superintendente"].includes(u.role));
  const [gerenteSel, setGerenteSel] = useState("");
  const [corretorSel, setCorretorSel] = useState("");
  const corretoresDoGerente = ativos.filter((u: any) => u.managerId === gerenteSel && u.role === "corretor");
  const [salvandoResp, setSalvandoResp] = useState(false);
  useEffect(() => {
    setGerenteSel("");
    setCorretorSel("");
  }, [aberta]);
  const definirResponsavel = async (leadId: string, nome: string) => {
    const para = corretorSel || gerenteSel;
    const quem = ativos.find((u: any) => u.id === para)?.name ?? "";
    if (!window.confirm(`${nome} passa a ser cliente de ${quem}${corretorSel ? "" : " (gerente)"}. O lead e a conversa vão junto. Confirmar?`)) return;
    setSalvandoResp(true);
    try {
      await api.post("/leads/transferir", { leadIds: [leadId], responsavelId: para });
      setMsg(`✅ ${nome} agora está com ${quem}.`);
      qc.invalidateQueries({ queryKey: ["doc-pasta", aberta] });
      qc.invalidateQueries({ queryKey: ["doc-pastas"] });
      qc.invalidateQueries({ queryKey: ["leads"] });
    } catch (err) {
      setMsg(getApiErrorMessage(err, "Não consegui definir o responsável."));
    } finally {
      setSalvandoResp(false);
    }
  };

  const baixar = async (id: string, nome: string) => {
    const { data: blob } = await api.get(`/documents/file/${id}`, { responseType: "blob" });
    const url = URL.createObjectURL(blob as Blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const excluir = async (id: string, nome: string) => {
    if (!window.confirm(`Excluir "${nome}" de vez? Some do K1 e do armazenamento e não dá pra desfazer.`)) return;
    try {
      await api.delete(`/documents/file/${id}`);
      qc.invalidateQueries({ queryKey: ["doc-pasta", aberta] });
      qc.invalidateQueries({ queryKey: ["doc-pastas"] });
    } catch (err) {
      setMsg(getApiErrorMessage(err, "Não consegui excluir."));
    }
  };

  const card = { background: "var(--card)", borderColor: "var(--border)" };
  const fraco = { color: "var(--muted-foreground)" };
  const campo = { background: "var(--background)", borderColor: "var(--border)", color: "var(--foreground)" };

  return (
    <div>
      <Header title="Documentos" subtitle="Uma pasta por cliente" />
      <div className="p-4 lg:p-6 max-w-7xl mx-auto">
        <p className="text-sm mb-4" style={fraco}>
          Uma pasta por cliente. Entra aqui o que o cliente manda pelo link de documentos, o que você salva da conversa do WhatsApp e o que você envia.
        </p>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          {/* Lista de pastas */}
          <section className="rounded-2xl border p-3" style={card}>
            <div className="flex items-center gap-2 rounded-lg border px-2 mb-2" style={campo}>
              <Search className="w-4 h-4" style={fraco} />
              <input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Buscar cliente por nome ou telefone"
                className="flex-1 bg-transparent outline-none py-2 text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-2 mb-3 text-sm">
              <select value={ordem} onChange={(e) => setOrdem(e.target.value)} className="rounded-lg border px-2 py-1" style={campo} aria-label="Ordenar">
                <option value="recente">Mais recentes</option>
                <option value="nome">Nome (A–Z)</option>
              </select>
              <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className="rounded-lg border px-2 py-1" style={campo} aria-label="Mês do envio" />
              {gestor && (
                <select value={corretor} onChange={(e) => setCorretor(e.target.value)} className="rounded-lg border px-2 py-1 max-w-[180px]" style={campo} aria-label="Corretor">
                  <option value="">Todos os corretores</option>
                  {(equipe ?? []).filter((u: any) => u.active !== false).map((u: any) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
              )}
              {vazias > 0 && !busca && (
                <label className="flex items-center gap-1 text-xs cursor-pointer" style={fraco}>
                  <input type="checkbox" checked={verVazias} onChange={(e) => setVerVazias(e.target.checked)} />
                  Mostrar {vazias} pasta(s) esperando o cliente enviar
                </label>
              )}
            </div>

            {isLoading ? (
              <Loader2 className="animate-spin" />
            ) : !pastas?.length ? (
              <p className="text-sm py-4" style={fraco}>
                {busca || mes || corretor ? "Nenhuma pasta com esse filtro." : "Ainda não tem documento de cliente. Peça pelo botão Solicitar documentos na conversa ou crie a pasta abaixo."}
              </p>
            ) : (
              <div className="max-h-[60vh] overflow-y-auto -mx-1">
                {pastas.map((p) => (
                  <button
                    key={p.chave}
                    onClick={() => setAberta(p.chave)}
                    className="w-full text-left flex items-center gap-3 px-2 py-2 rounded-lg hover:opacity-90"
                    style={{ background: aberta === p.chave ? "var(--muted)" : "transparent" }}
                  >
                    {aberta === p.chave ? <FolderOpen className="w-5 h-5 shrink-0" style={{ color: "#facc15" }} /> : <Folder className="w-5 h-5 shrink-0" style={{ color: "#facc15" }} />}
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium truncate" style={{ color: "var(--foreground)" }}>{p.nome}</span>
                      <span className="block text-xs truncate" style={fraco}>
                        {p.arquivos} arquivo(s) · último envio {data(p.ultimoEnvio)}
                      </span>
                      <span className="block text-xs truncate" style={{ color: "#facc15" }}>{equipeDoCliente(p)}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-3 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
              <label className="text-xs font-semibold block mb-1" style={fraco}>Criar pasta para um cliente</label>
              <input
                value={novaBusca}
                onChange={(e) => setNovaBusca(e.target.value)}
                placeholder="Digite o nome ou telefone do cliente"
                className="w-full rounded-lg border px-2 py-1.5 text-sm"
                style={campo}
              />
              {novaBusca.trim().length >= 3 &&
                (leadsAchados?.data ?? []).map((l) => (
                  <button
                    key={l.id}
                    onClick={() => {
                      setAberta(l.id);
                      setNovaBusca("");
                    }}
                    className="w-full text-left text-sm px-2 py-1 rounded hover:opacity-80"
                    style={{ color: "var(--foreground)" }}
                  >
                    📁 {l.name} <span style={fraco}>{l.phone}</span>
                  </button>
                ))}
            </div>
          </section>

          {/* Pasta aberta */}
          <section className="rounded-2xl border p-4 min-h-[300px]" style={card}>
            {!aberta ? (
              <p className="text-sm" style={fraco}>{msg || "Escolha uma pasta para ver os documentos."}</p>
            ) : abrindo || !pasta ? (
              <Loader2 className="animate-spin" />
            ) : (
              <>
                <div className="flex flex-wrap items-start gap-2 mb-3">
                  <div className="flex-1 min-w-0">
                    <h2 className="text-lg font-bold truncate" style={{ color: "var(--foreground)" }}>📁 {pasta.nome}</h2>
                    <div className="text-xs" style={fraco}>{pasta.telefone} · {pasta.arquivos.length} arquivo(s)</div>
                    <div className="text-sm font-semibold mt-0.5" style={{ color: "#facc15" }}>{equipeDoCliente(pasta)}</div>
                  </div>
                  {pasta.leadId && (
                    <Link href={`/whatsapp?lead=${pasta.leadId}`} className="text-xs flex items-center gap-1 underline" style={fraco}>
                      <MessageCircle className="w-3.5 h-3.5" /> Abrir conversa
                    </Link>
                  )}
                  {isDiretor && (todas ?? []).some((p) => p.chave === aberta) && (
                    <button
                      onClick={async () => {
                        if (!window.confirm(`Excluir a pasta de ${pasta.nome} com ${pasta.arquivos.length} arquivo(s)? Apaga tudo do K1 e do armazenamento, e o link de documentos desse cliente para de funcionar. Não dá pra desfazer.`)) return;
                        try {
                          await api.delete(`/documents/pasta/${encodeURIComponent(aberta)}`);
                          setAberta(null);
                          setMsg(`🗑️ Pasta de ${pasta.nome} excluída.`);
                          qc.invalidateQueries({ queryKey: ["doc-pastas"] });
                        } catch (err) {
                          setMsg(getApiErrorMessage(err, "Não consegui excluir a pasta."));
                        }
                      }}
                      className="text-xs flex items-center gap-1 px-2 py-1 rounded-lg border"
                      style={{ color: "#f87171", borderColor: "#f87171" }}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Excluir pasta
                    </button>
                  )}
                </div>

                {/* Diretor escolhe gerente e corretor do cliente (o lead e a conversa vão junto). */}
                {isDiretor && pasta.leadId && (
                  <div className="flex flex-wrap items-center gap-2 mb-3 p-2 rounded-xl border text-sm" style={{ borderColor: "var(--border)" }}>
                    <select value={gerenteSel} onChange={(e) => { setGerenteSel(e.target.value); setCorretorSel(""); }} className="rounded-lg border px-2 py-1" style={campo} aria-label="Gerente">
                      <option value="">Gerente…</option>
                      {gerentes.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                    <select value={corretorSel} onChange={(e) => setCorretorSel(e.target.value)} disabled={!gerenteSel} className="rounded-lg border px-2 py-1 disabled:opacity-50" style={campo} aria-label="Corretor">
                      <option value="">{gerenteSel ? "Corretor… (ou fica com o gerente)" : "Corretor…"}</option>
                      {corretoresDoGerente.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                    <button
                      onClick={() => definirResponsavel(pasta.leadId!, pasta.nome)}
                      disabled={!gerenteSel || salvandoResp}
                      className="px-3 py-1 rounded-lg font-bold disabled:opacity-50"
                      style={{ background: "#facc15", color: "#0a0a0a" }}
                    >
                      {salvandoResp ? "…" : "Definir"}
                    </button>
                  </div>
                )}

                {pasta.leadId && (
                  <div className="flex flex-wrap items-center gap-2 mb-4 p-2 rounded-xl border" style={{ borderColor: "var(--border)" }}>
                    <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="rounded-lg border px-2 py-1 text-sm" style={campo} aria-label="Tipo do documento">
                      {TIPOS_DOC.map((t) => (
                        <option key={t.key} value={t.key}>{t.label}</option>
                      ))}
                    </select>
                    <input
                      ref={arquivoRef}
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && enviar(e.target.files[0])}
                    />
                    <button
                      onClick={() => arquivoRef.current?.click()}
                      disabled={enviando}
                      className="flex items-center gap-1 text-sm font-bold px-3 py-1.5 rounded-lg disabled:opacity-60"
                      style={{ background: "#facc15", color: "#0a0a0a" }}
                    >
                      {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Enviar arquivo
                    </button>
                  </div>
                )}
                {msg && <p className="text-sm mb-3" style={{ color: "var(--foreground)" }}>{msg}</p>}

                {pasta.arquivos.length === 0 ? (
                  <p className="text-sm" style={fraco}>Pasta vazia. Envie um arquivo acima ou salve pelo WhatsApp.</p>
                ) : (
                  <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                    {pasta.arquivos.map((a) => (
                      <div key={a.id} className="py-2 flex items-center gap-3">
                        {(a.contentType || "").startsWith("image/") ? (
                          <ImageIcon className="w-5 h-5 shrink-0" style={fraco} />
                        ) : (
                          <FileText className="w-5 h-5 shrink-0" style={fraco} />
                        )}
                        <button onClick={() => abrirDocumento(a.id)} className="flex-1 min-w-0 text-left hover:underline">
                          <span className="block font-medium" style={{ color: "var(--foreground)" }}>{a.tipo}</span>
                          <span className="block text-xs truncate" style={fraco}>{dataHora(a.uploadedAt)} · {a.filename}</span>
                        </button>
                        <button onClick={() => baixar(a.id, a.filename)} aria-label={`Baixar ${a.filename}`} title="Baixar" style={fraco}>
                          <Download className="w-4 h-4" />
                        </button>
                        {isDiretor && (
                          <button onClick={() => excluir(a.id, a.filename)} aria-label={`Excluir ${a.filename}`} title="Excluir" style={{ color: "#f87171" }}>
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

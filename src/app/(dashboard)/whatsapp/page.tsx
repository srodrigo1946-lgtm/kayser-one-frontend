"use client";

import { useState, useEffect, useRef } from "react";
import { Header } from "@/components/layout/header";
import { Search, Send, Bot, QrCode, Loader2, Smile, Paperclip, RefreshCw, ArrowLeft, Mic, Trash2, Languages } from "lucide-react";
import { api, getApiErrorMessage } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { useArquivoProtegido } from "@/hooks/use-arquivo-protegido";

// Mídia protegida: baixada com o token no CABEÇALHO (antes ia na URL e ficava nos logs).
function Midia({ msg }: { msg: { id: string; mediaType?: string | null; content?: string } }) {
  const url = useArquivoProtegido(`/conversations/media/${msg.id}`);
  if (!url) return <span className="text-xs opacity-60">carregando mídia…</span>;
  if (msg.mediaType === "image" || msg.mediaType === "sticker") {
    return (
      <a href={url} target="_blank" rel="noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="imagem" className="rounded-lg max-w-full max-h-64 object-cover" />
      </a>
    );
  }
  if (msg.mediaType === "audio") return <audio controls src={url} className="max-w-full" />;
  if (msg.mediaType === "video") return <video controls src={url} className="rounded-lg max-w-full max-h-64" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="text-sm underline break-all">
      {msg.content}
    </a>
  );
}

// Cartão do anúncio (igual ao WhatsApp): imagem, título, texto e link do anúncio que trouxe o cliente.
// Sem os dados do anúncio (o Meta às vezes não manda), mostra a plataforma e a campanha do lead.
const COR_REDE: Record<string, string> = { facebook: "#1877F2", instagram: "#E1306C", tiktok: "#25F4EE" };
function CartaoAnuncio({
  preview,
  plataforma,
  campanha,
  empreendimento,
  fotoEmpreendimento,
}: {
  preview?: string | null;
  plataforma?: string;
  campanha?: string;
  empreendimento?: string;
  fotoEmpreendimento?: string | null;
}) {
  let c: { titulo?: string; texto?: string; imagem?: string; link?: string; video?: boolean; plataforma?: string } = {};
  try {
    c = preview ? JSON.parse(preview) : {};
  } catch {}
  const rede = (c.plataforma || plataforma || "anúncio").toLowerCase();
  const cor = COR_REDE[rede] ?? "#f59e0b";
  const nomeRede = rede === "anúncio" ? "Anúncio" : rede[0].toUpperCase() + rede.slice(1);
  // Sem imagem do anúncio: usa a foto do empreendimento do cadastro.
  const imagem = c.imagem || fotoEmpreendimento || null;
  // Curto e legível: campanha "{...}" (código do Facebook) ou gigante não aparece (29/11).
  const legivel = (s?: string) => (s && s.length <= 80 && !s.trim().startsWith("{") ? s : undefined);
  const titulo = legivel(c.titulo) || empreendimento || legivel(campanha);
  const texto = legivel(c.texto) || (empreendimento && empreendimento !== titulo ? `🏢 ${empreendimento}` : undefined);
  const link = c.link;
  return (
    <div className="mb-2 rounded-xl overflow-hidden w-[260px] max-w-full" style={{ background: "rgba(0,0,0,.28)", borderLeft: `4px solid ${cor}` }}>
      {imagem && (
        <a href={link || imagem} target="_blank" rel="noreferrer" className="block relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imagem} alt={titulo || "anúncio"} className="w-full h-36 object-cover" />
          {c.video && (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="w-12 h-12 rounded-full flex items-center justify-center text-white text-xl" style={{ background: "rgba(0,0,0,.55)" }}>▶</span>
            </span>
          )}
          <span className="absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded-full text-white" style={{ background: cor }}>
            📣 {nomeRede}
          </span>
        </a>
      )}
      <div className="px-3 py-2 space-y-0.5">
        {!imagem && (
          <div className="text-[10px] font-bold" style={{ color: cor }}>📣 Veio do anúncio · {nomeRede}</div>
        )}
        {titulo && <div className="text-sm font-bold leading-snug">{titulo}</div>}
        {texto && <div className="text-xs opacity-80 line-clamp-2">{texto}</div>}
        {link ? (
          <a href={link} target="_blank" rel="noreferrer" className="text-[11px] opacity-70 underline break-all block">
            🔗 {link.replace(/^https?:\/\//, "").slice(0, 36)}
          </a>
        ) : (
          imagem && <div className="text-[11px] opacity-60">Cliente chegou pelo anúncio</div>
        )}
      </div>
    </div>
  );
}

// Emojis mais usados no atendimento — lista curta e própria (sem biblioteca extra).
const EMOJIS = [
  "😀", "😁", "😂", "🤣", "😊", "😉", "😍", "😘", "🤗", "🤔",
  "👍", "👏", "🙏", "💪", "🤝", "👌", "✌️", "🙌", "👋", "🫡",
  "❤️", "🔥", "✨", "🎉", "🥳", "✅", "❌", "⚠️", "⏰", "📅",
  "🏠", "🏡", "🏢", "🔑", "📍", "💰", "💵", "📈", "📝", "📎",
  "📷", "📞", "💬", "📧", "🚗", "😅", "😎", "🥰", "😢", "🤩",
];

// Limite de arquivo (base64 cresce ~33%; o backend aceita corpo de 25MB).
const MAX_ARQUIVO_MB = 15;
import {
  useConversations,
  useMessages,
  useSendWhatsapp,
  useSendWhatsappMedia,
  useAssignConversation,
  useSetEtiquetas,
  type ConversationItem,
} from "@/hooks/use-conversations";
import { TIPOS_DOC } from "@/hooks/use-documentos";
import { useUsers } from "@/hooks/use-users";
import { useKanbanBoard } from "@/hooks/use-kanban";
import { useProperties } from "@/hooks/use-properties";
import { DocRequestPanel } from "@/components/documents/doc-request-panel";

/** Telefone do cliente só com números, sem o 55. */
const digitosDoCliente = (c: ConversationItem) =>
  String(c.lead?.phone || c.lead?.whatsapp || c.remoteJid || "").split("@")[0].replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
const linkWhatsapp = (d: string) => `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
/** Android: abre no aplicativo escolhido (pacote); se ele não estiver instalado, cai no link normal. */
const linkNoApp = (d: string, pacote: string) =>
  `${linkWhatsapp(d).replace("https://wa.me/", "intent://send?phone=")}#Intent;scheme=whatsapp;package=${pacote};S.browser_fallback_url=${encodeURIComponent(linkWhatsapp(d))};end`;

/** O corretor escolhe por onde atender: K1 (número central) ou o WhatsApp do celular dele (Rodrigo 29/12). */
function AtenderPeloCelular({ conv }: { conv: ConversationItem }) {
  const [qrDe, setQrDe] = useState("");
  const d = digitosDoCliente(conv);
  if (!d) return null;
  const android = /Android/i.test(navigator.userAgent);
  const computador = !android && !window.matchMedia("(pointer: coarse)").matches;
  const estilo = { borderColor: "#22c55e", color: "#22c55e", background: "var(--secondary)" };
  const opcoes = android
    ? [
        { nome: "WhatsApp", href: linkNoApp(d, "com.whatsapp") },
        { nome: "WhatsApp Business", href: linkNoApp(d, "com.whatsapp.w4b") },
      ]
    : computador
      ? [
          { nome: "WhatsApp Web", href: linkWhatsapp(d).replace("wa.me/", "web.whatsapp.com/send?phone=") },
          { nome: "Aplicativo do computador", href: linkWhatsapp(d).replace("https://wa.me/", "whatsapp://send?phone=") },
        ]
      : [{ nome: "Meu WhatsApp", href: linkWhatsapp(d) }];
  return (
    <div className="flex items-center gap-2 px-3 md:px-4 py-2 border-b flex-wrap" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
      <span className="text-xs flex-shrink-0" style={{ color: "var(--muted-foreground)" }}>Atender pelo:</span>
      {opcoes.map((o) => (
        <a key={o.nome} href={o.href} {...(!o.href.startsWith("https") ? {} : { target: "_blank", rel: "noopener noreferrer" })} className="text-sm px-3 py-1.5 rounded-lg border font-medium" style={estilo}>
          {o.nome}
        </a>
      ))}
      {computador && (
        <button type="button" onClick={() => setQrDe(qrDe === conv.id ? "" : conv.id)} aria-expanded={qrDe === conv.id} className="text-sm px-3 py-1.5 rounded-lg border font-medium" style={estilo}>
          Meu celular (QR Code)
        </button>
      )}
      <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>
        ou responda aqui mesmo, pelo número central. O que for conversado no seu WhatsApp não aparece no K1: depois, atualize a etiqueta.
      </span>
      {computador && qrDe === conv.id && (
        <div className="w-full flex flex-wrap items-center gap-4 pt-1">
          <div className="rounded-lg p-3" style={{ background: "#fff" }}>
            <QRCodeSVG value={linkWhatsapp(d)} size={150} title="QR Code do WhatsApp do cliente" />
          </div>
          <p className="text-sm max-w-sm" style={{ color: "var(--foreground)" }}>
            Aponte a câmera do celular e toque no link. Se você tem WhatsApp e WhatsApp Business, escolha em qual abrir quando o celular perguntar.
          </p>
        </div>
      )}
    </div>
  );
}

// Mensagem do corretor em outro idioma (21/12) também ganha o "Traduzir".
// ponytail: heurística (sem marca do português = estrangeiro); trocar por detecção de idioma se errar muito.
function pareceEstrangeiro(t?: string | null) {
  const s = (t || "").replace(/^🎤 Áudio: /, "");
  return s.replace(/[^\p{L}]/gu, "").length >= 10 && !/[ãõç]|imóve|(?<!\p{L})(não|você|vocês|obrigad[oa]|olá|oi|tudo|está|estou|quero|bom dia|boa tarde|boa noite|um|uma|em|seu|sua|meu|minha|com|pra)(?!\p{L})/iu.test(s);
}

function initials(name?: string) {
  if (!name) return "?";
  return name.split(" ").map((n) => n[0]).slice(0, 2).join("");
}

// Nome exibido: lead cadastrado > nome do WhatsApp (pushName) > número.
function displayName(conv: ConversationItem) {
  return conv.lead?.name || conv.contactName || conv.remoteJid || "Contato";
}

// Selo da plataforma do anúncio (origem do lead): Facebook / Instagram / TikTok.
function plataforma(origem?: string | null): { label: string; emoji: string; fg: string } | null {
  const o = (origem || "").toLowerCase();
  if (o.includes("insta")) return { label: "Instagram", emoji: "📸", fg: "#E1306C" };
  if (o.includes("face")) return { label: "Facebook", emoji: "📘", fg: "#1877F2" };
  if (o.includes("tiktok")) return { label: "TikTok", emoji: "🎵", fg: "#25F4EE" };
  if (o.includes("google")) return { label: "Google Ads", emoji: "🔎", fg: "#ea4335" };
  return null;
}

/** Selos do lead no cabeçalho da conversa (Rodrigo 08/12): fila + anúncio + origem, todos juntos. */
function SelosLead({ conv }: { conv: any }) {
  const lead = conv.lead;
  const src = (lead?.source || "").toLowerCase();
  const o = (lead?.origem || "").toLowerCase();
  const p = plataforma(lead?.origem);
  const selos: { t: string; c: string; title: string }[] = [];
  if (lead?.bolsao) selos.push({ t: "📥 Bolsão", c: "#f59e0b", title: "Fila do lead" });
  if (lead?.swat) selos.push({ t: "🛡️ SWAT", c: "#ef4444", title: "Fila do lead" });
  // Selo SDR só pro Diretor (Rodrigo 30/11).
  if (lead?.sdr && getStoredUser()?.role === "diretor") selos.push({ t: "🎧 SDR", c: "#38bdf8", title: "Fila do lead" });
  if (lead?.remarketingEm) selos.push({ t: "📧 Remarketing e-mail", c: "#f472b6", title: "Veio pelo botão de WhatsApp do e-mail de remarketing" });
  if (conv.fromAd || src === "anuncio" || o === "anuncio" || o.includes("google")) selos.push({ t: "🎯 Anúncio", c: "#8b5cf6", title: "Lead de anúncio" });
  if (p) selos.push({ t: `${p.emoji} ${p.label}`, c: p.fg, title: `Origem: ${p.label}` });
  else if (src === "formulario_meta" || o.includes("formul")) selos.push({ t: "📝 Formulário Meta", c: "#0ea5e9", title: "Origem" });
  else if (src === "planilha") selos.push({ t: "📊 Planilha", c: "#94a3b8", title: "Origem" });
  else if (src === "manual" || src === "time") selos.push({ t: "✋ Manual", c: "#94a3b8", title: "Origem" });
  else if (o === "site") selos.push({ t: "🌐 Site", c: "#94a3b8", title: "Origem" });
  else if (lead) selos.push({ t: "💬 WhatsApp", c: "#22c55e", title: "Origem" });
  return (
    <>
      {selos.map((s) => (
        <span key={s.t} className="text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0 font-bold" style={{ background: `${s.c}22`, color: s.c, border: `1px solid ${s.c}55` }} title={s.title}>
          {s.t}
        </span>
      ))}
    </>
  );
}

export default function WhatsAppPage() {
  const [search, setSearch] = useState("");
  // Busca vai pro servidor (acha conversa antiga fora das 300 recentes), 400 ms depois de parar de digitar.
  const [busca, setBusca] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setBusca(search.trim()), 400);
    return () => clearTimeout(t);
  }, [search]);
  const { data: conversations } = useConversations(busca);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Conversas rodam pela estrutura do CRM (número central). Só o Diretor conecta/
  // reconecta o número pelo QR; os cargos não conectam WhatsApp próprio.
  const isDiretor = getStoredUser()?.role === "diretor";
  const podeNaoLead = ["diretor", "superintendente", "gerente_geral", "gerente"].includes(getStoredUser()?.role ?? "");
  const qcNaoLead = useQueryClient();
  const [naoLeadBusy, setNaoLeadBusy] = useState(false);
  const marcarNaoLead = async (id: string) => {
    if (!window.confirm("Marcar como \"não é lead\" (contato pessoal)? Some do CRM e as próximas mensagens desse número não viram lead.")) return;
    setNaoLeadBusy(true);
    try {
      await api.patch(`/conversations/${id}/nao-lead`);
      setSelectedId(null);
      qcNaoLead.invalidateQueries({ queryKey: ["conversations"] });
    } catch (err) {
      alert(getApiErrorMessage(err, "Falha ao marcar como não é lead."));
    } finally {
      setNaoLeadBusy(false);
    }
  };
  const { data: thread } = useMessages(selectedId);
  const send = useSendWhatsapp();
  const sendMedia = useSendWhatsappMedia();
  const [showEmojis, setShowEmojis] = useState(false);
  // Mensagens prontas (Rodrigo 02/12): abre sozinho quando o lead acabou de chegar; o botão 💬 abre a qualquer hora.
  const [verProntas, setVerProntas] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const assign = useAssignConversation();
  const setEtiquetas = useSetEtiquetas();
  const { data: teamUsers } = useUsers();
  const { data: board } = useKanbanBoard();
  const [message, setMessage] = useState("");
  // Tradutor (21/12): mensagem do cliente → português; o que o corretor escreve → idioma do cliente.
  const [traducoes, setTraducoes] = useState<Record<string, string>>({});
  const [traduzindo, setTraduzindo] = useState<string | null>(null);
  const traduzir = async (chave: string, texto: string, exemplo?: string) => {
    setTraduzindo(chave);
    try {
      const { data } = await api.post<{ texto: string }>("/ai/traduzir", { texto: texto.slice(0, 4000), ...(exemplo ? { exemplo: exemplo.slice(0, 500) } : {}) });
      return data.texto;
    } catch (e) {
      alert(getApiErrorMessage(e, "Não consegui traduzir agora."));
      return null;
    } finally {
      setTraduzindo(null);
    }
  };
  // Caixa de texto cresce enquanto digita, igual WhatsApp (Rodrigo 08/12); volta a 1 linha ao enviar.
  const caixaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = caixaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [message]);
  // Foto do empreendimento (cadastro de Imóveis) pro cartão do anúncio.
  const { data: imoveis } = useProperties();
  const fotoDoEmpreendimento = (nome?: string | null) => {
    if (!nome) return null;
    const n = nome.toLowerCase();
    const p = (imoveis ?? []).find((i) => i.name.toLowerCase() === n) ?? (imoveis ?? []).find((i) => n.includes(i.name.toLowerCase()) || i.name.toLowerCase().includes(n));
    return p?.photos?.[0] || (p?.imageUrl && /\.(jpe?g|png|webp|gif)(\?|$)|^data:image/i.test(p.imageUrl) ? p.imageUrl : null);
  };

  // Etiquetas = colunas reais do Kanban. A key da coluna é o próprio status do lead,
  // então escolher a etiqueta move o card direto para a coluna correspondente.
  const etiquetas = (board ?? []).map((col) => ({
    key: col.id,
    label: col.title,
    color: col.color,
    emoji: col.emoji,
  }));

  // Estágio ATUAL do funil = status do lead no Kanban (fonte da verdade). A
  // etiqueta salva na conversa pode ficar para trás quando o card é movido no
  // Kanban; por isso lemos do lead. Fallback para a etiqueta antiga se não houver lead.
  const estagioAtual = (conv: ConversationItem): string =>
    (conv.lead?.status as string) || (conv.etiquetas ?? [])[0] || "";

  // Lista suspensa: a etiqueta representa o estágio atual do funil (single-select).
  const setEtiqueta = (conv: ConversationItem, key: string) => {
    setEtiquetas.mutate({ conversationId: conv.id, etiquetas: key ? [key] : [] });
  };
  const [qr, setQr] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const qc = qcNaoLead;
  const iniciando = useRef(false);
  // Deep-link vindo do card do lead (/whatsapp?lead=<id>&phone=<tel>): abre a conversa.
  useEffect(() => {
    if (selectedId || !conversations) return;
    const params = new URLSearchParams(window.location.search);
    const leadP = params.get("lead");
    const phoneP = (params.get("phone") || "").replace(/\D/g, "");
    let conv: ConversationItem | undefined;
    if (leadP) conv = conversations.find((c) => c.leadId === leadP);
    if (!conv && phoneP.length >= 6) {
      const tail = phoneP.slice(-8);
      conv = conversations.find((c) => (c.remoteJid || "").replace(/\D/g, "").includes(tail));
    }
    if (conv) setSelectedId(conv.id);
    // Lead ainda sem conversa (a IA não mandou nada): cria e abre, pro corretor mandar a 1ª mensagem.
    else if (leadP && !iniciando.current) {
      iniciando.current = true;
      api
        .post<{ id: string }>("/conversations/iniciar", { leadId: leadP })
        .then(async ({ data }) => {
          await qc.invalidateQueries({ queryKey: ["conversations"] });
          setSelectedId(data.id);
        })
        .catch((err) => alert(getApiErrorMessage(err, "Não consegui iniciar a conversa com esse lead.")));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations]);

  const voltarParaLista = () => {
    setSelectedId(null);
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
  };

  // Filtro local = resposta imediata enquanto digita (nome ou telefone); o servidor traz as antigas.
  const digBusca = search.replace(/\D/g, "");
  const list = (conversations ?? []).filter((c) =>
    `${c.lead?.name || ""} ${c.contactName || ""}`.toLowerCase().includes(search.trim().toLowerCase()) ||
    (digBusca.length >= 4 && `${c.remoteJid || ""} ${c.lead?.phone || ""}`.replace(/\D/g, "").includes(digBusca))
  );
  const selected: ConversationItem | undefined = list.find((c) => c.id === selectedId) ?? thread?.conversation;

  const connect = async (reset = false) => {
    if (reset && !window.confirm("Reconectar do ZERO: desconecta o WhatsApp atual e gera um QR novo pra parear o número limpo (recomendado quando troca de número). Continuar?")) return;
    setConnecting(true);
    setQr(null);
    try {
      if (reset) {
        // Apaga a instância antiga (sessão do número velho) e recria limpa —
        // isso re-aplica o webhook e evita o pareamento "pela metade".
        try { await api.delete("/whatsapp/instance"); } catch { /* pode não existir ainda */ }
        await new Promise((r) => setTimeout(r, 1500));
      }
      await api.post("/whatsapp/instance");
      const { data } = await api.get("/whatsapp/instance/qr");
      // Evolution retorna base64 ou code dependendo da versão
      const code = data?.base64 || data?.qrcode?.base64 || data?.code || null;
      setQr(code);
    } catch (err) {
      alert(getApiErrorMessage(err, "Falha ao conectar. Verifique a Evolution API."));
    } finally {
      setConnecting(false);
    }
  };

  const handleSend = async () => {
    const texto = message.trim();
    if (!texto || !selected?.remoteJid) return;
    setMessage(""); // limpa na hora; a mensagem já aparece pelo eco otimista
    try {
      await send.mutateAsync({ to: selected.remoteJid, text: texto, conversationId: selected.id });
    } catch (err) {
      setMessage(texto); // devolve o texto se falhar
      alert(getApiErrorMessage(err, "Falha ao enviar."));
    }
  };

  // Áudio (igual ao WhatsApp): grava no microfone e manda como mensagem de voz.
  const [gravando, setGravando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const gravador = useRef<{ rec: MediaRecorder; partes: Blob[]; timer: ReturnType<typeof setInterval>; enviar: boolean } | null>(null);
  const comecarGravacao = async () => {
    if (!selected?.remoteJid) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipo = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
      const rec = new MediaRecorder(stream, tipo ? { mimeType: tipo } : undefined);
      const g = { rec, partes: [] as Blob[], timer: setInterval(() => setSegundos((s) => s + 1), 1000), enviar: false };
      gravador.current = g;
      rec.ondataavailable = (e) => e.data.size && g.partes.push(e.data);
      rec.onstop = async () => {
        clearInterval(g.timer);
        stream.getTracks().forEach((t) => t.stop());
        setGravando(false);
        setSegundos(0);
        if (!g.enviar || !g.partes.length) return;
        const blob = new Blob(g.partes, { type: rec.mimeType || "audio/webm" });
        const base64 = await new Promise<string>((ok, erro) => {
          const r = new FileReader();
          r.onload = () => ok(String(r.result));
          r.onerror = () => erro(r.error);
          r.readAsDataURL(blob);
        });
        try {
          await sendMedia.mutateAsync({ to: selected.remoteJid!, base64, mimetype: blob.type, fileName: "audio.ogg" });
        } catch (err) {
          alert(getApiErrorMessage(err, "Falha ao enviar o áudio."));
        }
      };
      rec.start();
      setSegundos(0);
      setGravando(true);
    } catch {
      alert("Não consegui usar o microfone. Libere o microfone para o K1 no navegador.");
    }
  };
  const pararGravacao = (enviar: boolean) => {
    if (!gravador.current) return;
    gravador.current.enviar = enviar;
    gravador.current.rec.stop();
    gravador.current = null;
  };

  // Anexo: imagem, PDF ou Excel. Vira base64 e sobe pelo endpoint de mídia.
  // O texto digitado (se houver) vai junto como legenda.
  const handleFile = async (file: File) => {
    if (!selected?.remoteJid) return;
    if (file.size > MAX_ARQUIVO_MB * 1024 * 1024) {
      alert(`Arquivo muito grande. Máximo ${MAX_ARQUIVO_MB} MB.`);
      return;
    }
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      await sendMedia.mutateAsync({
        to: selected.remoteJid,
        base64,
        mimetype: file.type || "application/octet-stream",
        fileName: file.name,
        caption: message.trim() || undefined,
      });
      setMessage("");
    } catch (err) {
      alert(getApiErrorMessage(err, "Falha ao enviar o arquivo."));
    }
  };

  return (
    <div className="flex flex-col h-[100dvh]">
      <Header title="Conversas ao vivo" subtitle="Central de mensagens" />

      <div className="flex flex-1 overflow-hidden">
        {/* Lista de conversas */}
        <div className={`w-full md:w-80 flex-col border-r flex-shrink-0 ${selected || qr ? "hidden md:flex" : "flex"}`} style={{ background: "var(--card)", borderColor: "var(--border)" }}>
          <div className="p-3 border-b" style={{ borderColor: "var(--border)" }}>
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl" style={{ background: "var(--secondary)" }}>
              <Search size={14} style={{ color: "var(--muted-foreground)" }} />
              <input placeholder="Buscar conversa..." value={search} onChange={(e) => setSearch(e.target.value)} className="flex-1 bg-transparent outline-none text-base md:text-sm" style={{ color: "var(--foreground)" }} />
            </div>
          </div>

          {isDiretor && (
            <div className="px-3 py-2 border-b flex flex-col gap-1.5" style={{ borderColor: "var(--border)" }}>
              <button onClick={() => connect(false)} disabled={connecting} className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium" style={{ background: "var(--primary)18", color: "var(--primary)" }}>
                {connecting ? <Loader2 size={12} className="animate-spin" /> : <QrCode size={12} />}
                Conectar WhatsApp (QR Code)
              </button>
              <button onClick={() => connect(true)} disabled={connecting} className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium" style={{ background: "var(--secondary)", color: "var(--muted-foreground)" }} title="Use quando trocou de número ou quando parou de enviar/receber">
                <RefreshCw size={12} /> Reconectar do zero (novo número)
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto">
            {list.map((conv) => (
              <button key={conv.id} onClick={() => setSelectedId(conv.id)} className="w-full flex items-center gap-3 p-3 text-left border-b" style={{ background: selectedId === conv.id ? "var(--secondary)" : "transparent", borderColor: "var(--border)" }}>
                <div className="relative flex-shrink-0">
                  {conv.contactAvatar ? (
                    <img src={conv.contactAvatar} alt="" className="w-10 h-10 rounded-full object-cover" />
                  ) : (
                    <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold" style={{ background: "var(--primary)", color: "white" }}>
                      {initials(displayName(conv))}
                    </div>
                  )}
                  {conv.unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-xs flex items-center justify-center" style={{ background: "#22c55e", color: "white" }}>{conv.unreadCount}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate flex items-center gap-1.5" style={{ color: "var(--foreground)" }}>
                    <span className="truncate">{displayName(conv)}</span>
                    <SelosLead conv={conv} />
                  </div>
                  <div className="text-xs truncate" style={{ color: "var(--muted-foreground)" }}>{conv.lastMessage}</div>
                  {(() => {
                    // Mesmo estágio do Kanban (status do lead), não a etiqueta salva.
                    const et = etiquetas.find((e) => e.key === estagioAtual(conv));
                    return et ? (
                      <div className="flex gap-1 mt-1">
                        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: et.color }} title={et.label} />
                      </div>
                    ) : null;
                  })()}
                </div>
              </button>
            ))}
            {list.length === 0 && (
              <p className="text-sm text-center py-8" style={{ color: "var(--muted-foreground)" }}>Nenhuma conversa ainda.</p>
            )}
          </div>
        </div>

        {/* Área de chat */}
        {qr ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4" style={{ color: "var(--foreground)" }}>
            <h3 className="font-semibold">Escaneie o QR Code no seu WhatsApp</h3>
            {qr.startsWith("data:") || qr.length > 100 ? (
              <img src={qr.startsWith("data:") ? qr : `data:image/png;base64,${qr}`} alt="QR Code" className="w-64 h-64 rounded-xl border" style={{ borderColor: "var(--border)" }} />
            ) : (
              <code className="text-xs p-4 rounded-xl" style={{ background: "var(--secondary)" }}>{qr}</code>
            )}
            <button onClick={() => setQr(null)} className="text-sm" style={{ color: "var(--primary)" }}>Fechar</button>
          </div>
        ) : selected ? (
          <div className="flex-1 flex flex-col min-w-0">
            <div className="h-16 flex items-center gap-3 px-3 md:px-4 border-b" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
              <button onClick={voltarParaLista} className="md:hidden w-9 h-9 -ml-1 rounded-xl flex items-center justify-center flex-shrink-0" style={{ color: "var(--foreground)" }} title="Voltar" aria-label="Voltar para as conversas">
                <ArrowLeft size={20} />
              </button>
              {selected.contactAvatar ? (
                <img src={selected.contactAvatar} alt="" className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
              ) : (
                <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0" style={{ background: "var(--primary)", color: "white" }}>
                  {initials(displayName(selected))}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm truncate flex items-center gap-1.5" style={{ color: "var(--foreground)" }}>
                  <span className="truncate">{displayName(selected)}</span>
                  <SelosLead conv={selected} />
                  {selected.lead?.empreendimento && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full truncate max-w-[220px]" style={{ background: "var(--secondary)", color: "var(--foreground)", border: "1px solid var(--border)" }} title={`Empreendimento: ${selected.lead.empreendimento}`}>
                      🏢 {selected.lead.empreendimento}
                    </span>
                  )}
                </div>
                <div className="text-xs truncate" style={{ color: "var(--muted-foreground)" }}>
                  {/* Número do cliente (Rodrigo 02/12). */}
                  {(() => {
                    const d = digitosDoCliente(selected);
                    if (!d) return null;
                    const fone = d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d;
                    // Clicar no número abre a conversa direto no WhatsApp (Rodrigo 02/12).
                    return (
                      <span>
                        📱{" "}
                        <a href={linkWhatsapp(d)} target="_blank" rel="noopener noreferrer" title="Abrir no WhatsApp" className="underline" style={{ color: "#22c55e", fontWeight: 700 }}>
                          {fone}
                        </a>{" "}
                        ·{" "}
                      </span>
                    );
                  })()}
                  Atendente: {selected.assignedTo?.name ?? "não atribuído"}
                  {(() => {
                    const a = (teamUsers ?? []).find((u) => u.id === selected.assignedToId);
                    const ger = a?.managerId ? (teamUsers ?? []).find((u) => u.id === a.managerId)?.name : null;
                    return ger ? <span> · Gerente de vendas: <strong style={{ color: "var(--foreground)" }}>{ger.split(" ").slice(0, 2).join(" ")}</strong></span> : null;
                  })()}
                  {/* Data de entrada do lead: só o Diretor vê. */}
                  {isDiretor && selected.lead?.createdAt && (
                    <span> · Entrada do lead: <strong style={{ color: "var(--foreground)" }}>{new Date(selected.lead.createdAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</strong></span>
                  )}
                </div>
              </div>
              {podeNaoLead && (
                <button
                  onClick={() => marcarNaoLead(selected.id)}
                  disabled={naoLeadBusy}
                  title="Contato pessoal — remover do CRM e não virar lead"
                  className="text-xs px-2.5 py-1.5 rounded-lg border flex-shrink-0 disabled:opacity-60"
                  style={{ borderColor: "var(--border)", color: "var(--muted-foreground)", background: "var(--secondary)" }}
                >
                  {naoLeadBusy ? "…" : "Não é lead"}
                </button>
              )}
            </div>

            {/* Etiqueta = estágio do funil (lista suspensa). Move o card no Kanban. */}
            <div className="flex items-center gap-2 px-3 md:px-4 py-2 border-b flex-wrap" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
              <span className="text-xs flex-shrink-0" style={{ color: "var(--muted-foreground)" }}>Etiqueta:</span>
              <select
                value={estagioAtual(selected)}
                onChange={(e) => setEtiqueta(selected, e.target.value)}
                disabled={setEtiquetas.isPending}
                className="text-sm px-2 py-1.5 rounded-lg border outline-none disabled:opacity-50"
                style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }}
              >
                <option value="">— Sem etiqueta —</option>
                {etiquetas.map((et) => (
                  <option key={et.key} value={et.key}>{et.emoji ? `${et.emoji} ` : ""}{et.label}</option>
                ))}
              </select>
              {(() => {
                const atual = etiquetas.find((e) => e.key === estagioAtual(selected));
                return atual ? (
                  <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ background: atual.color, color: "white" }}>
                    {atual.emoji ? `${atual.emoji} ` : ""}{atual.label}
                  </span>
                ) : null;
              })()}
            </div>

            {/* Transferir a conversa (e o lead junto) para outro corretor — tudo dentro
                do K1. O histórico fica; o cliente continua no WhatsApp dele. */}
            {(teamUsers ?? []).length > 0 && (
              <div className="flex items-center gap-2 px-4 py-2 border-b flex-wrap" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
                <span className="text-xs flex-shrink-0" style={{ color: "var(--muted-foreground)" }}>Transferir para:</span>
                <select
                  value={selected.assignedToId ?? ""}
                  onChange={(e) => assign.mutate({ conversationId: selected.id, userId: e.target.value || null })}
                  disabled={assign.isPending}
                  className="text-sm px-2 py-1.5 rounded-lg border outline-none disabled:opacity-50"
                  style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }}
                  title="Transferir a conversa e o lead"
                >
                  <option value="">— Sem atendente —</option>
                  {(teamUsers ?? []).map((u) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
                <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                  A conversa (com histórico) e o lead vão junto.
                </span>
              </div>
            )}

            <AtenderPeloCelular conv={selected} />

            <DocRequestPanel
              conversationId={selected.id}
              clientName={displayName(selected)}
              clientPhone={selected.remoteJid}
              leadId={selected.leadId}
            />

            <div className="flex-1 overflow-y-auto p-3 md:p-4 space-y-3" style={{ background: "var(--background)" }}>
              {/* Formulário/anúncio do lead (Rodrigo 07/12): SÓ a equipe vê — não vai pro cliente. */}
              {(() => {
                const obs = selected?.lead?.observacoes || "";
                const i = obs.indexOf("Respostas do formulário:");
                if (i < 0) return null;
                const linhas = obs.slice(i + 24).split("\n").map((l) => l.trim()).filter((l) => /^[^:]{2,80}:\s*\S/.test(l));
                if (!linhas.length) return null;
                return (
                  <div className="mx-auto max-w-[520px] rounded-xl px-4 py-3 text-sm" style={{ background: "rgba(217,173,85,.10)", border: "1px solid rgba(217,173,85,.45)" }}>
                    <p className="font-semibold mb-1" style={{ color: "#f1d38f" }}>
                      📋 Formulário do anúncio{selected?.lead?.campanha ? ` · ${selected.lead.campanha}` : ""}
                      <span className="ml-2 text-xs font-normal opacity-70">(só a equipe vê)</span>
                    </p>
                    {linhas.map((l) => {
                      const [p, ...r] = l.split(":");
                      return (
                        <p key={l} className="leading-relaxed">
                          <span className="opacity-70">{p}:</span> <strong>{r.join(":").trim()}</strong>
                        </p>
                      );
                    })}
                  </div>
                );
              })()}
              {(thread?.messages ?? []).map((msg, idx, todas) => (
                <div key={msg.id} className={`flex ${msg.direction === "out" ? "justify-end" : "justify-start"}`}>
                  <div className="max-w-[85%] md:max-w-[70%] rounded-2xl px-3 md:px-4 py-2.5 break-words" style={{ background: msg.direction === "out" ? "var(--primary)" : "var(--card)", color: msg.direction === "out" ? "white" : "var(--foreground)" }}>
                    {msg.direction === "out" && msg.isAI && (
                      <div className="flex items-center gap-1 mb-1 opacity-70 text-xs"><Bot size={10} /><span>K1 AI</span></div>
                    )}
                    {/* Anúncio: cartão na mensagem que veio dele (ou na 1ª do cliente, se a conversa veio de anúncio). */}
                    {msg.direction === "in" &&
                      (msg.adPreview || (selected?.fromAd && idx === todas.findIndex((m) => m.direction === "in") && !todas.some((m) => m.adPreview))) && (
                        <CartaoAnuncio
                          preview={msg.adPreview}
                          plataforma={plataforma(selected?.lead?.origem)?.label}
                          campanha={selected?.lead?.campanha}
                          empreendimento={selected?.lead?.empreendimento}
                          fotoEmpreendimento={fotoDoEmpreendimento(selected?.lead?.empreendimento)}
                        />
                      )}
                    {msg.hasMedia && (
                      <div
                        className={`mb-1 ${msg.mediaType !== "audio" && selected?.leadId ? "cursor-grab" : ""}`}
                        // Arrastar a foto/PDF pra gaveta "Pasta do cliente" salva nos documentos (08/12).
                        draggable={msg.mediaType !== "audio" && !!selected?.leadId}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("application/x-k1-mensagem", msg.id);
                          e.dataTransfer.effectAllowed = "copy";
                        }}
                        title={msg.mediaType !== "audio" && selected?.leadId ? "Arraste para a Pasta do cliente" : undefined}
                      >
                        <Midia msg={msg} />
                      </div>
                    )}
                    {/* Foto/PDF do cliente → pasta de documentos dele (aba Documentos, 08/12). */}
                    {msg.hasMedia && msg.mediaType !== "audio" && selected?.leadId && (
                      <select
                        value=""
                        onChange={async (e) => {
                          const tipo = e.target.value;
                          if (!tipo) return;
                          try {
                            await api.post(`/documents/da-mensagem/${msg.id}`, { tipo });
                            alert("✅ Salvo na pasta de documentos do cliente (aba Documentos).");
                          } catch (err) {
                            alert(getApiErrorMessage(err, "Não consegui salvar nos documentos."));
                          }
                        }}
                        className="mb-1 text-xs rounded-md px-1 py-0.5 bg-black/20 cursor-pointer"
                        aria-label="Salvar nos documentos do cliente"
                      >
                        <option value="">📁 Salvar nos documentos…</option>
                        {TIPOS_DOC.map((t) => (
                          <option key={t.key} value={t.key}>{t.label}</option>
                        ))}
                      </select>
                    )}
                    {/* Mostra o texto quando não é mídia baixada, ou como legenda de imagem/vídeo. */}
                    {(!msg.hasMedia ||
                      ((msg.mediaType === "image" || msg.mediaType === "video") &&
                        !/^(📷|🎥)/.test(msg.content))) && (
                      <p className="text-sm leading-relaxed whitespace-pre-line">{msg.content}</p>
                    )}
                    {/* Áudio transcrito: mostra o que o cliente falou (dá pra traduzir). */}
                    {msg.hasMedia && msg.mediaType === "audio" && /^🎤 Áudio: /.test(msg.content || "") && (
                      <p className="text-sm leading-relaxed whitespace-pre-line">{msg.content}</p>
                    )}
                    {traducoes[msg.id] && (
                      <p className="text-sm leading-relaxed whitespace-pre-line mt-1 pt-1 border-t italic" style={{ borderColor: "var(--border)", color: "#38bdf8" }}>
                        🌐 {traducoes[msg.id]}
                      </p>
                    )}
                    <p className="text-xs mt-1 opacity-60 text-right">
                      {(msg.direction === "in" || pareceEstrangeiro(msg.content)) && (!msg.hasMedia || /^🎤 Áudio: /.test(msg.content || "") || !/^(📷|🎥|📄|🎤)/.test(msg.content || "")) && !!msg.content?.trim() && (
                        <button
                          type="button"
                          disabled={traduzindo === msg.id}
                          onClick={async () => {
                            if (traducoes[msg.id]) return setTraducoes(({ [msg.id]: _, ...resto }) => resto);
                            const t = await traduzir(msg.id, msg.content.replace(/^🎤 Áudio: "?|"$/g, ""));
                            if (t) setTraducoes((v) => ({ ...v, [msg.id]: t }));
                          }}
                          className="underline mr-2 disabled:opacity-50"
                          title="Traduzir para português"
                        >
                          {traduzindo === msg.id ? "traduzindo…" : traducoes[msg.id] ? "🌐 Ocultar tradução" : "🌐 Traduzir"}
                        </button>
                      )}
                      {msg.direction === "out" && !msg.hasMedia && Date.now() - new Date(msg.createdAt).getTime() < 15 * 60_000 && (
                        <button
                          type="button"
                          onClick={async () => {
                            const novo = window.prompt("Editar mensagem (o cliente vê o texto novo no WhatsApp):", msg.content);
                            if (novo == null || !novo.trim() || novo.trim() === msg.content.trim()) return;
                            try {
                              await api.post("/whatsapp/edit", { messageId: msg.id, text: novo.trim() });
                              await qc.invalidateQueries({ queryKey: ["conversations", selected.id, "messages"] });
                            } catch (e) {
                              alert(getApiErrorMessage(e));
                            }
                          }}
                          className="underline mr-2"
                          title="Editar (até 15 min depois de enviar)"
                        >
                          ✏️ Editar
                        </button>
                      )}
                      {/* Diretor apaga (09/12): nossa → some também no WhatsApp do cliente; do cliente → só do K1. */}
                      {isDiretor && (
                        <button
                          type="button"
                          onClick={async () => {
                            const aviso = msg.direction === "out"
                              ? "Apagar esta mensagem PRA TODOS? Some também no WhatsApp do cliente. Não dá pra desfazer."
                              : "Apagar esta mensagem do cliente? O WhatsApp não deixa apagar no celular dele — ela some só do K1. Não dá pra desfazer.";
                            if (!window.confirm(aviso)) return;
                            try {
                              await api.post("/whatsapp/apagar-mensagem", { messageId: msg.id });
                              await qc.invalidateQueries({ queryKey: ["conversations", selected.id, "messages"] });
                              qc.invalidateQueries({ queryKey: ["conversations"] });
                            } catch (e) {
                              alert(getApiErrorMessage(e));
                            }
                          }}
                          className="underline mr-2"
                          title={msg.direction === "out" ? "Apagar pra todos (inclusive o cliente)" : "Apagar do K1"}
                        >
                          🗑️ Apagar
                        </button>
                      )}
                      {/* Quem enviou (09/12) — o backend só manda pro Diretor. */}
                      {(msg as any).enviadoPor && <span className="mr-1 font-semibold">por {String((msg as any).enviadoPor).trim().split(" ")[0]} ·</span>}
                      {msg.editadaEm && <span className="mr-1">editada ·</span>}
                      {/* Dia + data + hora (Rodrigo 08/12: "enviou no sábado, coloca data e horário"). */}
                      {new Date(msg.createdAt)
                        .toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
                        .replace(".,", ",")}
                    </p>
                  </div>
                </div>
              ))}
              {(thread?.messages ?? []).length === 0 && (
                <p className="text-sm text-center py-8" style={{ color: "var(--muted-foreground)" }}>Sem mensagens.</p>
              )}
            </div>

            {/* 3 mensagens prontas pra editar na hora da transferência (Rodrigo 02/12): aparecem enquanto
                ninguém da equipe escreveu (só a IA / os avisos automáticos), ou pelo botão 💬. Clicar põe na caixa pra editar. */}
            {(() => {
              const auto = (t: string) => /especialista \*|Recebemos seu (contato|cadastro)/.test(t);
              const ninguemEscreveu = !(thread?.messages ?? []).some((m) => m.direction === "out" && !m.isAI && !auto(m.content || ""));
              if (gravando || message.trim() || !(verProntas || ninguemEscreveu)) return null;
              const primeiro = (s?: string | null) => {
                const p = (s || "").trim().split(/\s+/)[0] || "";
                return p && /[a-zà-ú]/i.test(p) ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : "";
              };
              const cli = primeiro(selected.lead?.name || displayName(selected));
              const eu = primeiro(getStoredUser()?.name);
              const emp = selected.lead?.empreendimento;
              const oi = cli ? `Olá, ${cli}!` : "Olá!";
              const prontas = [
                `${oi} Tudo bem? Aqui é ${eu || "o especialista"}, da Kayser 😊 Vou te acompanhar a partir de agora${emp ? ` no *${emp}*` : ""}. Posso te fazer umas perguntas rápidas pra te mostrar as melhores opções?`,
                `${cli ? `Oi, ${cli}!` : "Oi!"} Sou ${eu || "o especialista"}, da Kayser. Me conta: você está procurando pra *morar* ou pra *investir*?`,
                `${cli ? `${cli}, que` : "Que"} tal conhecer o decorado pessoalmente? Tenho horários essa semana no stand${emp ? ` do *${emp}*` : ""}. Qual dia fica melhor pra você?`,
              ];
              return (
                <div className="px-2 md:px-3 pt-2 flex flex-col gap-1.5 border-t" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
                  <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>💬 Mensagens prontas — clique, edite e envie:</div>
                  {prontas.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setMessage(p);
                        setVerProntas(false);
                      }}
                      className="text-left text-xs px-3 py-2 rounded-xl border hover:opacity-80"
                      style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              );
            })()}

            <div className="p-2 md:p-3 border-t flex items-end gap-2 relative" style={{ background: "var(--card)", borderColor: "var(--border)", paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}>
              {showEmojis && (
                <div
                  className="absolute bottom-16 left-3 z-20 p-2 rounded-xl border shadow-lg grid grid-cols-10 gap-1 w-[320px]"
                  style={{ background: "var(--card)", borderColor: "var(--border)" }}
                >
                  {EMOJIS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => { setMessage((m) => m + e); setShowEmojis(false); }}
                      className="text-lg leading-none p-1 rounded hover:opacity-70"
                    >
                      {e}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowEmojis((v) => !v)}
                title="Emojis"
                className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: "var(--secondary)", color: "var(--muted-foreground)" }}
              >
                <Smile size={18} />
              </button>

              <button
                type="button"
                onClick={() => setVerProntas((v) => !v)}
                title="Mensagens prontas"
                className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-base"
                style={{ background: verProntas ? "var(--primary)" : "var(--secondary)" }}
              >
                💬
              </button>

              {/* Anexo: imagem, PDF ou Excel */}
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*,.mp4,.mov,application/pdf,.pdf,.xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={sendMedia.isPending}
                title="Anexar imagem, PDF ou Excel"
                className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 disabled:opacity-50"
                style={{ background: "var(--secondary)", color: "var(--muted-foreground)" }}
              >
                {sendMedia.isPending ? <Loader2 size={18} className="animate-spin" /> : <Paperclip size={18} />}
              </button>

              {gravando ? (
                <>
                  <div className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-sm flex items-center gap-2" style={{ background: "var(--secondary)", borderColor: "#ef444466", color: "var(--foreground)" }}>
                    <span className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ background: "#ef4444" }} />
                    Gravando… {String(Math.floor(segundos / 60))}:{String(segundos % 60).padStart(2, "0")}
                  </div>
                  <button onClick={() => pararGravacao(false)} title="Cancelar áudio" className="w-10 h-10 md:w-9 md:h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "var(--secondary)", color: "#ef4444" }}>
                    <Trash2 size={16} />
                  </button>
                  <button onClick={() => pararGravacao(true)} title="Enviar áudio" className="w-10 h-10 md:w-9 md:h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "var(--primary)", color: "white" }}>
                    <Send size={16} />
                  </button>
                </>
              ) : (
                <>
                  {/* Enter envia; Shift+Enter quebra a linha (igual WhatsApp Web). */}
                  <textarea
                    ref={caixaRef}
                    rows={1}
                    placeholder="Digite uma mensagem... (Shift+Enter pula linha)"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-base md:text-sm outline-none resize-none overflow-y-auto leading-snug"
                    style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)", maxHeight: 160 }}
                  />
                  {/* Traduz o que o corretor escreveu para o idioma do cliente (confere e envia). */}
                  {message.trim() && (
                    <button
                      type="button"
                      disabled={traduzindo === "caixa"}
                      onClick={async () => {
                        const ultima = [...(thread?.messages ?? [])].reverse().find((m) => m.direction === "in" && /\p{L}{3}/u.test((m.content || "").replace(/^🎤 Áudio: /, "")) && !/^(📷|🎥|📄)/.test(m.content || ""));
                        if (!ultima) return alert("O cliente ainda não escreveu nada, então não sei o idioma dele.");
                        const t = await traduzir("caixa", message, ultima.content.replace(/^🎤 Áudio: "?|"$/g, ""));
                        if (t) setMessage(t);
                      }}
                      title="Traduzir para o idioma do cliente (você confere antes de enviar)"
                      className="w-10 h-10 md:w-9 md:h-9 rounded-xl flex items-center justify-center flex-shrink-0 disabled:opacity-50"
                      style={{ background: "var(--secondary)", color: "var(--muted-foreground)" }}
                    >
                      {traduzindo === "caixa" ? <Loader2 size={16} className="animate-spin" /> : <Languages size={16} />}
                    </button>
                  )}
                  {message.trim() ? (
                    <button onClick={handleSend} disabled={send.isPending} className="w-10 h-10 md:w-9 md:h-9 rounded-xl flex items-center justify-center flex-shrink-0 disabled:opacity-50" style={{ background: "var(--primary)", color: "white" }}>
                      <Send size={16} />
                    </button>
                  ) : (
                    <button onClick={comecarGravacao} disabled={sendMedia.isPending} title="Gravar áudio" className="w-10 h-10 md:w-9 md:h-9 rounded-xl flex items-center justify-center flex-shrink-0 disabled:opacity-50" style={{ background: "var(--primary)", color: "white" }}>
                      {sendMedia.isPending ? <Loader2 size={16} className="animate-spin" /> : <Mic size={16} />}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 hidden md:flex items-center justify-center" style={{ color: "var(--muted-foreground)" }}>
            Selecione uma conversa ou conecte o WhatsApp
          </div>
        )}
      </div>
    </div>
  );
}

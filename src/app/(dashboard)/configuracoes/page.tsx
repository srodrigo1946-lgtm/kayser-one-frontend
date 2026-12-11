"use client";

import { Header } from "@/components/layout/header";
import { useEffect, useState } from "react";
import { User as UserIcon, Bot, Users, Building2, Trash2, Plus, Loader2, Upload, Check, X, KeyRound, UserX, Megaphone, Copy, Search, Eye, EyeOff } from "lucide-react";
import { useRef } from "react";
import { getStoredUser } from "@/lib/auth";
import { api, getApiErrorMessage, API_URL } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import { useMarca, corDoTexto } from "@/hooks/use-marca";
import { useUpdateProfile, useUploadAvatar, avatarUrl } from "@/hooks/use-profile";
import { useMe, useSetRecoveryCode } from "@/hooks/use-recovery";
import { useKnowledge, useCreateKnowledge, useDeleteKnowledge, useUploadKnowledge } from "@/hooks/use-knowledge";
import { useUsers, useCreateUser, useUpdateUser, useDeactivateUser, useActivateUser, useDeleteUser, useResetPassword, usePendingUsers, useApproveUser, useRejectUser } from "@/hooks/use-users";
import type { UserRole } from "@/types";

const tabs = [
  { id: "perfil", label: "Perfil", icon: UserIcon },
  { id: "usuarios", label: "Usuários", icon: Users },
  // Serviços adicionais: só aparecem se o cliente comprou (ia = IA de resposta, meta = Anúncios Meta).
  { id: "ia", label: "Inteligência Artificial", icon: Bot, adicional: "ia" },
  { id: "integracoes", label: "Integrações", icon: Megaphone, diretorOnly: true, adicional: "meta" },
  { id: "empresa", label: "Empresa", icon: Building2 },
];

const roleLabels: Record<string, string> = {
  diretor: "Diretor",
  superintendente: "Superintendente",
  gerente_geral: "Gerente Geral",
  gerente: "Gerente",
  corretor: "Corretor",
};

// Nível na hierarquia (maior = mais alto). Um chefe válido tem nível acima do subordinado.
const ROLE_RANK: Record<string, number> = {
  diretor: 5,
  superintendente: 4,
  gerente_geral: 3,
  gerente: 2,
  corretor: 1,
};

export default function ConfiguracoesPage() {
  const [activeTab, setActiveTab] = useState("perfil");
  const isDiretor = getStoredUser()?.role === "diretor";
  const { adicionais } = useMarca();
  const visibleTabs = tabs.filter(
    (t) => (!(t as any).diretorOnly || isDiretor) && (!(t as any).adicional || !adicionais || adicionais.includes((t as any).adicional))
  );

  // Permite abrir direto numa aba via ?tab= (ex.: notificação de novo cadastro → Usuários).
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab && tabs.some((t) => t.id === tab)) setActiveTab(tab);
  }, []);

  return (
    <div>
      <Header title="Configurações" subtitle="Gerencie sua conta e preferências" />
      <div className="p-4 lg:p-6 flex gap-6">
        <div className="w-56 shrink-0 rounded-2xl border p-2 h-fit" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
          {visibleTabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-left mb-0.5"
              style={{
                background: activeTab === id ? "var(--secondary)" : "transparent",
                color: activeTab === id ? "var(--foreground)" : "var(--muted-foreground)",
              }}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>

        {/* min-w-0: conteúdo comprido (chave, nome de arquivo) não estica a página nem cobre o menu (01/12). */}
        <div className="flex-1 min-w-0 space-y-4">
          {activeTab === "perfil" && <ProfileForm />}
          {activeTab === "perfil" && <RecoveryCodeCard />}

          {activeTab === "ia" && <IaSettings />}
          {activeTab === "integracoes" && isDiretor && <MetaIntegrationCard />}
          {activeTab === "usuarios" && (
            <>
              <PendingApprovals />
              <UsersManager />
            </>
          )}

          {activeTab === "empresa" &&
            (isDiretor ? (
              <MarcaCard />
            ) : (
              <Card title="Empresa">
                <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
                  O nome, a cor e o logo da empresa são definidos pelo Diretor.
                </p>
              </Card>
            ))}
        </div>
      </div>
    </div>
  );
}

/** Marca própria (white-label): nome, cor e logo da imobiliária. Só o Diretor muda. */
function MarcaCard() {
  const { data: settings } = useSettings();
  const update = useUpdateSettings();
  const marca = useMarca();
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState("#facc15");
  const [msg, setMsg] = useState("");
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef<HTMLInputElement | null>(null);
  const [versaoLogo, setVersaoLogo] = useState(0);

  useEffect(() => {
    if (!settings) return;
    setNome((settings as any).marcaNome || "");
    setCor((settings as any).marcaCor || "#facc15");
  }, [settings]);

  const temLogo = !!(settings as any)?.hasMarcaLogo;
  const logo = temLogo ? `${API_URL}/marca/logo?v=${marca.versao}-${versaoLogo}` : null;
  const recarregar = () => setTimeout(() => window.location.reload(), 600);

  const salvar = async (padrao = false) => {
    setMsg("");
    try {
      await update.mutateAsync({ marcaNome: padrao ? "" : nome.trim(), marcaCor: padrao ? "" : cor } as any);
      setMsg("✅ Marca salva. Recarregando…");
      recarregar();
    } catch (e) {
      setMsg(getApiErrorMessage(e, "Não consegui salvar a marca."));
    }
  };

  const enviarLogo = async (f: File) => {
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return setMsg("Envie o logo em PNG, JPG ou WEBP.");
    if (f.size > 2 * 1024 * 1024) return setMsg("O logo pode ter até 2 MB.");
    setEnviando(true);
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("file", f);
      await api.post("/settings/marca-logo", fd);
      setVersaoLogo((v) => v + 1);
      setMsg("✅ Logo enviado. Recarregando…");
      recarregar();
    } catch (e) {
      setMsg(getApiErrorMessage(e, "Não consegui enviar o logo."));
    } finally {
      setEnviando(false);
    }
  };

  const tirarLogo = async () => {
    await api.delete("/settings/marca-logo").catch(() => null);
    setMsg("Logo removido. Recarregando…");
    recarregar();
  };

  return (
    <Card title="Marca da empresa">
      <p className="text-sm mb-4" style={{ color: "var(--muted-foreground)" }}>
        Nome, cor e logo que aparecem no sistema, na tela de login e no app do celular. Em branco = K1.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm" style={{ color: "var(--foreground)" }}>
          Nome da empresa
          <input
            value={nome}
            maxLength={60}
            onChange={(e) => setNome(e.target.value)}
            placeholder="K1"
            className="mt-1 w-full px-3 py-2 rounded-xl border text-sm"
            style={{ background: "var(--background)", borderColor: "var(--border)", color: "var(--foreground)" }}
          />
        </label>
        <label className="text-sm" style={{ color: "var(--foreground)" }}>
          Cor principal
          <div className="mt-1 flex items-center gap-2">
            <input type="color" value={cor} onChange={(e) => setCor(e.target.value)} className="w-12 h-10 rounded-lg border" style={{ borderColor: "var(--border)" }} />
            <span className="text-xs font-mono" style={{ color: "var(--muted-foreground)" }}>{cor}</span>
          </div>
        </label>
      </div>

      <div className="mt-4 flex items-center gap-3 flex-wrap">
        <div className="w-14 h-14 rounded-xl border flex items-center justify-center overflow-hidden" style={{ borderColor: "var(--border)", background: "white" }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="logo" className="w-full h-full object-contain" />
          ) : (
            <Building2 size={22} color="#0a0a0a" />
          )}
        </div>
        <input ref={arquivo} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && enviarLogo(e.target.files[0])} />
        <button onClick={() => arquivo.current?.click()} disabled={enviando} className="px-3 py-2 rounded-xl text-sm border flex items-center gap-2 disabled:opacity-60" style={{ borderColor: "var(--border)", color: "var(--foreground)" }}>
          {enviando ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {temLogo ? "Trocar logo" : "Enviar logo"}
        </button>
        {temLogo && (
          <button onClick={tirarLogo} className="px-3 py-2 rounded-xl text-sm" style={{ color: "#ef4444" }}>
            Tirar logo
          </button>
        )}
        <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>PNG, JPG ou WEBP, até 2 MB (quadrado fica melhor).</span>
      </div>

      {/* Prévia */}
      <div className="mt-5 p-3 rounded-xl flex items-center gap-3" style={{ background: "#0a0a0a" }}>
        <div className="w-9 h-9 rounded-xl flex items-center justify-center overflow-hidden" style={{ background: logo ? "white" : cor }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="w-full h-full object-contain" />
          ) : (
            <Building2 size={18} color={corDoTexto(cor)} />
          )}
        </div>
        <span className="font-bold text-sm text-white">{nome.trim() || "K1"}</span>
        <span className="ml-auto px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: cor, color: corDoTexto(cor) }}>
          Botão de exemplo
        </span>
      </div>

      <div className="mt-4 flex gap-2 items-center flex-wrap">
        <button onClick={() => salvar(false)} disabled={update.isPending} className="px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-60" style={{ background: cor, color: corDoTexto(cor) }}>
          {update.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Salvar marca
        </button>
        <button onClick={() => salvar(true)} disabled={update.isPending} className="px-3 py-2 rounded-xl text-sm" style={{ color: "var(--muted-foreground)" }}>
          Voltar pro padrão K1
        </button>
        {msg && <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>{msg}</span>}
      </div>
    </Card>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border p-6" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
      <h3 className="font-semibold mb-6" style={{ color: "var(--foreground)" }}>{title}</h3>
      {children}
    </div>
  );
}

function ProfileForm() {
  const stored = getStoredUser();
  const update = useUpdateProfile();
  const uploadAvatar = useUploadAvatar();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(stored?.name ?? "");
  const [phone, setPhone] = useState(stored?.phone ?? "");
  const [whatsapp, setWhatsapp] = useState(stored?.whatsapp ?? "");
  const [hasAvatar, setHasAvatar] = useState<boolean>(!!stored?.avatar);
  const [version, setVersion] = useState<number>(0);
  const [feedback, setFeedback] = useState("");

  // Envia a foto real (arquivo de imagem) para o servidor.
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback("");
    try {
      await uploadAvatar.mutateAsync(file);
      setHasAvatar(true);
      setVersion(Date.now()); // cache-bust para recarregar a imagem
      setFeedback("Foto atualizada.");
    } catch (err) {
      setFeedback(getApiErrorMessage(err, "Falha ao enviar a foto."));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = async () => {
    setFeedback("");
    try {
      await update.mutateAsync({ name, phone, whatsapp });
      setFeedback("Perfil atualizado.");
    } catch (err) {
      setFeedback(getApiErrorMessage(err, "Falha ao salvar o perfil."));
    }
  };

  return (
    <Card title="Informações do Perfil">
      <div className="flex items-center gap-4 mb-6">
        <div className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold overflow-hidden" style={{ background: "var(--primary)", color: "white" }}>
          {hasAvatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl(stored?.id, version)} alt="avatar" className="w-full h-full object-cover" />
          ) : (
            (stored?.name ?? "?").split(" ").map((n) => n[0]).slice(0, 2).join("")
          )}
        </div>
        <div>
          <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
          <button onClick={() => fileRef.current?.click()} disabled={uploadAvatar.isPending} className="px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60" style={{ background: "var(--primary)", color: "white" }}>
            {uploadAvatar.isPending && <Loader2 size={16} className="animate-spin" />}
            Alterar foto
          </button>
          <p className="text-xs mt-2" style={{ color: "var(--muted-foreground)" }}>Envie uma imagem (JPG ou PNG).</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Nome" value={name} onChange={setName} />
        <Field label="Telefone" value={phone} onChange={setPhone} />
        <Field label="WhatsApp" value={whatsapp} onChange={setWhatsapp} />
        <div>
          <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>Cargo</label>
          <div className="px-3 py-2.5 rounded-xl border text-sm" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--muted-foreground)" }}>
            {roleLabels[stored?.role ?? ""] ?? "—"}
          </div>
        </div>
      </div>

      {feedback && <p className="text-sm mt-4" style={{ color: "var(--muted-foreground)" }}>{feedback}</p>}
      <button onClick={save} disabled={update.isPending} className="mt-6 px-6 py-2.5 rounded-xl text-sm font-medium disabled:opacity-60 inline-flex items-center gap-2" style={{ background: "var(--primary)", color: "white" }}>
        {update.isPending && <Loader2 size={16} className="animate-spin" />}
        Salvar alterações
      </button>
    </Card>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none"
        style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }}
      />
    </div>
  );
}

/* ---------------- Código de recuperação do Diretor ---------------- */
function RecoveryCodeCard() {
  const stored = getStoredUser();
  const { data: me } = useMe();
  const setCodeMut = useSetRecoveryCode();
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [feedback, setFeedback] = useState("");

  if (stored?.role !== "diretor") return null;

  const save = async () => {
    setFeedback("");
    if (code.length < 6) { setFeedback("O código precisa ter pelo menos 6 caracteres."); return; }
    if (code !== confirm) { setFeedback("Os códigos não conferem."); return; }
    try {
      await setCodeMut.mutateAsync(code);
      setCode(""); setConfirm("");
      setFeedback("Código de recuperação salvo! Guarde-o em local seguro.");
    } catch (err) {
      setFeedback(getApiErrorMessage(err, "Falha ao salvar."));
    }
  };

  return (
    <Card title="Código de recuperação (Diretor)">
      <p className="text-sm mb-4" style={{ color: "var(--muted-foreground)" }}>
        Como você está no topo, ninguém pode redefinir sua senha. Cadastre um <strong>código de recuperação</strong> secreto:
        se esquecer a senha, use ele no login (em &quot;Esqueceu a senha?&quot;) para criar uma nova.
        {me?.hasRecoveryCode && <span style={{ color: "#22c55e" }}> ✅ Já configurado.</span>}
      </p>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>Novo código (mín. 6)</label>
          <input type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="new-password" name="kayser-recovery-code" placeholder="••••••" className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }} />
        </div>
        <div>
          <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>Confirmar código</label>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" name="kayser-recovery-confirm" placeholder="••••••" className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }} />
        </div>
      </div>
      {feedback && <p className="text-sm mt-4" style={{ color: "var(--muted-foreground)" }}>{feedback}</p>}
      <button onClick={save} disabled={setCodeMut.isPending} className="mt-5 px-6 py-2.5 rounded-xl text-sm font-medium disabled:opacity-60 inline-flex items-center gap-2" style={{ background: "var(--primary)", color: "white" }}>
        {setCodeMut.isPending && <Loader2 size={16} className="animate-spin" />}
        Salvar código
      </button>
    </Card>
  );
}

/* ---------------- IA ---------------- */
function IaSettings() {
  const { data: settings } = useSettings();
  const update = useUpdateSettings();
  const [provider, setProvider] = useState("anthropic");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [masterPrompt, setMasterPrompt] = useState("");
  const [aiAutoReply, setAiAutoReply] = useState(true);
  const [aiReplyGroups, setAiReplyGroups] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (settings) {
      setProvider(settings.aiProvider);
      setModel(settings.aiModel ?? "");
      setMasterPrompt(settings.masterPrompt ?? "");
      setAiAutoReply(settings.aiAutoReply);
      setAiReplyGroups(settings.aiReplyGroups);
    }
  }, [settings]);

  const save = async () => {
    setFeedback("");
    try {
      const payload: any = { aiProvider: provider, aiModel: model, masterPrompt, aiAutoReply, aiReplyGroups };
      if (apiKey) payload.aiApiKey = apiKey;
      await update.mutateAsync(payload);
      setApiKey("");
      setFeedback("Configurações salvas com sucesso.");
    } catch (err) {
      setFeedback(getApiErrorMessage(err, "Falha ao salvar. Apenas o Diretor pode alterar."));
    }
  };

  return (
    <div className="space-y-4">
      <Card title="IA da empresa (reserva)">
        <p className="text-sm mb-4" style={{ color: "var(--muted-foreground)" }}>
          Chave usada por quem <strong>não</strong> configurou a própria IA. Cada cargo pode cadastrar
          a sua em <strong>IA Agente → Minha IA</strong>; sem isso, cai nesta chave da empresa.
        </p>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>Provedor</label>
            <select value={provider} onChange={(e) => setProvider(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }}>
              <option value="anthropic">Anthropic Claude</option>
              <option value="openai">OpenAI GPT</option>
              <option value="gemini">Google Gemini</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>Modelo (opcional)</label>
            <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="ex: claude-sonnet-5 (padrão)" autoComplete="off" name="kayser-company-ai-model" className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }} />
          </div>
        </div>
        <div className="mt-4">
          <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>
            API Key {settings?.hasApiKey && <span style={{ color: "#22c55e" }}>(já configurada — preencha para trocar)</span>}
          </label>
          <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-..." autoComplete="new-password" name="kayser-company-ai-key" className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }} />
        </div>
        <div className="mt-4">
          <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>Prompt mestre (opcional — sobrescreve o padrão)</label>
          <textarea value={masterPrompt} onChange={(e) => setMasterPrompt(e.target.value)} rows={5} className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }} />
        </div>
        <div className="grid grid-cols-2 gap-4 mt-4 items-end">
          <Toggle label="Resposta automática" checked={aiAutoReply} onChange={setAiAutoReply} />
          <Toggle label="IA responde em grupos" checked={aiReplyGroups} onChange={setAiReplyGroups} />
        </div>
        {feedback && <p className="text-sm mt-4" style={{ color: "var(--muted-foreground)" }}>{feedback}</p>}
        <button onClick={save} disabled={update.isPending} className="mt-6 px-6 py-2.5 rounded-xl text-sm font-medium disabled:opacity-60 inline-flex items-center gap-2" style={{ background: "var(--primary)", color: "white" }}>
          {update.isPending && <Loader2 size={16} className="animate-spin" />}
          Salvar configurações
        </button>
      </Card>

      <FollowupSettings />
      <KnowledgeManager />
    </div>
  );
}

/* ---------------- Integração Meta (anúncio/formulário) — só Diretor ---------------- */
function MetaIntegrationCard() {
  const { data: settings } = useSettings();
  const update = useUpdateSettings();
  const [pageToken, setPageToken] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  // 👁 Mostrar: busca a chave salva (só Diretor) e exibe no campo.
  const [ver, setVer] = useState<{ verify: boolean; page: boolean }>({ verify: false, page: false });
  const mostrar = async (qual: "verify" | "page") => {
    if (ver[qual]) {
      setVer((v) => ({ ...v, [qual]: false }));
      if (qual === "verify") setVerifyToken("");
      else setPageToken("");
      return;
    }
    const vazio = qual === "verify" ? !verifyToken : !pageToken;
    if (vazio) {
      try {
        const campo = qual === "verify" ? "metaVerifyToken" : "metaPageToken";
        const { data } = await api.get<{ valor: string }>(`/settings/segredo?campo=${campo}`);
        if (qual === "verify") setVerifyToken(data.valor);
        else setPageToken(data.valor);
      } catch (err) {
        alert(getApiErrorMessage(err, "Não consegui mostrar. Só o Diretor pode ver."));
        return;
      }
    }
    setVer((v) => ({ ...v, [qual]: true }));
  };
  const olho = (qual: "verify" | "page") => (
    <button
      type="button"
      onClick={() => mostrar(qual)}
      title={ver[qual] ? "Esconder" : "Mostrar"}
      className="px-3 rounded-xl border flex items-center"
      style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--muted-foreground)" }}
    >
      {ver[qual] ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  );
  const [feedback, setFeedback] = useState("");
  const [copiado, setCopiado] = useState(false);

  const webhookUrl = `${API_URL}/meta/leadgen`;
  const [puxando, setPuxando] = useState(false);
  const [puxarMsg, setPuxarMsg] = useState("");
  const puxarLeads = async () => {
    setPuxando(true);
    setPuxarMsg("");
    try {
      const { data } = await api.post<{ encontrados: number; novos: number; erro?: string }>("/meta/sincronizar?horas=72");
      setPuxarMsg(
        data.erro
          ? `Não consegui puxar: ${data.erro}`
          : data.novos
            ? `✅ ${data.novos} lead(s) novo(s) trazido(s) pra fila (de ${data.encontrados} no Facebook, últimas 72h).`
            : `Tudo em dia: os ${data.encontrados} lead(s) do Facebook (últimas 72h) já estão no Kayser.`
      );
    } catch (err) {
      setPuxarMsg(getApiErrorMessage(err, "Falha ao puxar os leads."));
    } finally {
      setPuxando(false);
    }
  };
  const pausado = !!settings?.whatsappPausado;
  const alternarPausa = async () => {
    const msg = pausado
      ? "Voltar ao normal? O WhatsApp central volta a enviar (IA, follow-up) e o Kayser manda a 1ª mensagem aos leads que ficaram sem contato, aos poucos."
      : "Pausar o WhatsApp central? Nada sai pelo WhatsApp (IA, follow-up, 1ª mensagem). Os leads do formulário continuam entrando na fila.";
    if (!window.confirm(msg)) return;
    try {
      await update.mutateAsync({ whatsappPausado: !pausado } as any);
    } catch (err) {
      alert(getApiErrorMessage(err, "Falha ao alterar. Apenas o Diretor pode."));
    }
  };

  const copiar = () => {
    navigator.clipboard?.writeText(webhookUrl);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1500);
  };

  const save = async () => {
    setFeedback("");
    try {
      const payload: any = {};
      if (pageToken) payload.metaPageToken = pageToken;
      if (verifyToken) payload.metaVerifyToken = verifyToken;
      await update.mutateAsync(payload);
      setPageToken("");
      setVerifyToken("");
      setFeedback("Tokens salvos. Os leads de formulário passam a cair na fila.");
    } catch (err) {
      setFeedback(getApiErrorMessage(err, "Falha ao salvar. Apenas o Diretor pode alterar."));
    }
  };

  const inputStyle = { background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" };
  const labelStyle = { color: "var(--muted-foreground)" };

  return (
    <Card title="Anúncios Meta (formulário)">
      <p className="text-sm mb-4" style={labelStyle}>
        Cole aqui os tokens do Meta para os leads de <strong>formulário</strong> (Facebook/Instagram)
        caírem sozinhos na fila de distribuição. Só o Diretor vê e altera.
      </p>

      {/* Contingência + puxar leads (automático a cada 15 min; botão pra puxar na hora) */}
      <div className="rounded-xl border p-3 mb-4 space-y-3" style={{ borderColor: pausado ? "#f59e0b" : "var(--border)", background: pausado ? "#f59e0b14" : "transparent" }}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="text-sm" style={{ color: "var(--foreground)" }}>
            <strong>{pausado ? "⏸️ WhatsApp central PAUSADO" : "🟢 WhatsApp central normal"}</strong>
            <div className="text-xs" style={labelStyle}>
              {pausado
                ? "Nada sai pelo WhatsApp. Leads do formulário seguem entrando na fila."
                : "Se o WhatsApp cair, os leads seguem na fila e a 1ª mensagem sai sozinha quando ele voltar."}
            </div>
          </div>
          <button onClick={alternarPausa} className="px-3 py-2 rounded-xl text-sm font-medium" style={{ background: pausado ? "#10b981" : "#f59e0b", color: "white" }}>
            {pausado ? "Voltar ao normal" : "Pausar WhatsApp"}
          </button>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <button onClick={puxarLeads} disabled={puxando} className="px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-2 disabled:opacity-60" style={{ background: "var(--primary)", color: "white" }}>
            {puxando ? "Puxando..." : "📥 Puxar leads do formulário agora"}
          </button>
          <span className="text-xs" style={labelStyle}>Automático a cada 15 min. Não duplica lead que já existe.</span>
        </div>
        {puxarMsg && <p className="text-sm" style={{ color: "var(--foreground)" }}>{puxarMsg}</p>}
      </div>

      {/* URL do webhook para colar no App do Meta */}
      <label className="text-xs font-medium block mb-1.5" style={labelStyle}>URL do Webhook (cole no Meta, campo &quot;leadgen&quot;)</label>
      <div className="flex gap-2 mb-4">
        <input readOnly value={webhookUrl} className="flex-1 px-3 py-2.5 rounded-xl border text-sm outline-none" style={inputStyle} />
        <button onClick={copiar} className="px-3 rounded-xl border text-sm flex items-center gap-1.5" style={{ ...inputStyle, borderColor: "var(--border)" }}>
          {copiado ? <Check size={15} /> : <Copy size={15} />} {copiado ? "Copiado" : "Copiar"}
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="text-xs font-medium block mb-1.5" style={labelStyle}>
            Verify Token {settings?.hasMetaVerify && <span style={{ color: "#10b981" }}>· configurado ✓</span>}
          </label>
          <div className="flex gap-2">
            <input
              type={ver.verify ? "text" : "password"} autoComplete="new-password" placeholder={settings?.hasMetaVerify ? "•••••••• (deixe em branco para manter)" : "a senha que você define e repete no Meta"}
              value={verifyToken} onChange={(e) => setVerifyToken(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border text-sm outline-none" style={inputStyle}
            />
            {olho("verify")}
          </div>
        </div>
        <div>
          <label className="text-xs font-medium block mb-1.5" style={labelStyle}>
            Page Access Token {settings?.hasMetaToken && <span style={{ color: "#10b981" }}>· configurado ✓</span>}
          </label>
          <div className="flex gap-2">
            <input
              type={ver.page ? "text" : "password"} autoComplete="new-password" placeholder={settings?.hasMetaToken ? "•••••••• (deixe em branco para manter)" : "token da Página com permissão leads_retrieval"}
              value={pageToken} onChange={(e) => setPageToken(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border text-sm outline-none" style={inputStyle}
            />
            {olho("page")}
          </div>
        </div>
      </div>

      {feedback && <p className="text-sm mt-3" style={{ color: "var(--muted-foreground)" }}>{feedback}</p>}

      <button
        onClick={save} disabled={update.isPending}
        className="mt-4 px-5 py-2.5 rounded-xl text-sm font-medium disabled:opacity-50"
        style={{ background: "var(--primary)", color: "white" }}
      >
        {update.isPending ? "Salvando…" : "Salvar tokens"}
      </button>

      {settings?.hasMetaToken && <MetaFormsPicker />}
    </Card>
  );
}

/* Quais formulários do Meta mandam lead pro Kayser (só os marcados). */
function MetaFormsPicker() {
  const { data: settings } = useSettings();
  const update = useUpdateSettings();
  const [forms, setForms] = useState<{ id: string; name: string; leads: number; status: string; criado?: string }[] | null>(null);
  const [erro, setErro] = useState("");
  const [marcados, setMarcados] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [busca, setBusca] = useState("");
  const [atualizando, setAtualizando] = useState(false);

  // Busca a lista no Facebook (botão "Atualizar lista" pega formulário recém-criado).
  const carregar = () => {
    setAtualizando(true);
    setErro("");
    api
      .get("/meta/forms")
      .then((r) => setForms(r.data))
      .catch((err) => setErro(getApiErrorMessage(err, "Não foi possível listar os formulários.")))
      .finally(() => setAtualizando(false));
  };
  useEffect(() => {
    carregar();
  }, []);
  useEffect(() => {
    setMarcados((settings?.metaFormIds || "").split(",").map((x) => x.trim()).filter(Boolean));
  }, [settings?.metaFormIds]);

  const alternar = (id: string) => setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  const salvar = async () => {
    setMsg("");
    try {
      await update.mutateAsync({ metaFormIds: marcados.join(",") });
      setMsg(marcados.length ? `✅ ${marcados.length} formulário(s) mandando lead.` : "✅ Todos os formulários mandam lead.");
    } catch (err) {
      setMsg(getApiErrorMessage(err, "Falha ao salvar."));
    }
  };

  // Marcados em cima; depois do MAIS NOVO pro mais antigo (formulário novo não some no fim).
  const termo = busca.trim().toLowerCase();
  const lista = [...(forms ?? [])]
    .filter((f) => !termo || f.name.toLowerCase().includes(termo))
    .sort((a, b) => {
      const ma = marcados.includes(a.id) ? 1 : 0;
      const mb = marcados.includes(b.id) ? 1 : 0;
      if (ma !== mb) return mb - ma;
      return (b.criado || "").localeCompare(a.criado || "");
    });
  const dataCurta = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "");
  return (
    <div className="mt-6 pt-5 border-t" style={{ borderColor: "var(--border)" }}>
      <div className="text-sm font-semibold mb-1" style={{ color: "var(--foreground)" }}>Formulários que mandam lead</div>
      <p className="text-xs mb-3" style={{ color: "var(--muted-foreground)" }}>
        Só os marcados caem no K1 (novos leads). Nenhum marcado = todos.
      </p>
      <div className="flex gap-2 mb-2">
        <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl" style={{ background: "var(--secondary)" }}>
          <Search size={14} style={{ color: "var(--muted-foreground)" }} />
          <input placeholder="Buscar formulário (ex.: ilha)" value={busca} onChange={(e) => setBusca(e.target.value)} className="flex-1 bg-transparent outline-none text-sm" style={{ color: "var(--foreground)" }} />
        </div>
        <button onClick={carregar} disabled={atualizando} className="px-3 rounded-xl border text-sm disabled:opacity-60" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }}>
          {atualizando ? "Atualizando…" : "🔄 Atualizar lista"}
        </button>
      </div>
      {erro && <p className="text-xs" style={{ color: "#ef4444" }}>{erro}</p>}
      {!forms && !erro && <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>Carregando formulários…</p>}
      {forms && <p className="text-xs mb-2" style={{ color: "var(--muted-foreground)" }}>{forms.length} formulário(s) no Facebook{termo ? ` · ${lista.length} com "${busca.trim()}"` : ""}.</p>}
      <div className="space-y-1.5 max-h-72 overflow-y-auto">
        {lista.map((f) => (
          <label key={f.id} className="flex items-center gap-2 text-sm px-3 py-2 rounded-xl cursor-pointer" style={{ background: "var(--secondary)", color: "var(--foreground)" }}>
            <input type="checkbox" checked={marcados.includes(f.id)} onChange={() => alternar(f.id)} />
            <span className="flex-1 truncate">{f.name}</span>
            {f.status && f.status !== "ACTIVE" && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: "#6b728033", color: "var(--muted-foreground)" }}>arquivado</span>
            )}
            <span className="text-xs whitespace-nowrap" style={{ color: "var(--muted-foreground)" }}>
              {dataCurta(f.criado) && `criado ${dataCurta(f.criado)} · `}{f.leads} leads
            </span>
          </label>
        ))}
      </div>
      {forms && (
        <button onClick={salvar} disabled={update.isPending} className="mt-3 px-5 py-2 rounded-xl text-sm font-medium disabled:opacity-50" style={{ background: "var(--primary)", color: "white" }}>
          {update.isPending ? "Salvando…" : "Salvar formulários"}
        </button>
      )}
      {msg && <p className="text-xs mt-2" style={{ color: "var(--muted-foreground)" }}>{msg}</p>}
    </div>
  );
}

/* ---------------- Follow-up automático (só Diretor) ---------------- */
const SOURCE_OPTIONS: { id: string; label: string }[] = [
  { id: "anuncio", label: "Anúncio (Facebook/Instagram/etc)" },
  { id: "whatsapp", label: "WhatsApp do número central (sem anúncio)" },
  { id: "manual", label: "Cadastrado pelo Diretor (manual)" },
];

const FOLLOWUP_DEFAULTS = {
  manha: "Oi {nome}, bom dia! 😊 Passando pra saber se você ainda tem interesse no imóvel. Posso tirar dúvidas ou já agendar uma visita?",
  tarde: "Oi {nome}, boa tarde! 😊 Passando pra saber se você ainda tem interesse no imóvel. Posso tirar dúvidas ou já agendar uma visita?",
  noite: "Oie {nome}, boa noite! 😊 Passando pra saber se você ainda tem interesse no imóvel. Posso tirar dúvidas ou já agendar uma visita?",
};

function FollowupSettings() {
  const stored = getStoredUser();
  const { data: settings } = useSettings();
  const update = useUpdateSettings();
  const [enabled, setEnabled] = useState(true);
  const [days, setDays] = useState(3);
  const [sources, setSources] = useState<string[]>(["anuncio", "whatsapp", "manual"]);
  const [manha, setManha] = useState("");
  const [tarde, setTarde] = useState("");
  const [noite, setNoite] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (settings) {
      setEnabled(settings.followupEnabled);
      setDays(settings.followupDays);
      setSources(settings.followupSources?.length ? settings.followupSources : ["anuncio", "whatsapp", "manual"]);
      setManha(settings.followupMsgManha ?? "");
      setTarde(settings.followupMsgTarde ?? "");
      setNoite(settings.followupMsgNoite ?? "");
    }
  }, [settings]);

  // Regras de follow-up são exclusivas do Diretor.
  if (stored?.role !== "diretor") return null;

  const toggleSource = (id: string) =>
    setSources((cur) => (cur.includes(id) ? cur.filter((s) => s !== id) : [...cur, id]));

  const save = async () => {
    setFeedback("");
    try {
      await update.mutateAsync({
        followupEnabled: enabled,
        followupDays: days,
        followupSources: sources,
        followupMsgManha: manha,
        followupMsgTarde: tarde,
        followupMsgNoite: noite,
      });
      setFeedback("Regras de follow-up salvas.");
    } catch (err) {
      setFeedback(getApiErrorMessage(err, "Falha ao salvar."));
    }
  };

  return (
    <Card title="Follow-up automático">
      <p className="text-sm mb-5" style={{ color: "var(--muted-foreground)" }}>
        Quando ligado, leads sem contato há alguns dias recebem uma saudação automática por WhatsApp,
        todo dia às 9h (horário de Brasília), com o primeiro nome do cliente. Só o Diretor edita estas regras.
      </p>

      <div className="grid grid-cols-2 gap-4 items-end mb-5">
        <Toggle label="Ativar follow-up" checked={enabled} onChange={setEnabled} />
        <div>
          <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>Disparar após (dias sem contato)</label>
          <input type="number" min={1} value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }} />
        </div>
      </div>

      <label className="text-xs font-medium block mb-2" style={{ color: "var(--muted-foreground)" }}>Origens que recebem o follow-up</label>
      <div className="flex flex-wrap gap-2 mb-5">
        {SOURCE_OPTIONS.map((opt) => {
          const on = sources.includes(opt.id);
          return (
            <button
              key={opt.id}
              onClick={() => toggleSource(opt.id)}
              className="text-xs px-3 py-2 rounded-xl border font-medium inline-flex items-center gap-1.5"
              style={{
                borderColor: on ? "var(--primary)" : "var(--border)",
                background: on ? "var(--primary)" : "transparent",
                color: on ? "white" : "var(--muted-foreground)",
              }}
            >
              {on && <Check size={13} />} {opt.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        <FollowupMsg label="🌅 Mensagem da manhã (até 12h)" value={manha} onChange={setManha} placeholder={FOLLOWUP_DEFAULTS.manha} />
        <FollowupMsg label="☀️ Mensagem da tarde (12h–18h)" value={tarde} onChange={setTarde} placeholder={FOLLOWUP_DEFAULTS.tarde} />
        <FollowupMsg label="🌙 Mensagem da noite (após 18h)" value={noite} onChange={setNoite} placeholder={FOLLOWUP_DEFAULTS.noite} />
      </div>
      <p className="text-xs mt-2" style={{ color: "var(--muted-foreground)" }}>
        Use <code>{"{nome}"}</code> para o primeiro nome e <code>{"{imovel}"}</code> para o empreendimento do lead. No texto padrão, &quot;no imóvel&quot; já vira o nome do empreendimento. Deixe vazio para usar o texto padrão.
      </p>

      {feedback && <p className="text-sm mt-4" style={{ color: "var(--muted-foreground)" }}>{feedback}</p>}
      <button onClick={save} disabled={update.isPending} className="mt-5 px-6 py-2.5 rounded-xl text-sm font-medium disabled:opacity-60 inline-flex items-center gap-2" style={{ background: "var(--primary)", color: "white" }}>
        {update.isPending && <Loader2 size={16} className="animate-spin" />}
        Salvar regras
      </button>
    </Card>
  );
}

function FollowupMsg({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div>
      <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>{label}</label>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={2} placeholder={placeholder} className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }} />
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div>
      <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>{label}</label>
      <button
        onClick={() => onChange(!checked)}
        className="w-12 h-6 rounded-full relative transition-colors"
        style={{ background: checked ? "var(--primary)" : "var(--border)" }}
      >
        <span className="w-5 h-5 bg-white rounded-full absolute top-0.5 transition-all shadow" style={{ left: checked ? "26px" : "2px" }} />
      </button>
    </div>
  );
}

function KnowledgeManager() {
  const { data: items } = useKnowledge();
  const create = useCreateKnowledge();
  const remove = useDeleteKnowledge();
  const upload = useUploadKnowledge();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [uploadMsg, setUploadMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const add = async () => {
    if (!title.trim() || !content.trim()) return;
    await create.mutateAsync({ title, content });
    setTitle("");
    setContent("");
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadMsg("");
    try {
      await upload.mutateAsync(file);
      setUploadMsg(`"${file.name}" processado e adicionado à base.`);
    } catch (err) {
      setUploadMsg(getApiErrorMessage(err, "Falha ao processar o arquivo."));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <Card title="Base de Conhecimento">
      <p className="text-sm mb-4" style={{ color: "var(--muted-foreground)" }}>
        Adicione textos ou envie arquivos (PDF, Word, PowerPoint, Excel, CSV, TXT). A IA usa apenas estas informações.
      </p>

      <input ref={fileRef} type="file" accept=".pdf,.docx,.doc,.pptx,.xlsx,.xls,.csv,.txt,.md" onChange={handleUpload} className="hidden" />
      <button
        onClick={() => fileRef.current?.click()}
        disabled={upload.isPending}
        className="w-full mb-4 flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed text-sm font-medium disabled:opacity-60"
        style={{ borderColor: "var(--border)", color: "var(--muted-foreground)" }}
      >
        {upload.isPending ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
        Enviar documento para treinar a IA
      </button>
      {uploadMsg && <p className="text-sm mb-4" style={{ color: "var(--muted-foreground)" }}>{uploadMsg}</p>}

      <div className="space-y-2 mb-4">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título (ex: FAQ Financiamento)" className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }} />
        <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={3} placeholder="Conteúdo..." className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" }} />
        <button onClick={add} disabled={create.isPending} className="px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60" style={{ background: "var(--primary)", color: "white" }}>
          <Plus size={16} /> Adicionar
        </button>
      </div>
      <div className="space-y-2">
        {(items ?? []).map((item) => (
          <div key={item.id} className="flex items-start gap-3 p-3 rounded-xl" style={{ background: "var(--secondary)" }}>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium" style={{ color: "var(--foreground)" }}>{item.title}</div>
              <div className="text-xs truncate" style={{ color: "var(--muted-foreground)" }}>{item.content}</div>
            </div>
            <button onClick={() => remove.mutate(item.id)} style={{ color: "#ef4444" }} title="Remover"><Trash2 size={16} /></button>
          </div>
        ))}
        {(items ?? []).length === 0 && (
          <p className="text-sm text-center py-4" style={{ color: "var(--muted-foreground)" }}>Nenhum item ainda.</p>
        )}
      </div>
    </Card>
  );
}

/* ---------------- Aprovações pendentes ---------------- */
function PendingApprovals() {
  const { data: pending } = usePendingUsers();
  const approve = useApproveUser();
  const reject = useRejectUser();

  if (!pending || pending.length === 0) return null;

  return (
    <Card title={`Cadastros pendentes (${pending.length})`}>
      <p className="text-sm mb-4" style={{ color: "var(--muted-foreground)" }}>
        Estas pessoas se cadastraram e escolheram você (ou sua equipe) como gestor. Aprove para liberar o acesso.
      </p>
      <div className="space-y-3">
        {pending.map((u) => (
          <div key={u.id} className="flex items-center gap-4 p-4 rounded-xl" style={{ background: "var(--secondary)" }}>
            <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold" style={{ background: "#f59e0b", color: "white" }}>
              {u.name.split(" ").map((n) => n[0]).slice(0, 2).join("")}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-medium text-sm" style={{ color: "var(--foreground)" }}>{u.name}</div>
              <div className="text-xs truncate" style={{ color: "var(--muted-foreground)" }}>{u.email}</div>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ background: "var(--card)", color: "var(--primary)" }}>{roleLabels[u.role] ?? u.role}</span>
            <button onClick={() => approve.mutate(u.id)} disabled={approve.isPending} className="w-8 h-8 rounded-xl flex items-center justify-center disabled:opacity-50" style={{ background: "#22c55e18", color: "#22c55e" }} title="Aprovar">
              <Check size={16} />
            </button>
            <button onClick={() => { if (window.confirm(`Recusar o cadastro de ${u.name}?`)) reject.mutate(u.id); }} disabled={reject.isPending} className="w-8 h-8 rounded-xl flex items-center justify-center disabled:opacity-50" style={{ color: "#ef4444" }} title="Recusar">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ---------------- Usuários ---------------- */
function UsersManager() {
  const { data: users } = useUsers();
  const create = useCreateUser();
  const update = useUpdateUser();
  const deactivate = useDeactivateUser();
  const activate = useActivateUser();
  const del = useDeleteUser();
  const resetPw = useResetPassword();
  const [feedback, setFeedback] = useState("");
  const me = getStoredUser();
  const isDiretor = (me as any)?.role === "diretor";

  // Gestor que deixa a função: vira corretor e o time dele vai pro Diretor.
  const qcEquipe = useQueryClient();
  const tornarCorretor = async (u: { id: string; name: string }) => {
    if (!window.confirm(`${u.name} vai virar CORRETOR. O time que responde a ele passa pra você (Diretor) até você levar pra outro gerente. Confirmar?`)) return;
    try {
      const { data } = await api.post<{ message: string }>(`/users/${u.id}/tornar-corretor`);
      setFeedback(data.message);
      qcEquipe.invalidateQueries({ queryKey: ["users"] });
    } catch (err) {
      setFeedback(getApiErrorMessage(err, "Não consegui mudar o cargo."));
    }
  };

  const handleReset = (u: { id: string; name: string }) => {
    if (!window.confirm(`Redefinir a senha de ${u.name} para a padrão (123456789)? A pessoa criará uma nova no próximo acesso.`)) return;
    resetPw.mutate(u.id, {
      onSuccess: (d) => setFeedback(d.message),
      onError: (err) => setFeedback(getApiErrorMessage(err, "Falha ao redefinir a senha.")),
    });
  };

  const handleDelete = (u: { id: string; name: string }) => {
    if (!window.confirm(`EXCLUIR ${u.name} de vez? Remove o usuário permanentemente (os leads dele ficam sem responsável). Não dá para desfazer.`)) return;
    del.mutate(u.id, {
      onSuccess: () => setFeedback(`${u.name} excluído.`),
      onError: (err) => setFeedback(getApiErrorMessage(err, "Falha ao excluir o usuário.")),
    });
  };
  const [showForm, setShowForm] = useState(false);
  const [busca, setBusca] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("corretor" as UserRole);
  const [managerId, setManagerId] = useState("");

  // Contadores por cargo + filtro por nome/e-mail.
  const lista = users ?? [];
  // Contadores só de ATIVOS (desativados não entram na conta).
  const qtdCorretores = lista.filter((u) => u.role === "corretor" && u.active !== false).length;
  const qtdGerentes = lista.filter((u) => u.role === "gerente" && u.active !== false).length;
  const q = busca.trim().toLowerCase();
  const filtrados = q
    ? lista.filter((u) => u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q))
    : lista;

  const resetForm = () => {
    setName(""); setEmail(""); setRole("corretor" as UserRole); setManagerId("");
  };

  const addUser = async () => {
    if (!name.trim() || !email.trim()) {
      setFeedback("Preencha nome e e-mail.");
      return;
    }
    setFeedback("");
    try {
      await create.mutateAsync({ name: name.trim(), email: email.trim(), role, managerId: managerId || undefined });
      setFeedback("Usuário criado. Senha padrão: 123456789");
      resetForm();
      setShowForm(false);
    } catch (err) {
      setFeedback(getApiErrorMessage(err, "Falha ao criar usuário."));
    }
  };

  return (
    <Card title="Gerenciar Usuários">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Equipe e hierarquia</p>
        <button onClick={() => setShowForm((v) => !v)} className="px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2" style={{ background: "var(--primary)", color: "white" }}>
          <Plus size={16} /> Novo usuário
        </button>
      </div>

      {showForm && (
        <div className="rounded-xl border p-4 mb-4 space-y-3" style={{ borderColor: "var(--border)", background: "var(--secondary)" }}>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>Nome</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)" }} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>E-mail</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)" }} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>Cargo</label>
              <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)" }}>
                <option value="diretor">Diretor</option>
                <option value="superintendente">Superintendente</option>
                <option value="gerente_geral">Gerente Geral</option>
                <option value="gerente">Gerente</option>
                <option value="corretor">Corretor</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--muted-foreground)" }}>Gestor (a quem responde)</label>
              <select value={managerId} onChange={(e) => setManagerId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border text-sm outline-none" style={{ background: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)" }}>
                <option value="">Sem gestor (topo)</option>
                {(users ?? []).map((u) => (
                  <option key={u.id} value={u.id}>{u.name} — {roleLabels[u.role] ?? u.role}</option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
            O gestor define a hierarquia: quem vê os dados deste usuário. Ex.: um Corretor responde a um Gerente.
          </p>
          <div className="flex gap-2">
            <button onClick={addUser} disabled={create.isPending} className="px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60" style={{ background: "var(--primary)", color: "white" }}>
              {create.isPending && <Loader2 size={16} className="animate-spin" />} Criar usuário
            </button>
            <button onClick={() => { setShowForm(false); resetForm(); }} className="px-4 py-2 rounded-xl text-sm font-medium border" style={{ borderColor: "var(--border)", color: "var(--muted-foreground)" }}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {feedback && <p className="text-sm mb-3" style={{ color: "var(--muted-foreground)" }}>{feedback}</p>}

      {/* Contadores + busca */}
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-full font-medium" style={{ background: "var(--secondary)", color: "var(--foreground)" }}>
            {qtdCorretores} corretor(es)
          </span>
          <span className="px-2.5 py-1 rounded-full font-medium" style={{ background: "var(--secondary)", color: "var(--foreground)" }}>
            {qtdGerentes} gerente(s) de vendas
          </span>
          <span className="px-2.5 py-1 rounded-full" style={{ color: "var(--muted-foreground)" }}>
            {lista.length} no total
          </span>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl border w-full max-w-xs" style={{ background: "var(--secondary)", borderColor: "var(--border)" }}>
          <Search size={14} style={{ color: "var(--muted-foreground)" }} />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome ou e-mail..."
            className="flex-1 bg-transparent outline-none text-sm"
            style={{ color: "var(--foreground)" }}
          />
        </div>
      </div>

      <div className="space-y-3">
        {filtrados.map((u) => (
          <div key={u.id} className="flex items-center gap-4 p-4 rounded-xl" style={{ background: "var(--secondary)" }}>
            <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold" style={{ background: "var(--primary)", color: "white" }}>
              {u.name.split(" ").map((n) => n[0]).slice(0, 2).join("")}
            </div>
            <div className="flex-1">
              <div className="font-medium text-sm" style={{ color: "var(--foreground)" }}>{u.name}</div>
              <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>{u.email}</div>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ background: "var(--card)", color: "var(--primary)" }}>{roleLabels[u.role] ?? u.role}</span>
            {isDiretor && u.role !== "diretor" && (
              <select
                value={(u as any).managerId ?? ""}
                onChange={(e) => update.mutate({ id: u.id, managerId: e.target.value || null })}
                title="Chefe (a quem responde)"
                className="text-xs px-2 py-1.5 rounded-lg border outline-none max-w-[160px]"
                style={{ background: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)" }}
              >
                <option value="">Sem chefe (topo)</option>
                {(users ?? [])
                  .filter((o) => o.id !== u.id && (ROLE_RANK[o.role] ?? 0) > (ROLE_RANK[u.role] ?? 0))
                  .map((o) => (
                    <option key={o.id} value={o.id}>{o.name} — {roleLabels[o.role] ?? o.role}</option>
                  ))}
              </select>
            )}
            <span className="text-xs px-2.5 py-1 rounded-full" style={{ background: u.active ? "#22c55e18" : "var(--border)", color: u.active ? "#22c55e" : "var(--muted-foreground)" }}>
              {u.active ? "Ativo" : "Inativo"}
            </span>
            {isDiretor && u.role === "corretor" && !(u as any).empresaId && (
              <select
                value=""
                onChange={async (e) => {
                  const cargo = e.target.value;
                  if (!cargo) return;
                  const nome = { gerente: "Gerente", gerente_geral: "Gerente geral", superintendente: "Superintendente" }[cargo];
                  if (!window.confirm(`${u.name} vai virar ${nome}. Confirmar?`)) return;
                  try {
                    const { data } = await api.post<{ message: string }>(`/users/${u.id}/tornar-gestor`, { cargo });
                    setFeedback(data.message);
                    qcEquipe.invalidateQueries({ queryKey: ["users"] });
                  } catch (err) {
                    setFeedback(getApiErrorMessage(err, "Não consegui mudar o cargo."));
                  }
                }}
                title="Promover o corretor a gestor"
                className="text-xs px-2 py-1.5 rounded-lg border outline-none"
                style={{ background: "#22c55e1f", borderColor: "#22c55e55", color: "#16a34a" }}
              >
                <option value="">⬆️ Tornar gestor…</option>
                <option value="gerente">Gerente</option>
                <option value="gerente_geral">Gerente geral</option>
                <option value="superintendente">Superintendente</option>
              </select>
            )}
            {isDiretor && u.role !== "corretor" && u.role !== "diretor" && (
              <button
                onClick={() => tornarCorretor(u)}
                className="text-xs px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5"
                style={{ background: "#f59e0b1f", color: "#f59e0b" }}
                title="Deixa a função de gestor: vira corretor e o time dele passa pro Diretor"
              >
                ⬇️ Tornar corretor
              </button>
            )}
            <button
              onClick={() => handleReset(u)}
              disabled={resetPw.isPending}
              className="text-xs px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
              style={{ background: "var(--card)", color: "var(--muted-foreground)" }}
              title="Redefinir senha"
            >
              <KeyRound size={14} /> Redefinir senha
            </button>
            {u.active ? (
              <button
                onClick={() => { if (window.confirm(`Desativar ${u.name}? Ela perde o acesso, mas o histórico é mantido.`)) deactivate.mutate(u.id); }}
                disabled={deactivate.isPending}
                className="text-xs px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                style={{ background: "#ef444418", color: "#ef4444" }}
                title="Desativar"
              >
                <Trash2 size={14} /> Desativar
              </button>
            ) : (
              <button
                onClick={() => activate.mutate(u.id)}
                disabled={activate.isPending}
                className="text-xs px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                style={{ background: "#22c55e18", color: "#22c55e" }}
                title="Ativar"
              >
                <Check size={14} /> Ativar
              </button>
            )}
            {isDiretor && u.role !== "diretor" && u.id !== (me as any)?.id && (
              <button
                onClick={() => handleDelete(u)}
                disabled={del.isPending}
                className="text-xs px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                style={{ background: "#ef4444", color: "white" }}
                title="Excluir de vez"
              >
                <UserX size={14} /> Excluir
              </button>
            )}
          </div>
        ))}
        {filtrados.length === 0 && (
          <p className="text-sm text-center py-4" style={{ color: "var(--muted-foreground)" }}>
            {q ? `Nenhum usuário para "${busca}".` : "Nenhum usuário encontrado."}
          </p>
        )}
      </div>
    </Card>
  );
}

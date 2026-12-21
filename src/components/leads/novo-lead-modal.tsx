"use client";

import { useState } from "react";
import { Plus, X, Loader2 } from "lucide-react";
import { getApiErrorMessage } from "@/lib/api";
import { useCreateLead } from "@/hooks/use-leads";
import { useDistribuirLead } from "@/hooks/use-lead-queue";
import { useProperties } from "@/hooks/use-properties";
import { useUsers } from "@/hooks/use-users";
import { RANKINGS, rankingDoScore, consultarSerasa } from "@/components/leads/ranking-badge";

/** "50k", "50.000", "R$ 50.000,00" → 50000. Vazio/inválido → undefined. */
export function lerValor(t: string): number | undefined {
  const s = (t || "").toLowerCase().replace(/r\$|\s/g, "");
  if (!s) return undefined;
  const mil = /k$|mil$/.test(s);
  const n = Number(s.replace(/k$|mil$/, "").replace(/\./g, "").replace(",", "."));
  if (!isFinite(n) || n <= 0) return undefined;
  return Math.round(mil ? n * 1000 : n);
}
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/**
 * Cadastro do lead com as informações (ato/entrada, renda, FGTS, empreendimento…) ANTES
 * de ir pra fila. Diretor escolhe o destino: fila normal, SWAT, SDR, time de gerente ou fica com ele.
 * Cargos escolhem o time de origem (não entram em fila).
 */
export function NovoLeadModal({ isDiretor, origens, onClose, onPronto }: { isDiretor: boolean; origens: string[]; onClose: () => void; onPronto: (msg: string) => void }) {
  const criar = useCreateLead();
  const distribuir = useDistribuirLead();
  const { data: imoveis } = useProperties();
  const { data: usuarios } = useUsers();
  // Times dos gerentes (Rodrigo 22/11): o lead vai pro gestor, que passa pro time dele.
  const CARGO: Record<string, string> = { superintendente: "Superintendente", gerente_geral: "Gerente geral", gerente: "Gerente" };
  const gestores = (usuarios ?? [])
    .filter((u) => u.active && CARGO[u.role] && !(u as any).empresaId)
    .sort((a, b) => a.name.localeCompare(b.name));
  const [f, setF] = useState({ name: "", phone: "", email: "", propertyId: "", ato: "", renda: "", fgts: "", objetivo: "", obs: "", origem: "", destino: "normal", gerenteId: "", canal: "", campanha: "", cpf: "", ranking: "" });
  const vaiPraFila = isDiretor && (f.destino === "normal" || f.destino === "swat" || f.destino === "sdr");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const muda = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const salvar = async () => {
    setErro("");
    if (!f.name.trim()) return setErro("Escreva o nome do lead.");
    if (f.phone.replace(/\D/g, "").length < 10) return setErro("Telefone com DDD (ex.: 21999998888).");
    if (!isDiretor && !f.origem) return setErro("Escolha o time de origem.");
    const cpf = f.cpf.replace(/\D/g, "");
    if (cpf && cpf.length !== 11) return setErro("CPF tem 11 números.");
    // Não esquecer: consultar o CPF (Serasa ou outra plataforma) e marcar o ranking.
    if (!f.ranking) return setErro("Escolha o ranking do cliente (consulte o CPF). Sem como consultar? Marque “Informação não disponível”.");
    // Lead que vai pra fila precisa do empreendimento (o corretor e a IA sabem do que falar).
    if (isDiretor && f.destino !== "comigo" && !f.propertyId) return setErro("Escolha o empreendimento antes de mandar pra fila.");
    if (isDiretor && f.destino === "time" && !f.gerenteId) return setErro("Escolha o gerente do time.");
    const gestor = f.destino === "time" ? gestores.find((g) => g.id === f.gerenteId) : undefined;
    const ato = lerValor(f.ato), renda = lerValor(f.renda), fgts = lerValor(f.fgts);
    const imovel = (imoveis ?? []).find((p) => p.id === f.propertyId);
    // A IA lê esse bloco e não pergunta de novo o que já sabemos.
    const linhas = [
      ato ? `Ato/entrada: ${brl(ato)}` : "",
      renda ? `Renda: ${brl(renda)}` : "",
      fgts ? `FGTS: ${brl(fgts)}` : "",
      f.objetivo ? `Objetivo: ${f.objetivo}` : "",
      imovel ? `Empreendimento: ${imovel.name}` : "",
      f.obs.trim() ? `Observações: ${f.obs.trim()}` : "",
    ].filter(Boolean);
    setSalvando(true);
    try {
      const novo = await criar.mutateAsync({
        name: f.name.trim(),
        phone: f.phone.replace(/\D/g, ""),
        ...(f.email.trim() ? { email: f.email.trim() } : {}),
        ...(imovel ? { propertyId: imovel.id, empreendimento: imovel.name } : {}),
        ...(ato ? { entrada: ato } : {}),
        ...(renda ? { renda } : {}),
        ...(fgts ? { fgts } : {}),
        ...(linhas.length ? { observacoes: `📋 Respostas do formulário:\n${linhas.join("\n")}` } : {}),
        ...(!isDiretor ? { origem: f.origem } : {}),
        // Diretor: origem do lead (Formulário Meta / anúncio contam no tráfego; Google Ads também).
        ...(isDiretor && f.canal ? { origem: f.canal } : {}),
        ...(isDiretor && (f.canal === "formulario_meta" || f.canal === "anuncio") ? { source: f.canal } : {}),
        ...(f.campanha.trim() ? { campanha: f.campanha.trim() } : {}),
        ...(cpf ? { cpf } : {}),
        ranking: f.ranking,
        ...(isDiretor && gestor ? { responsavelId: gestor.id } : {}),
      } as any);
      if (isDiretor && gestor) {
        onPronto(`Lead criado e enviado pro time de ${gestor.name}: está com o gestor pra passar pro corretor.`);
      } else if (vaiPraFila && novo?.id) {
        const swat = f.destino === "swat", sdr = f.destino === "sdr";
        const nomeFila = swat ? "fila SWAT" : sdr ? "fila SDR" : "fila normal";
        try {
          const d = await distribuir.mutateAsync({ leadId: novo.id, swat, sdr });
          onPronto(
            d.status === "distribuido"
              ? `Lead criado com as informações e enviado pra ${nomeFila}: já está com o corretor da vez.`
              : d.status === "aguardando"
                ? `Lead criado na ${nomeFila}: aguardando ${swat ? "um SWAT com check-in" : sdr ? "um SDR com check-in" : "o plantão abrir"}.`
                : d.status === "fila_desligada"
                  ? "Lead criado, mas a fila está desligada — ficou com você."
                  : `Lead criado (status da fila: ${d.status}).`
          );
        } catch (err) {
          onPronto(`Lead criado, mas não entrou na ${nomeFila}: ${getApiErrorMessage(err, "erro")}`);
        }
      } else {
        onPronto(isDiretor ? "Lead criado com as informações. Ficou com você, fora da fila." : `Lead criado no ${f.origem}.`);
      }
      onClose();
    } catch (err) {
      setErro(getApiErrorMessage(err, "Falha ao criar o lead."));
    } finally {
      setSalvando(false);
    }
  };

  const box = { background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" };
  const campo = "w-full mt-1 px-3 py-2 rounded-lg border text-sm outline-none";
  const rot = "text-xs";
  const corRot = { color: "var(--muted-foreground)" };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,.6)" }} onClick={onClose}>
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border p-5" style={{ background: "var(--card)", borderColor: "var(--border)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div className="font-semibold text-lg flex items-center gap-2" style={{ color: "var(--foreground)" }}>
            <Plus size={18} /> Novo lead
          </div>
          <button onClick={onClose} style={{ color: "var(--muted-foreground)" }}><X size={20} /></button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className={rot} style={corRot}>Nome *<input value={f.name} onChange={muda("name")} className={campo} style={box} autoFocus /></label>
          <label className={rot} style={corRot}>Telefone com DDD *<input value={f.phone} onChange={muda("phone")} inputMode="tel" placeholder="21999998888" className={campo} style={box} /></label>
          <label className={rot} style={corRot}>E-mail<input value={f.email} onChange={muda("email")} type="email" className={campo} style={box} /></label>
          <label className={rot} style={corRot}>
            Empreendimento {isDiretor && f.destino !== "comigo" ? "*" : ""}
            <select value={f.propertyId} onChange={muda("propertyId")} className={campo} style={box}>
              <option value="">— Escolha —</option>
              {(imoveis ?? []).filter((p) => p.active !== false).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className={rot} style={corRot}>Ato / entrada<input value={f.ato} onChange={muda("ato")} placeholder="ex.: 50k ou 50.000" className={campo} style={box} /></label>
          <label className={rot} style={corRot}>Renda<input value={f.renda} onChange={muda("renda")} placeholder="ex.: 8.000" className={campo} style={box} /></label>
          <label className={rot} style={corRot}>FGTS<input value={f.fgts} onChange={muda("fgts")} placeholder="ex.: 20k" className={campo} style={box} /></label>
          <label className={rot} style={corRot}>
            Morar ou investir
            <select value={f.objetivo} onChange={muda("objetivo")} className={campo} style={box}>
              <option value="">—</option>
              <option>Morar</option>
              <option>Investir</option>
            </select>
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
          <label className={rot} style={corRot}>
            CPF do cliente
            <div className="flex gap-2">
              <input value={f.cpf} onChange={muda("cpf")} inputMode="numeric" placeholder="000.000.000-00" className={campo} style={box} />
              <button type="button" onClick={() => consultarSerasa(f.cpf)} className="mt-1 px-3 rounded-lg border text-xs whitespace-nowrap" style={{ borderColor: "var(--border)", color: "var(--foreground)" }} title="Copia o CPF e abre o Serasa">
                🔎 Consultar no Serasa
              </button>
            </div>
          </label>
          <label className={rot} style={corRot}>
            Score Serasa (0 a 1000) <span className="opacity-70">— preenche o ranking sozinho</span>
            <input
              inputMode="numeric"
              placeholder="ex.: 742"
              onChange={(e) => {
                const r = rankingDoScore(e.target.value);
                if (r) setF((x) => ({ ...x, ranking: r }));
              }}
              className={campo}
              style={box}
            />
          </label>
          <label className={rot + " md:col-span-2"} style={corRot}>
            Ranking do cliente * <span className="opacity-70">(pelo score ou escolha; sem consulta → “Informação não disponível”)</span>
            <select value={f.ranking} onChange={muda("ranking")} className={campo} style={box}>
              <option value="">— Escolha —</option>
              {(f.ranking && !RANKINGS.includes(f.ranking) ? [f.ranking, ...RANKINGS] : RANKINGS).map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </label>
        </div>

        {isDiretor && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
            <label className={rot} style={corRot}>
              Origem do lead
              <select value={f.canal} onChange={muda("canal")} className={campo} style={box}>
                <option value="">✋ Manual</option>
                <option value="formulario_meta">📝 Formulário Meta</option>
                <option value="anuncio">🎯 Anúncio Meta (WhatsApp)</option>
                <option value="google_ads">🔎 Google Ads</option>
                <option value="Indicação">🤝 Indicação</option>
              </select>
            </label>
            <label className={rot} style={corRot}>Campanha / anúncio<input value={f.campanha} onChange={muda("campanha")} placeholder="ex.: Black Friday Stillo" className={campo} style={box} /></label>
          </div>
        )}
        <label className={rot + " block mt-3"} style={corRot}>
          Observações (o corretor e a IA leem)
          <textarea value={f.obs} onChange={muda("obs")} rows={3} placeholder="ex.: quer 2 quartos, visita no sábado" className={campo} style={box} />
        </label>

        {isDiretor ? (
          <div className="mt-4">
            <div className={rot + " mb-1"} style={corRot}>Para onde vai o lead?</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                ["normal", "Fila normal", "Corretor da vez no plantão"],
                ["swat", "Fila SWAT 🛡️", "Só os SWAT com check-in"],
                ["sdr", "Fila SDR 🎧", "Só os SDR com check-in"],
                ["time", "Time de um gerente 👥", "Vai pro gestor passar pro time"],
                ["comigo", "Fica comigo", "Sem fila"],
              ].map(([v, t, d]) => (
                <label key={v} className="p-3 rounded-xl border cursor-pointer text-sm" style={{ borderColor: f.destino === v ? "var(--primary)" : "var(--border)", color: "var(--foreground)" }}>
                  <input type="radio" name="destino" value={v} checked={f.destino === v} onChange={muda("destino")} className="mr-2" />
                  <b>{t}</b>
                  <span className="block text-xs mt-0.5" style={corRot}>{d}</span>
                </label>
              ))}
            </div>
            {f.destino === "time" && (
              <label className={rot + " block mt-3"} style={corRot}>
                Time de qual gerente? *
                <select value={f.gerenteId} onChange={muda("gerenteId")} className={campo} style={box}>
                  <option value="">— Escolha o gerente —</option>
                  {gestores.map((g) => <option key={g.id} value={g.id}>{g.name} ({CARGO[g.role]})</option>)}
                </select>
              </label>
            )}
          </div>
        ) : (
          <label className={rot + " block mt-3"} style={corRot}>
            Time de origem *
            <select value={f.origem} onChange={muda("origem")} className={campo} style={box}>
              <option value="">— Escolha o time —</option>
              {origens.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </label>
        )}

        {erro && <p className="text-sm mt-3" style={{ color: "#ef4444" }}>{erro}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-xl border text-sm" style={{ borderColor: "var(--border)", color: "var(--foreground)" }}>Cancelar</button>
          <button onClick={salvar} disabled={salvando} className="px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-60" style={{ background: "var(--primary)", color: "white" }}>
            {salvando && <Loader2 size={14} className="animate-spin" />}
            {vaiPraFila ? "Salvar e enviar pra fila" : f.destino === "time" && isDiretor ? "Salvar e enviar pro time" : "Salvar lead"}
          </button>
        </div>
      </div>
    </div>
  );
}

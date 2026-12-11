"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Check, CalendarClock, ListOrdered } from "lucide-react";
import { useQueueSettings, useUpdateQueue, useQueueBoard, useQueueOrdem } from "@/hooks/use-lead-queue";
import { useUsers } from "@/hooks/use-users";
import { useEscala } from "@/hooks/use-escala";
import { getStoredUser } from "@/lib/auth";
import { api, getApiErrorMessage } from "@/lib/api";
import { Mail } from "lucide-react";
import { FilaEquipe } from "@/components/fila/fila-equipe";
import { FilaSwat } from "@/components/fila/fila-swat";
import { Header } from "@/components/layout/header";

const roleLabels: Record<string, string> = {
  diretor: "Diretor",
  superintendente: "Superintendente",
  gerente_geral: "Gerente Geral",
  gerente: "Gerente",
  corretor: "Corretor",
};

// Turno ativo AGORA em horário de Brasília (mesma regra do backend), independente
// do fuso do computador de quem abre a tela.
function agoraBrasilia() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value])
  );
  const DIAS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hh = p.hour === "24" ? "00" : p.hour;
  return { dia: DIAS[p.weekday], hhmm: `${hh}:${p.minute}` };
}

// "Sábado, 05/09" em horário de Brasília, com a inicial maiúscula.
function dataHojeBrasilia() {
  const s = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date());
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function FilaLeadsPage() {
  const user = getStoredUser();
  const isDiretor = user?.role === "diretor";
  const { data: settings } = useQueueSettings();
  const { data: users } = useUsers();
  const { data: grade } = useEscala();
  const { data: board } = useQueueBoard(isDiretor);
  const { data: ordem } = useQueueOrdem();
  const update = useUpdateQueue();

  const [enabled, setEnabled] = useState(false);
  const [slaMinutes, setSlaMinutes] = useState(5);
  const [saved, setSaved] = useState(false);
  const [emailTeste, setEmailTeste] = useState("");
  const [testando, setTestando] = useState(false);

  const testarEmail = async () => {
    setTestando(true);
    setEmailTeste("");
    try {
      const { data } = await api.post<{ ok: boolean; to?: string; motivo?: string }>("/lead-queue/testar-email");
      setEmailTeste(data.ok ? `E-mail enviado para ${data.to} — confira a caixa de entrada (e o spam).` : (data.motivo || "Não foi possível enviar."));
    } catch (err) {
      setEmailTeste(getApiErrorMessage(err, "Falha ao testar o e-mail."));
    } finally {
      setTestando(false);
    }
  };

  useEffect(() => {
    if (settings) {
      setEnabled(settings.enabled);
      setSlaMinutes(settings.slaMinutes);
    }
  }, [settings]);

  const byId = new Map((users ?? []).map((u: any) => [u.id, u]));

  // Plantão AGORA = atendentes do turno ativo (puxado da Escala).
  const { dia, hhmm } = agoraBrasilia();
  const turnoAtivo = (grade ?? []).find(
    (t) => t.diaSemana === dia && t.horaInicio <= hhmm && hhmm < t.horaFim
  );
  // Quem RECEBE agora = a ordem da fila do servidor (check-in feito, plantão livre).
  // A escala antiga só serve de reserva — mostrar ela fazia parecer que tiraram corretor (21/10).
  const plantaoAgora = (ordem?.turnoAtivo
    ? ordem.ordem.map((o) => byId.get(o.userId) ?? { id: o.userId, name: o.nome, role: "corretor" })
    : (turnoAtivo?.atendenteIds ?? []).map((id) => byId.get(id))
  ).filter((u: any) => u && u.role === "corretor" && !u.empresaId) as any[];

  const salvar = async () => {
    setSaved(false);
    await update.mutateAsync({ enabled, slaMinutes });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const card = { background: "var(--card)", borderColor: "var(--border)" };
  const input = { background: "var(--secondary)", borderColor: "var(--border)", color: "var(--foreground)" };

  return (
    <div>
      <Header title="Fila de Leads" subtitle="Rodízio de plantão dos leads de anúncio" />
      <div className="p-4 lg:p-6 max-w-4xl mx-auto space-y-5">
        {isDiretor ? (
          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
            Quando ligada, os leads que chegam pelo número central (Diretor) via anúncio
            "Clique para WhatsApp" são distribuídos automaticamente em rodízio — mas
            <strong> só entre quem está de plantão na Escala de Atendimento</strong> naquele horário.
            Se o cargo não atender dentro do tempo, o lead passa para o próximo.
          </p>
        ) : (
          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
            Veja a ordem do rodízio de plantão (só leitura).
          </p>
        )}

        <FilaEquipe />

        <FilaSwat isDiretor={isDiretor} />

        <FilaSwat isDiretor={isDiretor} tipo="sdr" />

        {/* Configuração — só o Diretor mexe */}
        {isDiretor && (
        <div className="rounded-2xl border p-4 space-y-4" style={card}>
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium" style={{ color: "var(--foreground)" }}>Fila ligada</div>
              <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                Distribui os leads de anúncio automaticamente.
              </div>
            </div>
            <button
              onClick={() => setEnabled((v) => !v)}
              className="relative w-12 h-6 rounded-full transition-colors"
              style={{ background: enabled ? "var(--primary)" : "var(--secondary)" }}
              aria-pressed={enabled}
            >
              <span
                className="absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all"
                style={{ left: enabled ? "26px" : "2px" }}
              />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-sm" style={{ color: "var(--foreground)" }}>
              Tempo de atendimento (minutos):
            </label>
            <input
              type="number"
              min={1}
              value={slaMinutes}
              onChange={(e) => setSlaMinutes(Math.max(1, Number(e.target.value) || 1))}
              className="w-20 px-2 py-1.5 rounded-lg border text-sm outline-none"
              style={input}
            />
          </div>

          <div className="pt-3 border-t" style={{ borderColor: "var(--border)" }}>
            <div className="text-xs mb-2" style={{ color: "var(--muted-foreground)" }}>
              O corretor recebe um <strong>aviso por e-mail</strong> quando cai um lead pra ele (sem dados do cliente — só o aviso).
            </div>
            <button
              onClick={testarEmail}
              disabled={testando}
              className="flex items-center gap-2 text-sm px-3 py-2 rounded-lg border disabled:opacity-60"
              style={{ borderColor: "var(--border)", color: "var(--foreground)", background: "var(--secondary)" }}
            >
              <Mail size={15} /> {testando ? "Enviando…" : "Testar e-mail (envia pra você)"}
            </button>
            {emailTeste && <div className="text-xs mt-2" style={{ color: "var(--muted-foreground)" }}>{emailTeste}</div>}
          </div>
        </div>
        )}

        {/* Quem recebe = Escala — só o Diretor vê (cargos veem só a Ordem da fila) */}
        {isDiretor && (
        <div className="rounded-2xl border p-4 space-y-3" style={card}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div className="font-medium" style={{ color: "var(--foreground)" }}>Quem recebe os leads</div>
              <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                A distribuição é automática pela <strong>Escala de Atendimento</strong> — só recebe quem está de plantão no horário.
              </div>
            </div>
            <Link
              href="/escala"
              className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border"
              style={{ borderColor: "var(--border)", color: "var(--foreground)", background: "var(--secondary)" }}
            >
              <CalendarClock size={15} /> Editar Escala
            </Link>
          </div>

          <div className="pt-2 border-t" style={{ borderColor: "var(--border)" }}>
            <div className="text-xs mb-2 flex items-center gap-2 flex-wrap" style={{ color: "var(--muted-foreground)" }}>
              <span
                className="px-2 py-0.5 rounded-md font-medium"
                style={{ background: "var(--secondary)", color: "var(--foreground)" }}
              >
                {dataHojeBrasilia()}
              </span>
              <span>Plantão agora {turnoAtivo ? `(${turnoAtivo.horaInicio}–${turnoAtivo.horaFim})` : ""}:</span>
            </div>
            {plantaoAgora.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {plantaoAgora.map((u) => (
                  <span
                    key={u.id}
                    className="text-xs px-2.5 py-1.5 rounded-lg border"
                    style={{ borderColor: "var(--border)", color: "var(--foreground)" }}
                  >
                    {u.name} <span style={{ color: "var(--muted-foreground)" }}>({roleLabels[u.role] ?? u.role})</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs" style={{ color: "var(--warning, #f59e0b)" }}>
                Ninguém de plantão agora — os leads ficam aguardando até abrir um turno com atendentes. Adicione pessoas na Escala.
              </p>
            )}
          </div>
        </div>
        )}

        {isDiretor && (
          <button
            onClick={salvar}
            disabled={update.isPending}
            className="text-sm px-4 py-2.5 rounded-lg font-medium flex items-center gap-1.5 disabled:opacity-60"
            style={{ background: "var(--primary)", color: "white" }}
          >
            {update.isPending ? <Loader2 size={14} className="animate-spin" /> : saved ? <Check size={14} /> : null}
            {saved ? "Salvo" : "Salvar configuração"}
          </button>
        )}

        {/* Ordem da fila (rodízio) — TODOS os cargos veem, só leitura */}
        <div className="rounded-2xl border p-4" style={card}>
          <div className="flex items-center gap-2 mb-3">
            <ListOrdered size={16} style={{ color: "var(--primary)" }} />
            <div className="font-medium" style={{ color: "var(--foreground)" }}>Ordem da fila (rodízio de plantão)</div>
          </div>
          {ordem?.turnoAtivo && (ordem.ordem?.length ?? 0) > 0 ? (
            <div className="space-y-1.5">
              {ordem.ordem.map((o, i) => (
                <div
                  key={o.userId}
                  className="flex items-center gap-2 p-2 rounded-lg border"
                  style={{ borderColor: o.proximo ? "var(--primary)" : "var(--border)", background: o.proximo ? "var(--primary)10" : "transparent" }}
                >
                  <span className="text-xs w-6 text-center" style={{ color: "var(--muted-foreground)" }}>{i + 1}º</span>
                  <span className="flex-1 text-sm" style={{ color: "var(--foreground)" }}>{o.nome}</span>
                  {o.proximo && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold" style={{ background: "var(--primary)", color: "white" }}>PRÓXIMO</span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>Ninguém de plantão agora.</p>
          )}
          {/* Fila de espera (aguardando o turno): só o Diretor vê. */}
          {isDiretor && (ordem?.aguardando ?? 0) > 0 && (
            <div className="mt-3 text-xs px-2.5 py-2 rounded-lg" style={{ background: "#f59e0b18", color: "var(--warning, #f59e0b)" }}>
              <div className="font-medium mb-1">⏳ {ordem?.aguardando} lead(s) aguardando abrir o turno:</div>
              <div className="space-y-0.5">
                {(ordem?.aguardandoLeads ?? []).map((l, i) => (
                  <div key={i} className="flex items-center justify-between gap-2" style={{ color: "var(--foreground)" }}>
                    <span className="truncate">
                      {l.nome}
                      {l.agendadoPara && (
                        <span className="ml-1" style={{ color: "var(--muted-foreground)" }}>
                          🕒 {new Date(l.agendadoPara).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                        </span>
                      )}
                    </span>
                    {l.phone && <span className="tabular-nums" style={{ color: "var(--muted-foreground)" }}>{l.phone}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Painel do dia — só Diretor */}
        {isDiretor && (
          <div className="rounded-2xl border p-4" style={card}>
            <div className="flex items-baseline justify-between mb-3">
              <span className="font-medium" style={{ color: "var(--foreground)" }}>Hoje</span>
              {/* Leads reais (cada cliente 1x) — compara com "Leads Hoje" do Painel. */}
              <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>
                Total de leads: <b style={{ color: "#facc15" }}>{(board as any)?.leadsReais ?? 0}</b>
              </span>
            </div>
            {[
              { titulo: "📥 Fila normal", m: board },
              { titulo: "🛡️ Fila SWAT", m: (board as any)?.swat },
              { titulo: "🎧 Fila SDR", m: (board as any)?.sdr },
            ].map(({ titulo, m }, i) => (
              <div key={titulo} className={i > 0 ? "mt-5 pt-4 border-t" : ""} style={{ borderColor: "var(--border)" }}>
                <div className="text-sm font-medium mb-2" style={{ color: "var(--foreground)" }}>{titulo}</div>
                <div className="grid grid-cols-3 gap-3 mb-3">
                  <Metric label="Recebidos" value={m?.recebidos ?? 0} color="var(--foreground)" />
                  <Metric label="Atendidos" value={m?.atendidos ?? 0} color="var(--success, #22c55e)" />
                  <Metric label="Estouraram o tempo" value={m?.expirados ?? 0} color="var(--warning, #f59e0b)" />
                </div>
                <div className="text-xs font-medium mb-1" style={{ color: "var(--muted-foreground)" }}>Leads atendidos por corretor:</div>
                <div className="space-y-1">
                  {Object.entries(m?.porCargo ?? {})
                    .filter(([id]) => !!id)
                    .map(([id, n]) => (
                      <div key={id} className="flex justify-between text-sm">
                        <span style={{ color: "var(--muted-foreground)" }}>
                          {id === "ia" ? "🤖 IA Kayser" : (byId.get(id) as any)?.name ?? "Usuário removido"}
                        </span>
                        <span style={{ color: "var(--foreground)" }}>{n as number}</span>
                      </div>
                    ))}
                  {Object.keys(m?.porCargo ?? {}).length === 0 && (
                    <div className="text-sm" style={{ color: "var(--muted-foreground)" }}>Nenhum ainda.</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Metric({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-xl border p-3 text-center" style={{ borderColor: "var(--border)" }}>
      <div className="text-2xl font-bold" style={{ color }}>{value}</div>
      <div className="text-xs" style={{ color: "var(--muted-foreground)" }}>{label}</div>
    </div>
  );
}

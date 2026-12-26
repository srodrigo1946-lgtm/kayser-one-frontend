"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

const CHAVE_SOM = "kayser:som-sino";
const CHAVE_VISTAS = "kayser:vendas-vistas";

export const somSinoLigado = () => typeof window === "undefined" || localStorage.getItem(CHAVE_SOM) !== "off";
export const setSomSino = (ligado: boolean) => localStorage.setItem(CHAVE_SOM, ligado ? "on" : "off");

/** Três badaladas geradas na hora (Web Audio), sem arquivo de áudio. */
export function tocarSino() {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    for (const inicio of [0, 0.5, 1]) {
      for (const [parcial, volume] of [[1, 0.22], [2, 0.12], [2.76, 0.08], [5.4, 0.04]]) {
        const osc = ctx.createOscillator();
        const vol = ctx.createGain();
        const t = ctx.currentTime + inicio;
        const dur = 2.4 / Math.sqrt(parcial);
        osc.frequency.value = 830 * parcial;
        vol.gain.setValueAtTime(0.0001, t);
        vol.gain.exponentialRampToValueAtTime(volume, t + 0.008);
        vol.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(vol).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.05);
      }
    }
    setTimeout(() => ctx.close(), 4000);
  } catch {
    /* navegador bloqueou o áudio — segue só com o confete */
  }
}

function soltarConfete() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cores = ["#facc15", "#f97316", "#22c55e", "#3b82f6", "#ec4899", "#ffffff"];
  const caixa = document.createElement("div");
  caixa.setAttribute("aria-hidden", "true");
  caixa.style.cssText = "position:fixed;inset:0;z-index:9998;pointer-events:none;overflow:hidden";
  document.body.appendChild(caixa);
  for (let i = 0; i < 140; i++) {
    const p = document.createElement("i");
    const daDireita = i % 2 === 1;
    p.style.cssText = `position:absolute;bottom:0;${daDireita ? "right" : "left"}:0;width:${7 + Math.random() * 6}px;height:${10 + Math.random() * 8}px;border-radius:2px;background:${cores[i % cores.length]}`;
    caixa.appendChild(p);
    const dx = (daDireita ? -1 : 1) * window.innerWidth * (0.1 + Math.random() * 0.6);
    const y = window.innerHeight * (0.45 + Math.random() * 0.5);
    const giro = Math.random() * 900;
    p.animate(
      [
        { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${dx * 0.75}px,${-y}px) rotate(${giro}deg)`, opacity: 1, offset: 0.35, easing: "ease-in" },
        { transform: `translate(${dx}px,${window.innerHeight * 0.3}px) rotate(${giro * 2}deg)`, opacity: 0 },
      ],
      { duration: 2400 + Math.random() * 1400, delay: Math.random() * 250, easing: "cubic-bezier(.1,.8,.3,1)", fill: "both" }
    );
  }
  setTimeout(() => caixa.remove(), 4300);
}

/**
 * Sino de venda: card entrou em "Venda Ganha" → sino, confete e faixa com o nome do corretor.
 * Cada um recebe só as vendas do próprio time (a rota já vem escopada) e cada venda toca uma vez por aparelho.
 */
export function AvisoVenda() {
  const [texto, setTexto] = useState("");
  const { data } = useQuery({
    queryKey: ["vendas-recentes"],
    refetchInterval: 30000,
    queryFn: async () => (await api.get<{ id: string; corretor: string | null }[]>("/kanban/vendas-recentes")).data,
  });

  useEffect(() => {
    if (!data?.length) return;
    const vistas: string[] = JSON.parse(localStorage.getItem(CHAVE_VISTAS) || "[]");
    const novas = data.filter((v) => !vistas.includes(v.id));
    if (!novas.length) return;
    localStorage.setItem(CHAVE_VISTAS, JSON.stringify([...novas.map((v) => v.id), ...vistas].slice(0, 30)));
    const nomes = Array.from(new Set(novas.map((v) => v.corretor).filter(Boolean)));
    setTexto(nomes.length ? `Saiu venda! Parabéns, ${nomes.join(" e ")}!` : "Saiu venda!");
    if (somSinoLigado()) tocarSino();
    soltarConfete();
  }, [data]);

  useEffect(() => {
    if (!texto) return;
    const t = setTimeout(() => setTexto(""), 8000);
    return () => clearTimeout(t);
  }, [texto]);

  if (!texto) return null;
  return (
    <div
      role="status"
      onClick={() => setTexto("")}
      className="fixed left-1/2 top-20 -translate-x-1/2 px-6 py-4 rounded-2xl text-center font-bold text-xl sm:text-3xl shadow-2xl cursor-pointer"
      style={{ zIndex: 9999, background: "#16a34a", color: "white", width: "max-content", maxWidth: "calc(100vw - 24px)" }}
    >
      🔔 {texto}
    </div>
  );
}

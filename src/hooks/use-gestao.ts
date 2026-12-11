"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type PessoaEquipe = {
  id: string; nome: string; role: string; temFoto: boolean;
  plantao: "no_stand" | "saiu" | null; stand: string | null;
  esperando: number; visitasHoje: number; ultimaMsgEm: string | null;
  funil?: Record<string, number>;
  perdeu?: { fila: number; bolsao: number; semInteresse: number };
};
export type LeadEsperando = { id: string; nome: string; responsavelId: string; responsavel: string | null; texto: string; desde: string };
export type EquipeHoje = { pessoas: PessoaEquipe[]; esperando: LeadEsperando[] };
export type MeuDia = {
  responder: LeadEsperando[];
  followups: { id: string; nome: string; status: string; lastContactAt: string | null }[];
  followupsTotal: number;
  visitas: { id: string; title: string; scheduledAt: string; location: string | null; leadId: string | null; lead: string | null }[];
};

export const UM_DIA = 86_400_000;
export const GESTORES = ["diretor", "superintendente", "gerente_geral", "gerente"];

/** Minha equipe hoje (gestores). */
export function useEquipeHoje(ligado = true, intervalo = 60_000) {
  return useQuery({
    queryKey: ["equipe-hoje"],
    enabled: ligado,
    refetchInterval: intervalo,
    refetchIntervalInBackground: true,
    queryFn: async () => (await api.get<EquipeHoje>("/dashboard/equipe-hoje")).data,
  });
}

/** Seu dia (qualquer cargo). */
export function useMeuDia(ligado = true) {
  return useQuery({
    queryKey: ["meu-dia"],
    enabled: ligado,
    queryFn: async () => (await api.get<MeuDia>("/dashboard/meu-dia")).data,
  });
}

export const ha = (iso: string | null) => {
  if (!iso) return "nunca (30 dias)";
  const min = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.floor(min / 60)} h`;
  return `há ${Math.floor(min / 1440)} d`;
};

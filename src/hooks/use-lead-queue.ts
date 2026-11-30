"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface QueueSettings {
  id: string;
  enabled: boolean;
  slaMinutes: number;
  memberIds: string[];
  pointer: number;
  swatMemberIds?: string[];
  sdrMemberIds?: string[];
}

export interface QueueBoard {
  recebidos: number;
  atendidos: number;
  expirados: number;
  aguardando?: number;
  porCargo: Record<string, number>;
}

export interface QueueOrdem {
  turnoAtivo: boolean;
  ordem: { userId: string; nome: string; proximo: boolean }[];
  aguardando: number;
  aguardandoLeads?: { nome: string; phone: string; agendadoPara?: string }[];
  swat?: { userId: string; nome: string; proximo: boolean }[];
  swatEsperando?: number;
  sdr?: { userId: string; nome: string; proximo: boolean }[];
  sdrEsperando?: number;
}

// Ordem do rodízio agora (todos os cargos VEEM, só leitura).
export function useQueueOrdem() {
  return useQuery({
    queryKey: ["lead-queue", "ordem"],
    refetchInterval: 30_000,
    queryFn: async () => (await api.get<QueueOrdem>("/lead-queue/ordem")).data,
  });
}

export function useQueueSettings() {
  return useQuery({
    queryKey: ["lead-queue"],
    queryFn: async () => (await api.get<QueueSettings>("/lead-queue/settings")).data,
  });
}

export function useUpdateQueue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: Partial<Pick<QueueSettings, "enabled" | "slaMinutes" | "memberIds" | "swatMemberIds" | "sdrMemberIds">>) =>
      (await api.put<QueueSettings>("/lead-queue/settings", dto)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["lead-queue"] }),
  });
}

export interface DistribuirResult {
  status: "distribuido" | "aguardando" | "ja_na_fila" | "sem_telefone" | "fila_desligada";
  assignedToId?: string;
}

// Joga um lead manual no rodízio de plantão (só Diretor).
export function useDistribuirLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (arg: string | { leadId: string; swat?: boolean; sdr?: boolean }) => {
      const { leadId, swat, sdr } = typeof arg === "string" ? { leadId: arg, swat: false, sdr: false } : arg;
      return (await api.post<DistribuirResult>(`/lead-queue/distribuir/${leadId}`, swat ? { swat: true } : sdr ? { sdr: true } : {})).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lead-queue", "board"] });
      qc.invalidateQueries({ queryKey: ["leads"] });
    },
  });
}

export interface AgendarResult {
  status: "agendado" | "ja_na_fila" | "sem_telefone" | "fila_desligada" | "horario_invalido";
  agendadoPara?: string;
}

// Agenda um lead pra cair no rodízio num horário futuro (só Diretor).
export function useAgendarLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ leadId, quando }: { leadId: string; quando: string }) =>
      (await api.post<AgendarResult>(`/lead-queue/agendar/${leadId}`, { quando })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lead-queue", "ordem"] });
      qc.invalidateQueries({ queryKey: ["leads"] });
    },
  });
}

// Atribuições pendentes (leadId + prazo) para o relógio de contagem no card do Kanban.
export function usePendentes() {
  return useQuery({
    queryKey: ["lead-queue", "pendentes"],
    refetchInterval: 30_000,
    queryFn: async () => (await api.get<{ leadId: string; dueAt: string }[]>("/lead-queue/pendentes")).data,
  });
}

export function useQueueBoard(enabled = true) {
  return useQuery({
    queryKey: ["lead-queue", "board"],
    enabled,
    refetchInterval: 30_000,
    queryFn: async () => (await api.get<QueueBoard>("/lead-queue/board")).data,
  });
}

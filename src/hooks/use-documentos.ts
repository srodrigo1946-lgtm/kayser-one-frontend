"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { blobSeguro } from "@/hooks/use-arquivo-protegido";

export type PastaCliente = {
  chave: string; nome: string; telefone: string | null; corretor: string | null; gerente: string | null;
  arquivos: number; ultimoEnvio: string | null; criadaEm: string;
};
export type ArquivoCliente = { id: string; tipo: string; filename: string; contentType: string | null; uploadedAt: string };
export type PastaAberta = {
  nome: string; telefone: string; leadId: string | null;
  corretor: string | null; gerente: string | null; arquivos: ArquivoCliente[];
};

/** "Corretor: X · Gerente: Y" (o que existir). */
export const equipeDoCliente = (p: { corretor: string | null; gerente: string | null }) =>
  [p.corretor && `Corretor: ${p.corretor.trim()}`, p.gerente && `Gerente: ${p.gerente.trim()}`].filter(Boolean).join(" · ") || "Sem corretor";

/** Tipos de documento (mesmas chaves do link que o cliente usa). */
export const TIPOS_DOC: { key: string; label: string }[] = [
  { key: "rg_cnh", label: "RG ou CNH" },
  { key: "comprovante_residencia", label: "Comprovante de residência" },
  { key: "contracheque", label: "Contracheque" },
  { key: "extrato", label: "Extrato bancário" },
  { key: "ir", label: "Imposto de renda" },
  { key: "certidao_nascimento", label: "Certidão de nascimento" },
  { key: "certidao_casamento", label: "Certidão de casamento" },
  { key: "outro", label: "Outro documento" },
];

export function usePastasClientes(f: { busca: string; corretor: string; mes: string; ordem: string }) {
  return useQuery({
    queryKey: ["doc-pastas", f],
    placeholderData: (anterior) => anterior,
    queryFn: async () => {
      const params: Record<string, string> = { ordem: f.ordem };
      if (f.busca) params.busca = f.busca;
      if (f.corretor) params.corretor = f.corretor;
      if (f.mes) params.mes = f.mes;
      return (await api.get<PastaCliente[]>("/documents/pastas", { params })).data;
    },
  });
}

export function usePastaCliente(chave: string | null) {
  return useQuery({
    queryKey: ["doc-pasta", chave],
    enabled: !!chave,
    queryFn: async () => (await api.get<PastaAberta>(`/documents/pasta/${chave}`)).data,
  });
}

/** Abre o documento (PDF/imagem na aba nova; o resto baixa). */
export async function abrirDocumento(docId: string) {
  const { data } = await api.get(`/documents/file/${docId}`, { responseType: "blob" });
  const url = URL.createObjectURL(blobSeguro(data as Blob));
  window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

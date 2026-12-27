import type { Metadata } from "next";
import { FormularioCampanha } from "@/components/campanha/formulario";

export const metadata: Metadata = {
  title: "Ano novo, apê novo",
  description: "Apartamentos prontos e lançamentos na Barra Olímpica. Rodrigo Kayser Imóveis.",
};

/** Link curto do SMS de Ano Novo: kayserone.com.br/ape */
export default function Page() {
  return <FormularioCampanha canal="sms" titulo="Ano novo, apê novo!" texto="Comece 2027 na casa nova, na Barra Olímpica. Prontos para morar e lançamentos. Preencha e um corretor te chama no WhatsApp." />;
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Kanban,
  MessageSquare,
  Calendar,
  Bot,
  BarChart3,
  Target,
  Trophy,
  Settings,
  Building2,
  Building,
  ChevronLeft,
  ChevronRight,
  X,
  LogOut,
  Crown,
  Megaphone,
  FolderUp,
  LifeBuoy,
  Table,
  Video,
  CalendarClock,
  Wallet,
  MessagesSquare,
  Sparkles,
  PhoneCall,
  UsersRound,
  FolderOpen,
  Mail,
} from "lucide-react";
import { BolsaoIcone } from "@/components/icons/bolsao-icone";
import { Coruja } from "@/components/icons/coruja";
import { TathyFoto } from "@/components/icons/tathy-foto";
import { cn, getInitials } from "@/lib/utils";
import { getStoredUser, logout } from "@/lib/auth";
import { avatarUrl } from "@/hooks/use-profile";
import { useSupportUnread } from "@/hooks/use-support";
import { useSettings } from "@/hooks/use-settings";
import { useMarca, logoDaMarca } from "@/hooks/use-marca";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/leads", label: "Leads / CRM", icon: Users },
  { href: "/imoveis", label: "Imóveis", icon: Building },
  { href: "/pastas", label: "Subir Pasta", icon: FolderUp },
  { href: "/documentos", label: "Documentos", icon: FolderOpen },
  { href: "/kanban", label: "Kanban", icon: Kanban },
  { href: "/whatsapp", label: "Conversas ao vivo", icon: MessageSquare },
  { href: "/fila-leads", label: "Fila de Leads", icon: Megaphone },
  { href: "/corujao", label: "Corujão (repique)", icon: Coruja },
  { href: "/bolsao", label: "Bolsão", icon: BolsaoIcone },
  { href: "/discador", label: "Discador", icon: PhoneCall },
  { href: "/tathy", label: "Tathy · Tráfego", icon: TathyFoto, diretorOnly: true },
  { href: "/campanha", label: "Campanha e-mail", icon: Mail, diretorOnly: true },
  { href: "/custo-por-lead", label: "Custo por Lead", icon: Wallet, unlockKey: "custoLeadVisivel" },
  { href: "/equipe", label: "Minha equipe hoje", icon: UsersRound, roles: ["diretor", "superintendente", "gerente_geral", "gerente"] },
  { href: "/feedback", label: "1-on-1 / Feedback", icon: MessagesSquare, roles: ["diretor", "superintendente", "gerente_geral", "gerente"] },
  { href: "/escala", label: "Escala de Atendimento", icon: CalendarClock },
  { href: "/empresas", label: "Empresas", icon: Building2, diretorOnly: true },
  // Venda do K1: criar instalação de imobiliária (só na Kayser — some em quem tem marca própria).
  { href: "/clientes-saas", label: "Business K1", icon: Crown, diretorOnly: true },
  { href: "/ranking-analises", label: "Ranking Análises", icon: Trophy, roles: ["diretor", "superintendente", "gerente_geral"] },
  { href: "/suporte", label: "Suporte", icon: LifeBuoy, diretorOnly: true },
  { href: "/agenda", label: "Agenda", icon: Calendar },
  { href: "/reunioes", label: "Reuniões", icon: Video },
  // IA Agente (Kayser, conhecimento, chaves): só o Diretor vê — pedido do Rodrigo.
  { href: "/ia", label: "IA Agente", icon: Bot, diretorOnly: true },
  // IA One: assistente da equipe (número próprio) — só o Diretor configura.
  { href: "/ia-one", label: "IA One", icon: Sparkles, diretorOnly: true },
  { href: "/metas", label: "Metas", icon: Target },
  { href: "/ranking", label: "Ranking", icon: Trophy },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { href: "/grupo-direcional", label: "Grupo Direcional", icon: Table },
  { href: "/configuracoes", label: "Configurações", icon: Settings },
];

// Plano Corretor (1 usuário): só as telas do dia a dia, sem gestão de equipe.
const SO_CORRETOR = new Set(["/dashboard", "/leads", "/imoveis", "/pastas", "/documentos", "/kanban", "/whatsapp", "/agenda", "/reunioes", "/ia", "/metas", "/relatorios", "/configuracoes"]);

const roleLabels: Record<string, string> = {
  diretor: "Diretor",
  superintendente: "Superintendente",
  gerente_geral: "Gerente Geral",
  gerente: "Gerente",
  corretor: "Corretor",
};

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const user = getStoredUser() ?? { name: "Usuário", role: "corretor" };
  const isDiretor = (user as any).role === "diretor";
  const { data: settings } = useSettings();
  const { data: supportUnread } = useSupportUnread(isDiretor);
  // Marca própria: nome/logo da imobiliária. Fora da Kayser não aparece o Grupo Direcional.
  const marca = useMarca();
  const logo = logoDaMarca(marca);
  const marcaPropria = marca.nome !== "K1";

  // O botão hambúrguer do Header dispara este evento (mesmo padrão da busca ⌘K).
  useEffect(() => {
    const toggle = () => setMobileOpen((o) => !o);
    window.addEventListener("kayser:toggle-menu", toggle);
    return () => window.removeEventListener("kayser:toggle-menu", toggle);
  }, []);
  // Fecha a gaveta ao navegar (celular).
  useEffect(() => setMobileOpen(false), [pathname]);

  return (
    <>
      {/* Fundo escuro atrás da gaveta (só no celular) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}
    <aside
      className={cn(
        "flex flex-col h-screen transition-all duration-300 border-r",
        "fixed inset-y-0 left-0 z-50 lg:relative lg:z-auto lg:translate-x-0",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
        "w-64",
        collapsed ? "lg:w-[68px]" : "lg:w-64"
      )}
      style={{
        background: "var(--sidebar)",
        borderColor: "rgba(255,255,255,0.06)",
      }}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 p-4 h-16 border-b" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt={marca.nome} className="w-9 h-9 rounded-xl object-contain flex-shrink-0" style={{ background: "white" }} />
        ) : (
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: "var(--primary)" }}
          >
            <Building2 size={18} color="white" />
          </div>
        )}
        {!collapsed && (
          <div>
            <div className="font-bold text-sm" style={{ color: "var(--sidebar-foreground)" }}>
              {marca.nome}
            </div>
            <div className="text-xs" style={{ color: "var(--sidebar-muted)" }}>
              CRM Inteligente
            </div>
          </div>
        )}
        {/* Fechar gaveta (só celular) */}
        <button
          onClick={() => setMobileOpen(false)}
          className="ml-auto p-1 rounded-lg lg:hidden"
          style={{ color: "var(--sidebar-muted)" }}
          title="Fechar menu"
        >
          <X size={18} />
        </button>
      </div>

      {/* Usuário (topo) */}
      <div className="p-3 border-b" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
        <div
          className={cn(
            "flex items-center gap-3 p-2 rounded-xl",
            collapsed ? "justify-center" : ""
          )}
        >
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 overflow-hidden"
            style={{ background: "var(--primary)", color: "white" }}
          >
            {(user as any).avatar && (user as any).id ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl((user as any).id)} alt="avatar" className="w-full h-full object-cover" />
            ) : (
              getInitials(user.name)
            )}
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <div
                className="text-sm font-medium truncate"
                style={{ color: "var(--sidebar-foreground)" }}
              >
                {user.name}
              </div>
              <div className="flex items-center gap-1">
                <Crown size={10} style={{ color: "var(--warning)" }} />
                <span className="text-xs" style={{ color: "var(--sidebar-muted)" }}>
                  {/* Empresa parceira: cargo real continua "corretor" por dentro; aqui só o rótulo muda. */}
                  {(user as any).empresaId ? "Empresa parceira" : (roleLabels[user.role] ?? user.role)}
                </span>
              </div>
            </div>
          )}
          {!collapsed && (
            <button
              onClick={() => logout()}
              className="p-1 rounded-lg transition-colors"
              style={{ color: "var(--sidebar-muted)" }}
              title="Sair"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems
          .filter((item) => {
            // Empresa parceira (usuário com empresaId) só enxerga as análises.
            if ((user as any).empresaId) return item.href === "/pastas";
            // Grupo Direcional é da Kayser: imobiliária com marca própria não vê.
            // Telas da Kayser (venda do sistema e Grupo Direcional): só na instalação matriz, nunca nos clientes.
            if ((item.href === "/clientes-saas" || item.href === "/grupo-direcional") && !marca.matriz) return false;
            if (marca.limiteUsuarios === 1 && !SO_CORRETOR.has(item.href)) return false;
            // Serviços adicionais: IA Agente e IA One só aparecem se o cliente comprou.
            const adicional = item.href === "/ia" ? "ia" : item.href === "/ia-one" ? "ione" : null;
            if (adicional && marca.adicionais && !marca.adicionais.includes(adicional)) return false;
            // Itens com lista de cargos: só os cargos permitidos veem.
            if ((item as any).roles) return (item as any).roles.includes(user.role);
            // Itens liberáveis pelo Diretor (toggle nas settings): Diretor sempre vê;
            // os cargos só quando ele libera.
            if ((item as any).unlockKey)
              return user.role === "diretor" || !!(settings as any)?.[(item as any).unlockKey];
            return !(item as any).diretorOnly || user.role === "diretor";
          })
          .map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all",
                collapsed ? "justify-center" : ""
              )}
              style={{
                background: active ? "var(--sidebar-active)" : "transparent",
                color: active ? "var(--sidebar-active-foreground)" : "var(--sidebar-muted)",
              }}
              title={collapsed ? label : undefined}
            >
              <Icon size={18} className="flex-shrink-0" />
              {!collapsed && <span className="flex-1">{label}</span>}
              {href === "/suporte" && !!supportUnread?.count && (
                <span
                  className="text-[10px] font-bold rounded-full flex items-center justify-center"
                  style={{ background: "#ef4444", color: "white", minWidth: 18, height: 18, padding: "0 5px" }}
                >
                  {supportUnread.count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Collapse Toggle — recolher (só no computador) */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="absolute -right-3 top-20 w-6 h-6 rounded-full border items-center justify-center shadow-sm hidden lg:flex"
        style={{
          background: "var(--card)",
          borderColor: "var(--border)",
          color: "var(--foreground)",
        }}
      >
        {collapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
      </button>
    </aside>
    </>
  );
}

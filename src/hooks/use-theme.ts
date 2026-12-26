"use client";

import { useState, useEffect } from "react";

type Theme = "light" | "dark";

const EVENTO = "kayser-tema";

export function useTheme() {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    // Padrão: escuro (o usuário pode trocar pelo botão; a escolha fica salva).
    const ler = () => {
      const atual = (localStorage.getItem("kayser-theme") as Theme | null) || "dark";
      setTheme(atual);
      document.documentElement.classList.toggle("dark", atual === "dark");
    };
    ler();
    // Há mais de um botão na tela (topo e Kanban): todos acompanham a troca.
    window.addEventListener(EVENTO, ler);
    return () => window.removeEventListener(EVENTO, ler);
  }, []);

  const toggle = () => {
    localStorage.setItem("kayser-theme", theme === "light" ? "dark" : "light");
    window.dispatchEvent(new Event(EVENTO));
  };

  return { theme, toggle };
}

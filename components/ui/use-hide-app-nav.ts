"use client";

import { useEffect } from "react";

/**
 * Durante a aula, o menu do app sai de cena (o layout lê data-call="live" no
 * <html> e anima a saída) e a lousa cresce. Volta ao sair da aula.
 */
export function useHideAppNav(active: boolean) {
  useEffect(() => {
    if (!active) return;
    document.documentElement.dataset.call = "live";
    return () => {
      delete document.documentElement.dataset.call;
    };
  }, [active]);
}

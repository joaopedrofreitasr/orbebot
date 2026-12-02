"use client";

import { useState } from "react";
import { Pill } from "@/components/ui/pill";

const options = ["Todos", "Álgebra", "Funções", "Geometria"] as const;

export function PillDemo() {
  const [selected, setSelected] = useState<(typeof options)[number]>("Todos");
  return (
    <div className="flex flex-wrap gap-2.5" role="group" aria-label="Filtro de tema (exemplo)">
      {options.map((o) => (
        <Pill key={o} selected={selected === o} onClick={() => setSelected(o)}>
          {o}
        </Pill>
      ))}
      <Pill disabled>Desabilitado</Pill>
    </div>
  );
}

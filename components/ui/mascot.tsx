import Image from "next/image";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";

type MascotProps = {
  /** Largura e altura em px. Padrão 200 (o Mascot.dc.html aceita de 40 a 400). */
  size?: number;
  /** Texto alternativo. Use "" quando o mascote for só decorativo. */
  alt?: string;
  priority?: boolean;
  className?: string;
};

/**
 * Mascote do Orbe (public/orbe-3d.png). Recorte quadrado ancorado no topo
 * (object-position 50% 0) e borda inferior suavizada para fundos escuros.
 */
export function Mascot({
  size = 200,
  alt = messages.mascot.alt,
  priority,
  className,
}: MascotProps) {
  return (
    <Image
      src="/orbe-3d.png"
      alt={alt}
      width={size}
      height={size}
      priority={priority}
      className={cn(
        "block shrink-0 object-cover object-[50%_0] select-none",
        "[mask-image:linear-gradient(to_bottom,black_82%,transparent)]",
        className,
      )}
      style={{ width: size, height: size }}
    />
  );
}

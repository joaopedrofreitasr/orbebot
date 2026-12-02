import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";

type CardProps = ComponentPropsWithoutRef<"div"> & {
  /** Elemento HTML semântico. Padrão: div. */
  as?: "div" | "section" | "article" | "aside";
  /** "lg" = cartão grande (raio 26 px); padrão = raio 22 px. */
  size?: "default" | "lg";
};

/** Cartão: fundo `panel`, borda `border`, raio 22. */
export function Card({ as: Tag = "div", size = "default", className, ...props }: CardProps) {
  return (
    <Tag
      className={cn(
        "border border-border bg-panel text-text",
        size === "lg" ? "rounded-card-lg p-7" : "rounded-card px-6 py-[22px]",
        className,
      )}
      {...props}
    />
  );
}

/** Item dentro de um cartão (fundo `panel-2`). */
export function CardItem({ className, ...props }: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn(
        "flex min-h-11 items-center gap-3.5 rounded-[14px] bg-panel-2 px-3.5 py-3",
        className,
      )}
      {...props}
    />
  );
}

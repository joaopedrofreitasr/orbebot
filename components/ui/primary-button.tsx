import Link from "next/link";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";

const classes =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-pill bg-primary-bg px-[22px] text-sm font-semibold text-primary-fg transition-[filter] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50";

type ButtonProps = ComponentPropsWithoutRef<"button"> & { href?: undefined };
type LinkProps = ComponentPropsWithoutRef<typeof Link> & { href: string };

/** Botão principal: pílula clara, texto escuro, semibold. Com `href`, vira link. */
export function PrimaryButton(props: ButtonProps | LinkProps) {
  if (typeof props.href === "string") {
    const { className, ...rest } = props as LinkProps;
    return <Link className={cn(classes, className)} {...rest} />;
  }
  const { className, type = "button", ...rest } = props as ButtonProps;
  return <button type={type} className={cn(classes, className)} {...rest} />;
}

import Image from "next/image";

export type PandaLogoVariant = "icon" | "primary" | "horizontal";

interface PandaLogoProps {
  variant?: PandaLogoVariant;
  className?: string;
  priority?: boolean;
}

/**
 * Muestra las variantes aprobadas del personaje original PandaPay
 * sin rediseñarlo ni alterar sus proporciones.
 */
export function PandaLogo({
  variant = "icon",
  className = "",
  priority = false,
}: PandaLogoProps) {
  if (variant === "horizontal") {
    return (
      <Image
        src="/brand/logo-horizontal.png"
        alt="PandaPay"
        width={280}
        height={96}
        priority={priority}
        className={`h-auto w-auto rounded-2xl object-contain ${className}`}
      />
    );
  }

  if (variant === "primary") {
    return (
      <Image
        src="/brand/logo-principal.png"
        alt="Logo principal de PandaPay"
        width={96}
        height={96}
        priority={priority}
        className={`rounded-2xl object-cover ${className}`}
      />
    );
  }

  return (
    <Image
      src="/brand/logo-app-icon.jpg"
      alt="Ícono PandaPay"
      width={44}
      height={44}
      priority={priority}
      className={`rounded-xl object-cover ring-1 ring-white/15 ${className}`}
    />
  );
}

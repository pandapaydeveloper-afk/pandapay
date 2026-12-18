"use client";

import { PandaToken3D } from "@/components/brand/PandaToken3D";

/**
 * Ficha interactiva de Panda Bartender para el estado "Preparando" del cliente.
 * Mantiene el relieve sólido, rotación suave continua, reactividad táctil/giroscopio
 * y dorso con la leyenda "El bartender está preparando tu trago".
 */
export function PandaBartenderToken() {
  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <PandaToken3D
        imageSrc="/brand/ficha-panda-bartender.png"
        imageAlt="Panda Bartender preparando tu trago"
        ariaLabel="Ficha de Panda Bartender preparando tu trago. Arrastrá con el dedo o tocá para girar."
        sizeClassName="h-44 w-44 sm:h-48 sm:w-48"
        sizesAttr="(max-width: 640px) 176px, 192px"
        backContent={
          <p className="relative z-10 px-2 text-xs leading-snug font-extrabold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] sm:text-sm">
            El bartender está{" "}
            <span className="text-[#FF8A3D]">preparando tu trago</span>
          </p>
        }
      />
    </div>
  );
}

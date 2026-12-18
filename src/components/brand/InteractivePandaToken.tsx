"use client";

import { PandaToken3D } from "@/components/brand/PandaToken3D";

/**
 * Ficha central maciza de PandaPay en la pantalla de inicio.
 */
export function InteractivePandaToken() {
  return (
    <div className="flex flex-col items-center gap-3.5 select-none">
      <PandaToken3D
        imageSrc="/brand/ficha-panda.png"
        imageAlt="Ficha PandaPay en relieve"
        ariaLabel="Ficha interactiva de PandaPay. Arrastrá con el dedo o tocá para girar."
        backContent={
          <p className="relative z-10 text-xs leading-snug font-extrabold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] sm:text-sm">
            Tu trago, tu entrada,{" "}
            <span className="text-[#FF8A3D]">tu noche</span>
          </p>
        }
      />

      {/* Debajo de la ficha (por fuera): únicamente PandaPay */}
      <p className="text-2xl font-black tracking-[0.22em] uppercase drop-shadow-[0_4px_18px_rgba(168,85,247,0.35)] sm:text-[1.75rem]">
        <span className="text-white">Panda</span>
        <span className="text-[#FF8A3D] drop-shadow-[0_0_16px_rgba(255,107,43,0.55)]">
          Pay
        </span>
      </p>
    </div>
  );
}

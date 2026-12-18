import { StaffLoginForm } from "@/components/staff/StaffLoginForm";
import { GlassCard } from "@/components/ui/GlassCard";

export default function StaffLoginPage() {
  return (
    <div className="space-y-5">
      <StaffLoginForm />

      <div className="grid grid-cols-2 gap-3">
        <GlassCard accent="violet" className="p-4">
          <p className="text-xs font-semibold text-[#C4B5FD]">Puerta</p>
          <p className="mt-1 text-xs text-zinc-300">
            Solo valida QR de entradas. Bloqueado para barra.
          </p>
        </GlassCard>
        <GlassCard accent="orange" className="p-4">
          <p className="text-xs font-semibold text-[#FF8A3D]">Barra</p>
          <p className="mt-1 text-xs text-zinc-300">
            Solo valida QR de consumiciones. Bloqueado para puerta.
          </p>
        </GlassCard>
      </div>
    </div>
  );
}

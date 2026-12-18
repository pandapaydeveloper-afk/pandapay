/**
 * Fondo nocturno fluido con luces ambientales en movimiento suave
 * sincronizadas con la paleta oficial PandaPay (#FF6B2B, #FF8A3D, #7C3AED, #A855F7, #F9D43A).
 */
export function DynamicNightBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0B0A10]"
    >
      <div className="animate-night-orb-a absolute -top-28 -left-24 h-[30rem] w-[30rem] rounded-full bg-[#FF6B2B]/28 blur-[115px]" />
      <div className="animate-night-orb-b absolute top-1/5 -right-28 h-[34rem] w-[34rem] rounded-full bg-[#7C3AED]/32 blur-[125px]" />
      <div className="animate-night-orb-c absolute -bottom-32 left-1/4 h-[28rem] w-[28rem] rounded-full bg-[#A855F7]/24 blur-[115px]" />
      <div className="animate-night-orb-a absolute top-1/3 left-1/2 h-[22rem] w-[22rem] -translate-x-1/2 rounded-full bg-[#F9D43A]/10 blur-[100px]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_36%,rgba(255,138,61,0.12),rgba(124,58,237,0.08)_38%,transparent_66%)]" />
    </div>
  );
}

import { WhatsAppSupportButton } from "@/components/admin/WhatsAppSupportButton";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getPublicEnv } from "@/lib/env";
import { MANAGER_PERMISSIONS_CATALOG } from "@/lib/permissions/catalog";
import { PAYMENT_MODE_EXPLANATIONS } from "@/modules/payments/modalities";

export default function AdminFinanzasShellPage() {
  const { whatsappCommercialNumber } = getPublicEnv();
  const split = PAYMENT_MODE_EXPLANATIONS.split;
  const centralized = PAYMENT_MODE_EXPLANATIONS.centralized;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-white">
            Modalidades de Cobro y Finanzas
          </h1>
          <p className="text-sm text-zinc-300">
            El Superadministrador habilita las modalidades disponibles y define
            comisiones. Cualquier solicitud de cambio queda pendiente de
            aprobación y registrada en auditoría.
          </p>
        </div>
        <WhatsAppSupportButton
          configuredNumber={whatsappCommercialNumber}
          venueName="Tu Boliche"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {[split, centralized].map((item) => (
          <GlassCard
            key={item.mode}
            accent={item.mode === "split" ? "violet" : "orange"}
            className="flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-white">{item.title}</h2>
                <StatusBadge
                  label={item.shortTag}
                  tone={item.mode === "split" ? "violet" : "orange"}
                />
              </div>

              <dl className="space-y-2.5 text-xs text-zinc-300 sm:text-sm">
                <div>
                  <dt className="font-semibold text-white">Cómo funciona</dt>
                  <dd>{item.howItWorks}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-white">
                    Dónde ingresa el dinero
                  </dt>
                  <dd>{item.whereMoneyEnters}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-white">
                    Cómo se distribuyen los fondos
                  </dt>
                  <dd>{item.howFundsDistribute}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-white">
                    Qué cargos se descuentan
                  </dt>
                  <dd>{item.whatChargesApply}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-white">
                    Cómo recibe el boliche su dinero
                  </dt>
                  <dd>{item.howVenueReceivesMoney}</dd>
                </div>
              </dl>
            </div>

            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                disabled
                className="glass-pill w-full cursor-not-allowed rounded-xl px-4 py-2 text-xs font-semibold text-zinc-300 opacity-70"
              >
                Solicitar cambio de modalidad (requiere aprobación de Superadmin —
                Etapa 2+)
              </button>
            </div>
          </GlassCard>
        ))}
      </div>

      <GlassCard className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">
            Permisos granulares preparados para Encargados
          </h2>
          <StatusBadge label="8 permisos RBAC" tone="neutral" />
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {MANAGER_PERMISSIONS_CATALOG.map((perm) => (
            <div
              key={perm.key}
              className="rounded-xl border border-white/10 bg-white/5 p-3"
            >
              <p className="text-xs font-semibold text-white">{perm.label}</p>
              <p className="mt-1 text-[11px] text-zinc-400">
                {perm.description}
              </p>
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}

import { redirect } from "next/navigation";
import { CompleteProfileForm } from "@/components/auth/CompleteProfileForm";
import { isClientProfileComplete } from "@/modules/auth/contracts";
import { requireAuthenticatedActor } from "@/modules/auth/server";

export default async function CompleteProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const actor = await requireAuthenticatedActor("/login");
  const params = await searchParams;
  const nextPath =
    params.next && params.next.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : "/explorar";

  if (isClientProfileComplete(actor.profile)) {
    redirect(nextPath);
  }

  return (
    <CompleteProfileForm
      initialFullName={actor.profile.full_name ?? ""}
      initialAge={actor.profile.age ?? null}
      initialDni={actor.profile.dni ?? ""}
      nextPath={nextPath}
    />
  );
}

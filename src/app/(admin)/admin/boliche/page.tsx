import { VenueProfileForm } from "@/components/admin/VenueProfileForm";
import { requireVenueAdminContext } from "@/modules/auth/server";

export default async function AdminBolichePage() {
  const { venue } = await requireVenueAdminContext({ requireOwner: true });

  return <VenueProfileForm venue={venue} initialLat={null} initialLng={null} />;
}

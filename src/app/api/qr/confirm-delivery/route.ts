import { type NextRequest } from "next/server";
import { executeBarQrAction } from "@/modules/qr/bar-action";

export async function POST(request: NextRequest) {
  return executeBarQrAction(request, {
    rateKeyPrefix: "bar-confirm",
    rpcName: "confirm_bar_qr_delivery_atomic",
  });
}

import { type NextRequest } from "next/server";
import { executeBarQrAction } from "@/modules/qr/bar-action";

export async function POST(request: NextRequest) {
  return executeBarQrAction(request, {
    rateKeyPrefix: "bar-cancel",
    rpcName: "cancel_bar_qr_preparation_atomic",
  });
}

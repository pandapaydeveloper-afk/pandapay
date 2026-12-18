"use client";

import { useMemo, useState } from "react";
import type { WalletQrPassItem } from "@/app/api/client/my-qrs/route";
import {
  QrPassDetailModal,
  QrPassItemList,
} from "@/components/client/QrPassListAndModal";

export function CheckoutPassesPreview({
  passes,
}: {
  passes: WalletQrPassItem[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(
    () => passes.find((p) => p.id === selectedId) ?? null,
    [passes, selectedId],
  );

  return (
    <>
      <QrPassItemList
        items={passes}
        onSelect={(item) => setSelectedId(item.id)}
      />
      <QrPassDetailModal item={selected} onClose={() => setSelectedId(null)} />
    </>
  );
}

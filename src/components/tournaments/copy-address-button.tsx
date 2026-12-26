"use client";

import { Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/toast";

export function CopyAddressButton({ address }: { address: string }) {
  const t = useTranslations("tournaments");
  const { toast } = useToast();

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address);
      toast({ title: t("detail.addressCopied"), tone: "success" });
    } catch {
      toast({ title: t("detail.addressCopyFailed"), tone: "error" });
    }
  }

  return (
    <button type="button" onClick={copyAddress} className="action-outline min-h-11 shrink-0 px-3 text-xs">
      <Copy size={15} aria-hidden />
      <span>{t("detail.copyAddress")}</span>
    </button>
  );
}

"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

type ConfirmButtonProps = {
  label: string;
  message: string;
  onConfirm: () => Promise<void>;
  className?: string;
  disabled?: boolean;
};

export function ConfirmButton({ label, message, onConfirm, className, disabled }: ConfirmButtonProps) {
  const t = useTranslations("panel");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);

  const open = () => {
    dialogRef.current?.showModal();
    cancelRef.current?.focus();
  };

  const run = async () => {
    setBusy(true);
    try {
      await onConfirm();
      dialogRef.current?.close();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className={cn("action-outline", className)} disabled={disabled} onClick={open}>
        {label}
      </button>
      <dialog
        ref={dialogRef}
        className="w-[min(92vw,28rem)] rounded-xl border bg-card p-6 text-foreground shadow-[0_16px_48px_#10251a33] backdrop:bg-black/40"
        aria-label={message}
      >
        <p className="leading-7">{message}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            className="action-outline"
            onClick={() => dialogRef.current?.close()}
          >
            {t("cancel")}
          </button>
          <button type="button" className="action" disabled={busy} onClick={run}>
            {busy ? t("saving") : t("confirm")}
          </button>
        </div>
      </dialog>
    </>
  );
}

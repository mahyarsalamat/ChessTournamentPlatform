"use client";

import { useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/toast";
import { panelFetch, panelJsonInit } from "./panel-api";

export function ResetDemoButton() {
  const t = useTranslations("panel");
  const { toast } = useToast();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const matches = confirmation.trim() === "RESET";

  function open() {
    setConfirmation("");
    dialogRef.current?.showModal();
    inputRef.current?.focus();
  }

  async function run() {
    if (!matches) return;
    setBusy(true);
    const result = await panelFetch("/api/panel/admin/reset-demo", panelJsonInit("POST", { confirm: "RESET" }));
    setBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: t("admin.resetDone") });
      // The reset deletes all sessions, including this one.
      window.location.assign(window.location.pathname.split("/").slice(0, 2).join("") + "/login");
    } else {
      const code = result.error ?? "validation";
      toast({ tone: "error", title: t(`errors.${code}` as "errors.validation") });
      dialogRef.current?.close();
    }
  }

  return (
    <>
      <button type="button" className="action-outline text-red-700 dark:text-red-400" onClick={open}>
        <RotateCcw size={17} aria-hidden />
        {t("admin.resetDemo")}
      </button>
      <dialog
        ref={dialogRef}
        className="w-[min(92vw,28rem)] rounded-xl border bg-card p-6 text-foreground shadow-[0_16px_48px_#10251a33] backdrop:bg-black/40"
        aria-label={t("admin.resetDemo")}
      >
        <h2 className="text-lg font-bold">{t("admin.resetDemo")}</h2>
        <p className="mt-2 leading-7 text-muted-foreground">{t("admin.resetWarning")}</p>
        <div className="mt-4">
          <label htmlFor="reset-confirm" className="field-label">
            {t("admin.resetTypeLabel")}
          </label>
          <input
            ref={inputRef}
            id="reset-confirm"
            dir="ltr"
            autoComplete="off"
            className="field"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && matches && !busy) void run();
            }}
          />
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" className="action-outline" onClick={() => dialogRef.current?.close()}>
            {t("cancel")}
          </button>
          <button
            type="button"
            className="action bg-red-700 text-white hover:bg-red-800 dark:bg-red-600"
            disabled={!matches || busy}
            onClick={run}
          >
            {busy ? t("saving") : t("admin.resetDemo")}
          </button>
        </div>
      </dialog>
    </>
  );
}

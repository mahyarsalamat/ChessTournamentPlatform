"use client";

import { useState } from "react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/toast";
import { ConfirmButton } from "./confirm-button";
import { panelFetch } from "./panel-api";
import { UPLOAD_ACCEPT } from "@/lib/uploads";

export type PanelFile = {
  id: string;
  role: string;
  originalName: string;
  mime: string;
  size: number;
};

const ROLES = ["REGULATIONS", "SCHEDULE", "PRIZES", "POSTER", "OTHER"] as const;

export function TournamentFiles({ tournamentId, initialFiles }: { tournamentId: string | null; initialFiles: PanelFile[] }) {
  const t = useTranslations("panel");
  const { toast } = useToast();
  const [files, setFiles] = useState<PanelFile[]>(initialFiles);
  const [role, setRole] = useState<(typeof ROLES)[number]>("REGULATIONS");
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");

  const hasRegulations = files.some((file) => file.role === "REGULATIONS");

  async function upload() {
    if (!tournamentId) return;
    const input = document.getElementById("panel-tournament-file") as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) {
      toast({ tone: "error", title: t("errors.required") });
      return;
    }
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    form.append("role", role);
    const result = await panelFetch(`/api/panel/tournaments/${tournamentId}/files`, { method: "POST", body: form });
    setBusy(false);
    if (result.ok) {
      const uploaded = result.body.file as PanelFile;
      setFiles((current) => [...current, uploaded]);
      setFileName("");
      if (input) input.value = "";
      toast({ tone: "success", title: t("saved") });
    } else {
      const code = result.issues?.[0]?.code ?? result.error ?? "validation";
      toast({ tone: "error", title: t(`errors.${code}` as "errors.validation") });
    }
  }

  async function remove(fileId: string) {
    if (!tournamentId) return;
    const result = await panelFetch(`/api/panel/tournaments/${tournamentId}/files/${fileId}`, { method: "DELETE" });
    if (result.ok) {
      setFiles((current) => current.filter((file) => file.id !== fileId));
      toast({ tone: "success", title: t("saved") });
    } else {
      toast({ tone: "error", title: t("saveFailed") });
    }
  }

  return (
    <div className="space-y-4">
      {!hasRegulations && (
        <p className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm leading-6 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
          {t("form.regulationsMissingWarning")}
        </p>
      )}

      {files.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("form.noFiles")}</p>
      ) : (
        <ul className="space-y-2">
          {files.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center gap-2 rounded-md border bg-background p-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold" title={file.originalName}>
                  {file.originalName}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t(`form.role${file.role.charAt(0) + file.role.slice(1).toLowerCase()}` as "form.roleOther")}
                </span>
              </span>
              <a
                href={`/api/files/${file.id}`}
                target="_blank"
                rel="noreferrer"
                className="action-outline min-h-11 px-3 text-xs"
              >
                <ExternalLink size={15} aria-hidden />
                {t("form.preview")}
              </a>
              <ConfirmButton
                label={t("delete")}
                message={t("form.cancelTournamentConfirm")}
                className="min-h-11 px-3 text-xs text-red-700 dark:text-red-400"
                onConfirm={() => remove(file.id)}
              />
            </li>
          ))}
        </ul>
      )}

      {tournamentId ? (
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label htmlFor="panel-file-role" className="field-label">
              {t("form.fileRole")}
            </label>
            <select
              id="panel-file-role"
              className="field"
              value={role}
              onChange={(event) => setRole(event.target.value as (typeof ROLES)[number])}
            >
              {ROLES.map((value) => (
                <option key={value} value={value}>
                  {t(`form.role${value.charAt(0) + value.slice(1).toLowerCase()}` as "form.roleOther")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="panel-tournament-file" className="field-label">
              {t("form.upload")}
            </label>
            <input
              id="panel-tournament-file"
              type="file"
              accept={UPLOAD_ACCEPT}
              className="field"
              onChange={(event) => setFileName(event.target.files?.[0]?.name ?? "")}
            />
            {fileName && <p className="mt-1 truncate text-xs text-muted-foreground">{fileName}</p>}
          </div>
          <button type="button" className="action" disabled={busy} onClick={upload}>
            {busy ? t("form.uploading") : t("form.upload")}
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("form.fileRequiredHint")}</p>
      )}
    </div>
  );
}

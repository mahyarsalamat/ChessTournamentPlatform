import { useTranslations } from "next-intl";

export default function TournamentsLoading() {
  const t = useTranslations("tournaments");
  return (
    <div className="w-full space-y-6" role="status" aria-live="polite">
      <span className="sr-only">{t("list.loading")}</span>
      <div className="space-y-2" aria-hidden>
        <div className="h-8 w-40 animate-pulse rounded-md bg-soft" />
        <div className="h-5 w-full max-w-xl animate-pulse rounded-md bg-soft" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[280px_minmax(0,1fr)]" aria-hidden>
        <div className="hidden space-y-4 rounded-xl border bg-card p-4 xl:block">
          {Array.from({ length: 7 }, (_, index) => (
            <div key={index} className="space-y-2">
              <div className="h-4 w-24 animate-pulse rounded bg-soft" />
              <div className="h-11 w-full animate-pulse rounded-md bg-soft" />
            </div>
          ))}
        </div>
        <div className="space-y-4" aria-hidden>
          <div className="flex items-center justify-between gap-3">
            <div className="h-11 w-32 animate-pulse rounded-md bg-soft" />
            <div className="h-5 w-24 animate-pulse rounded-md bg-soft" />
          </div>
          <div className="h-12 w-full animate-pulse rounded-xl bg-soft" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex h-72 flex-col gap-4 rounded-xl border bg-card p-5">
                <div className="h-6 w-32 animate-pulse rounded-full bg-soft" />
                <div className="h-6 w-4/5 animate-pulse rounded bg-soft" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-soft" />
                <div className="mt-auto h-11 w-full animate-pulse rounded-md bg-soft" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

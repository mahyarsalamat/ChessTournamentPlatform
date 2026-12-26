export function TournamentDetailSkeleton({ label }: { label: string }) {
  return (
    <div className="w-full space-y-6 pb-24 lg:pb-0" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="h-5 w-36 animate-pulse rounded bg-soft" aria-hidden />
      <div className="space-y-4 rounded-xl border bg-card p-5 shadow-sm sm:p-6" aria-hidden>
        <div className="flex gap-2">
          <div className="h-7 w-20 animate-pulse rounded-full bg-soft" />
          <div className="h-7 w-20 animate-pulse rounded-full bg-soft" />
        </div>
        <div className="h-8 w-3/4 animate-pulse rounded bg-soft" />
        <div className="h-5 w-full max-w-2xl animate-pulse rounded bg-soft" />
        <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
          <div className="h-16 animate-pulse rounded-md bg-soft" />
          <div className="h-16 animate-pulse rounded-md bg-soft" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]" aria-hidden>
        <div className="space-y-6">
          <div className="h-64 animate-pulse rounded-xl border bg-card" />
          <div className="h-40 animate-pulse rounded-xl border bg-card" />
        </div>
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-xl border bg-card" />
          <div className="h-28 animate-pulse rounded-xl border bg-card" />
        </div>
      </div>
    </div>
  );
}

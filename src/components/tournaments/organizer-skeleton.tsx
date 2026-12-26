export function OrganizerSkeleton({ label }: { label: string }) {
  return (
    <div className="w-full space-y-8" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="h-5 w-40 animate-pulse rounded bg-soft" aria-hidden />
      <div className="rounded-xl border bg-card p-5 sm:p-6" aria-hidden>
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="size-22 animate-pulse rounded-xl bg-soft" />
          <div className="flex-1 space-y-3">
            <div className="h-4 w-24 animate-pulse rounded bg-soft" />
            <div className="h-8 w-64 max-w-full animate-pulse rounded bg-soft" />
            <div className="h-5 w-full max-w-xl animate-pulse rounded bg-soft" />
            <div className="h-5 w-2/3 animate-pulse rounded bg-soft" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-hidden>
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex h-72 flex-col gap-4 rounded-xl border bg-card p-5">
            <div className="h-6 w-32 animate-pulse rounded-full bg-soft" />
            <div className="h-6 w-4/5 animate-pulse rounded bg-soft" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-soft" />
            <div className="mt-auto h-11 w-full animate-pulse rounded-md bg-soft" />
          </div>
        ))}
      </div>
    </div>
  );
}

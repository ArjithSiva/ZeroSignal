/** Geometry-matched skeleton placeholder for lazy-loaded routes (zero blank states). */
export default function PageSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-6"
      role="status"
      aria-live="polite"
      aria-label="Loading page"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-raised" />
        <div className="h-9 w-32 animate-pulse rounded-lg bg-raised" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="glass h-24 animate-pulse rounded-2xl bg-surface/60" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass h-64 animate-pulse rounded-2xl bg-surface/60" />
        <div className="glass h-64 animate-pulse rounded-2xl bg-surface/60" />
      </div>
    </div>
  );
}

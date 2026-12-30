export default function HcModuleLoading() {
  return (
    <div className="flex flex-1 flex-col animate-pulse">
      {/* Topbar skeleton matching PageTopbar height */}
      <div className="flex h-[70px] items-center justify-between border-b border-border bg-card px-6 xl:px-8">
        <div className="space-y-2">
          <div className="h-5 w-52 rounded-md bg-slate-200" />
          <div className="h-3 w-80 rounded-md bg-slate-100" />
        </div>
        <div className="h-9 w-32 rounded-lg bg-slate-200" />
      </div>

      {/* Content skeleton */}
      <div className="mx-auto w-full max-w-[1188px] space-y-6 px-6 py-7 xl:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[116px] rounded-xl border border-border bg-card p-5"
            >
              <div className="h-3.5 w-24 rounded bg-slate-200" />
              <div className="mt-4 h-7 w-16 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-32 rounded bg-slate-100" />
            </div>
          ))}
        </div>

        <div className="h-64 rounded-xl border border-border bg-card p-6">
          <div className="h-4 w-48 rounded bg-slate-200" />
          <div className="mt-4 space-y-3">
            <div className="h-3.5 w-full rounded bg-slate-100" />
            <div className="h-3.5 w-5/6 rounded bg-slate-100" />
            <div className="h-3.5 w-2/3 rounded bg-slate-100" />
          </div>
        </div>
      </div>
    </div>
  );
}

const ROWS = 8;

function Bar({ className }: { className: string }) {
  return <div className={`rounded-control bg-app-chip motion-safe:animate-pulse ${className}`} />;
}

/** The shape of the report that is coming: the verdict, then the lines of the swap list. It carries no figure. */
export function ReportSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-card border border-app-hairline bg-app-card shadow-card p-4">
        <Bar className="h-10 w-3/4 max-w-xl md:h-14" />
        <Bar className="h-4 w-2/3 max-w-lg" />
        <Bar className="h-4 w-full max-w-2xl" />
        <Bar className="h-10 w-64" />
      </div>
      <div className="flex flex-col gap-2 rounded-card border border-app-hairline bg-app-card shadow-card p-4">
        <Bar className="h-5 w-32" />
        {Array.from({ length: ROWS }, (_, index) => (
          <Bar key={index} className="h-6 w-full" />
        ))}
      </div>
    </div>
  );
}

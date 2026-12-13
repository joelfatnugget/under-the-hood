import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";

function LoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink-muted)] font-mono text-xs">
      Loading Under The Hood...
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <AppShell />
    </Suspense>
  );
}

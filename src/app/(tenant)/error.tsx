"use client";

import { useEffect } from "react";

export default function TenantError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[tenant-error]", error);
  }, [error]);

  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <div className="text-center space-y-4 max-w-md">
        <h2 className="text-xl font-bold">Something went wrong</h2>
        <p className="text-muted-foreground">
          An error occurred while loading this page. Your data is safe.
        </p>
        <button
          onClick={reset}
          className="ba-action px-6"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}

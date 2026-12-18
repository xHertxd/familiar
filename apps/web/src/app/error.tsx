"use client";

import { SanctuaryErrorView } from "@/components/SanctuaryErrorView";
import { useEffect } from "react";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("MemoCare route boundary caught exception:", error);
  }, [error]);

  return <SanctuaryErrorView variant="error" error={error} onReset={reset} />;
}

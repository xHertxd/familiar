"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

function subscribeOnlineStatus(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function useIsOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnlineStatus,
    () => (typeof navigator !== "undefined" ? navigator.onLine : true),
    () => true
  );
}

export function useClientSnapshot<T>(getSnapshot: () => T, serverFallback: T): T {
  return useSyncExternalStore(noopSubscribe, getSnapshot, () => serverFallback);
}

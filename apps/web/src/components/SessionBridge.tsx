"use client";

import { ensureCrossDomainSession } from "@/lib/api";
import { useEffect } from "react";

export function SessionBridge() {
  useEffect(() => {
    void ensureCrossDomainSession();
  }, []);
  return null;
}

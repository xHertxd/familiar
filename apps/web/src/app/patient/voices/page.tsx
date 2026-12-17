"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function PatientVoicesAlias() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/patient?section=voices");
  }, [router]);
  return null;
}

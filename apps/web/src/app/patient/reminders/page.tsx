"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function PatientRemindersAlias() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/patient?section=reminders");
  }, [router]);
  return null;
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function CaregiverPeopleAlias() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/caregiver?tab=people");
  }, [router]);
  return null;
}

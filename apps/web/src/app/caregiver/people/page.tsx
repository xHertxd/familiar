import { redirect } from "next/navigation";

export default function CaregiverPeopleAlias() {
  redirect("/caregiver?tab=people");
}

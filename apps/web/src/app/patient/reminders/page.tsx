import { redirect } from "next/navigation";

export default function PatientRemindersAlias() {
  redirect("/patient?section=reminders");
}

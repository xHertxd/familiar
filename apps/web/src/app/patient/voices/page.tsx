import { redirect } from "next/navigation";

export default function PatientVoicesAlias() {
  redirect("/patient?section=voices");
}

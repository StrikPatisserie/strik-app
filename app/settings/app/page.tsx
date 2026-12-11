import { redirect } from "next/navigation";

export default function AppSettingsPage() {
  redirect("/settings?tab=app");
}

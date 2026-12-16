import { redirect } from "next/navigation";

export default function HavelaarPage() {
  redirect("/bakkerij/logistiek/dagstart?havelaar=1");
}

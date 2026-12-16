import {redirect} from "next/navigation";

export default function MagazijnVerpakkingPage() {
  redirect("/bakkerij/logistiek/dagstart?havelaar=1");
}

import Image from "next/image";
import Link from "next/link";
import { StrikPageHeader, StrikShell, strikIcons } from "../../StrikUI";

const menuItems = [
  { href: "/bakkerij/logistiek/bezorgritten", title: "Bezorgritten", icon: strikIcons.bezorgers },
  { href: "/bakkerij/logistiek/kratten", title: "Kratten", icon: strikIcons.kratten },
  { href: "/magazijn/verpakking", title: "Havelaar", icon: strikIcons.logistiek },
];

export default function BakkerijLogistiekPage() {
  return (
    <StrikShell wide>
      <StrikPageHeader title="Logistiek" icon={strikIcons.logistiek} />
      <nav
        aria-label="Logistiek"
        className="mx-auto mt-6 flex w-full flex-col items-center justify-center gap-8 text-[#49342d] sm:mt-12 sm:flex-row sm:gap-10 lg:gap-14"
      >
        <Link
          href="/bakkerij/logistiek/dagstart"
          className="group relative flex size-48 shrink-0 flex-col items-center justify-center rounded-full bg-[#fed500] shadow-[4px_6px_0_#91aa89] outline-offset-8 focus-visible:outline-2 focus-visible:outline-[#49342d] motion-safe:transition-transform motion-safe:hover:-translate-y-1 sm:size-60"
        >
          <Image
            src={strikIcons.logistiekDagstart}
            alt=""
            width={96}
            height={96}
            className="-mt-3 size-20 -rotate-6 sm:size-24"
          />
          <span className="text-3xl leading-none font-black tracking-tight sm:text-4xl">Dagstart</span>
          <span
            aria-hidden="true"
            className="absolute right-[9%] bottom-[5%] grid size-10 place-items-center rounded-full bg-[#49342d] text-xl leading-none text-white sm:size-12"
          >
            →
          </span>
        </Link>

        <ul className="grid w-full max-w-[16rem] gap-2 sm:max-w-[14rem]">
          {menuItems.map(({ href, title, icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="group flex min-h-12 items-center gap-3 rounded-full bg-[#fffdf8] px-4 py-2 font-bold outline-offset-2 hover:bg-white focus-visible:outline-2 focus-visible:outline-[#49342d]"
              >
                <Image src={icon} width={30} height={30} alt="" className="size-7 shrink-0" />
                <span>{title}</span>
                <span aria-hidden="true" className="ml-auto text-[#576a53] motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </StrikShell>
  );
}

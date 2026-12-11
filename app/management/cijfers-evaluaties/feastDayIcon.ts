import type { HolidayEvaluation } from "./evaluationData";

const pastelBackgrounds: Record<string, string> = {
  valentijn: "#efd4df",
  pasen: "#f6edbf",
  koningsdag: "#f2d4b8",
  moederdag: "#e5d7e8",
  vaderdag: "#d0e3e8",
  vierdaagse: "#c3d3bc",
  speculaas: "#ecdbc8",
  sinterklaas: "#eed1c9",
};

export function feastDayIcon(holiday: HolidayEvaluation) {
  const name = holiday.slug.replace(/-\d{4}$/, "");
  const background = name === "kerst" ? "#702e42"
    : name === "oud-en-nieuw" ? "#223850"
    : pastelBackgrounds[name] ?? "#dce6d6";
  const color = name === "kerst" || name === "oud-en-nieuw" ? "#ffffff" : "#254735";
  const icon = name === "speculaas" ? "/evaluation-icons/speculaas.svg" : holiday.icon;
  return { icon, background, color };
}

import type { RevenueShop } from "../revenueData";

export type CashItem = {article:string; name:string; quantity:number; cents?:number; unit:"stuks"|"gram"};
export type CashWeek = {revision:number; printed:string; totalCents?:number; shop:RevenueShop; start:string; items:CashItem[]};
const shops:Record<string,RevenueShop>={ZIEK:"Ziekerstraat",ZIEKERSTRAAT:"Ziekerstraat",HEY:"Heyendaal",HEYENDAAL:"Heyendaal",HEYENDAALSEWEG:"Heyendaal",DAALS:"Daalseweg",DAAL:"Daalseweg",DAALSEWEG:"Daalseweg",LENT:"Lent"};
const months="januari februari maart april mei juni juli augustus september oktober november december".split(" ");
const cents = (value:string) => Number(value.replace(/\./g,"").replace(",",""));
export function parseCashWeek(text:string):CashWeek {
  const title=text.match(/^omzet artikel\s+(\S+)/im);
  const shop=shops[title?.[1].toUpperCase() || ""];
  const period=text.match(/Datum levering\s+(\d\d)\/(\d\d)\/(\d{4}) t\/m (\d\d)\/(\d\d)\/(\d{4})/i);
  const location=text.match(/Locatie\s+(\d+) t\/m (\d+)/i);
  const stamp=text.match(/Afdrukdatum:\s*(\d{1,2}) (\w+) (\d{4}) (\d\d:\d\d:\d\d)/i);
  if(!shop||!period||!location||location[1]!==location[2]||!stamp||!months.includes(stamp[2].toLowerCase()))throw Error("Onbekend filiaal, periode of afdrukdatum.");
  const start=period[3]+"-"+period[2]+"-"+period[1], end=period[6]+"-"+period[5]+"-"+period[4];
  if(new Date(start).getUTCDay()!==1 || Date.parse(end)-Date.parse(start)!==6*86400000)throw Error("Verwacht een volledige maandag-zondagweek.");
  const printed=[stamp[3],String(months.indexOf(stamp[2].toLowerCase())+1).padStart(2,"0"),stamp[1].padStart(2,"0")].join("-")+"T"+stamp[4];
  const items:CashItem[]=[];
  for(const line of text.split(/\r?\n/)){
    if(!/^\d/.test(line)||/\bTotaal\s*$/i.test(line))continue;
    const match=line.match(/^(\d+(?:\.\d+)?)\s*(.+?)\s+(-?[\d.]+(?:,\d+)?)\s+(gram\s+)?€\s*([-\d.,]+)\s+(gram\s+)?€\s*[-\d.,]+\s*$/i);
    if(!match)throw Error("Onbekende artikelregel.");
    items.push({article:match[1],name:match[2].trim(),quantity:Number(match[3].replace(/\./g,"").replace(",",".")),cents:cents(match[5]),unit:match[4]||match[6]?"gram":"stuks"});
  }
  if(!items.length||!text.match(/\bTotaal\s*$/im)||new Set(items.map(i=>i.article+"|"+i.name)).size!==items.length)throw Error("Onvolledig of dubbel artikeloverzicht.");
  const total = text.match(/€\s*([-\d.,]+)\s+Totaal\s*$/im);
  const totalCents = items.reduce((sum,item)=>sum+(item.cents??0),0);
  if(!total || cents(total[1])!==totalCents)throw Error("Artikelomzet sluit niet aan op het rapporttotaal.");
  return {shop,start,printed,items,totalCents,revision:1};
}
export function cashWeekKey(start:string,shop:RevenueShop){return "cash_it_week_"+start+"_"+shop.toLowerCase();}

export function revenueQuarter(week:CashWeek) {
  if(!week.totalCents || week.totalCents<=0)return null;
  const ranked=week.items.filter(item=>(item.cents??0)>0 && !/^(?:Tasje |Fooi |Strik Kadobon)/i.test(item.name))
    .sort((a,b)=>b.cents!-a.cents! || a.name.localeCompare(b.name,"nl"));
  let subtotal=0;
  const rows:CashItem[]=[];
  for(const item of ranked){
    rows.push(item);
    subtotal+=item.cents!;
    if(subtotal*4>=week.totalCents)return {rows,subtotal,share:100*subtotal/week.totalCents};
  }
  return null;
}

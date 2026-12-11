export const permissionGroups = [
  { title: "Omzet op de startpagina", description: "Kies of deze persoon dagomzetten, het weekrapport of beide mag bekijken.", ids: ["home.day_revenue", "home.week_report"] },
  { title: "Winkels en bruidstaarten", description: "Een vaste vestiging bij Winkel bepaalt de locatie. Met winkeltoegang en zonder vaste vestiging kun je hieronder de winkels beperken. Zonder selectie zijn alle winkels zichtbaar.", ids: ["winkel.view", "stores.ziekerstraat", "stores.heyendaal", "stores.daalseweg", "stores.lent", "bruidstaarten.view"] },
  { title: "Bakkerij en logistiek", description: "Met bakkerijtoegang zijn beide afdelingen zichtbaar. Vink één afdeling aan om de toegang daartoe te beperken.", ids: ["bakkerij.view", "bakkerij.patisserie", "bakkerij.ijs_chocolade", "productie.manage", "recepturen.manage", "bakkerij.logistiek"] },
  { title: "IJssalons en schoonmaak", ids: ["ijs.view", "schoonmaak.manage"] },
  { title: "Feestdagen voor deze gebruiker", description: "Geef deze persoon toegang tot seizoensonderdelen. De tegels voor het hele team kies je op het tabblad Feestdagen.", ids: ["sinterklaas.view", "kerst.view", "vierdaagse.view"] },
];

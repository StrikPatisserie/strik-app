/** Display only: keep stored catalogue descriptions intact for pricing,
 * composition/letter matching and confirmation versions. Only known, explicitly
 * selected variants are shortened; never infer a choice from a family name. */
export function businessProductLabel(text: string): string {
  return text
    .replace(/Amandelletter & gevulde staven\s*·\s*(Gevulde speculaasstaaf|Gevulde amandelstaaf|Amandelletter)(?![\p{L}\p{N}])/giu,
      (_match, variant: string) => variant[0].toUpperCase() + variant.slice(1).toLowerCase())
    .replace(/Speculaasplak \(met gedicht\)\s*·\s*(Zonder|Met) amandel(\s*·\s*met gedicht(?:\s*\(\+\s*€\s*2\))?)?(?![\p{L}\p{N}])/giu,
      (_match, almond: string, poem?: string) => `Speculaasplak ${almond.toLowerCase()} amandel · ${poem ? poem.replace(/^\s*·\s*/, "").toLowerCase() : "zonder gedicht"}`)
    .replace(/Speculaasbrok met letter\s*·\s*Speculaasbrok (zonder|met) amandel\s*·\s*(kleine|grote) spuitletter(?![\p{L}\p{N}])/giu,
      (_match, almond: string, size: string) => `Speculaasbrok ${almond.toLowerCase()} amandel + ${size.toLowerCase()} spuitletter`)
    .replace(/Klein Sintpakket\s*·\s*(Zonder|Met) amandel(?![\p{L}\p{N}])/giu,
      (_match, almond: string) => `Klein Sintpakket · speculaaspop ${almond.toLowerCase()} amandel`)
    .replace(/Kerstkrans\s*·\s*Gevuld met amandelspijs(?![\p{L}\p{N}])/giu, "Amandelkerstkrans")
    .replace(/Kerststaaf\s*·\s*Gevuld met amandelspijs(?![\p{L}\p{N}])/giu, "Amandelkerststaaf");
}

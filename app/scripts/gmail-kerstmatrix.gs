function importeerKerstmatrix() {
  const vandaag = Utilities.formatDate(new Date(), 'Europe/Amsterdam', 'yyyy-MM-dd');
  if (vandaag < '2026-12-01' || vandaag > '2026-12-26') return;
  const onderwerp = 'custom_kerstbestellingen-custom_verdeelmatrix 24-12';
  const afzender = 'administratie@strik-banket.nl';
  const threads = GmailApp.search('in:anywhere from:' + afzender + ' subject:"custom_kerstbestellingen" has:attachment after:2026/12/01', 0, 100);
  const berichten = threads.flatMap(t => t.getMessages()).filter(m =>
    m.getSubject().trim().toLowerCase() === onderwerp &&
    /^(?:[^<>]*<)?administratie@strik-banket\.nl>?$/i.test(m.getFrom().trim())
  ).sort((a,b) => b.getDate() - a.getDate());
  const props = PropertiesService.getScriptProperties();
  for (const mail of berichten) {
    const id = 'kerstmatrix26:' + mail.getId();
    if (props.getProperty(id)) continue;
    const pdf = mail.getAttachments({includeInlineImages:false}).filter(f => /\.pdf$/i.test(f.getName()));
    if (pdf.length !== 1) throw Error('Precies één matrix-PDF verwacht.');
    const antwoord = UrlFetchApp.fetch('https://app.strik-patisserie.nl/api/kerstmatrix/import', {
      method:'post', contentType:'application/pdf', payload:pdf[0].getBytes(),
      headers:{'x-strik-logistics-key':WEBSHOP_IMAGE_CONFIG.IMPORT_KEY},
      followRedirects:false, muteHttpExceptions:true
    });
    if (antwoord.getResponseCode() !== 200) throw Error('Kerstmatrix import HTTP ' + antwoord.getResponseCode());
    const stand = JSON.parse(antwoord.getContentText());
    if (!['updated','current'].includes(stand.status)) throw Error('De app heeft de import niet bevestigd.');
    props.setProperty(id, stand.printed);
    console.log('Kerstmatrix bevestigd: ' + stand.printed);
  }
}

function activeerKerstmatrix() {
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'avondKerstmatrix')) {
    ScriptApp.newTrigger('avondKerstmatrix').timeBased().everyMinutes(15).create();
  }
  importeerKerstmatrix();
}

function avondKerstmatrix() {
  const nu = new Date();
  const dag = Utilities.formatDate(nu, 'Europe/Amsterdam', 'yyyy-MM-dd');
  if (dag > '2026-12-26') {
    ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'avondKerstmatrix').forEach(t => ScriptApp.deleteTrigger(t));
    return;
  }
  const uur = Number(Utilities.formatDate(nu, 'Europe/Amsterdam', 'H'));
  if (uur >= 20 || uur <= 2 || uur === 8) importeerKerstmatrix();
}

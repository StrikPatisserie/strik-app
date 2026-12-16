function importeerKerstmatrix() {
  const vandaag = Utilities.formatDate(new Date(), 'Europe/Amsterdam', 'yyyy-MM-dd');
  if (vandaag < '2026-12-01' || vandaag > '2026-12-26') return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const label = naam => (GmailApp.getUserLabelByName(naam) || GmailApp.createLabel(naam)).getId();
    const klaar = label('Kerstbestellingen ingelezen');
    const controleren = label('Kerstbestellingen controleren');
    const zoek = 'from:administratie@strik-banket.nl subject:"custom_kerstbestellingen" has:attachment after:2026/12/01';
    const fouten = [];
    for (const thread of GmailApp.search(zoek, 0, 100)) {
      for (const mail of thread.getMessages()) {
        if (mail.isInTrash() || mail.getSubject().trim().toLowerCase() !== 'custom_kerstbestellingen-custom_verdeelmatrix 24-12' ||
            !/^(?:[^<>]*<)?administratie@strik-banket\.nl>?$/i.test(mail.getFrom().trim())) continue;
        const id = mail.getId();
        const sleutel = 'kerstmatrix26:' + id;
        const labelStatus = sleutel + ':label';
        const eerder = props.getProperty(labelStatus);
        if (eerder === 'klaar' || eerder === vandaag) continue;
        try {
          let stand = props.getProperty(sleutel);
          if (!stand) {
            const pdf = mail.getAttachments({includeInlineImages:false}).filter(f => /\.pdf$/i.test(f.getName()));
            if (pdf.length === 1) {
              const antwoord = UrlFetchApp.fetch('https://app.strik-patisserie.nl/api/kerstmatrix/import', {
                method:'post', contentType:'application/pdf', payload:pdf[0].getBytes(),
                headers:{'x-strik-logistics-key':WEBSHOP_IMAGE_CONFIG.IMPORT_KEY},
                followRedirects:false, muteHttpExceptions:true
              });
              const code = antwoord.getResponseCode();
              if (code === 200) {
                const bevestiging = JSON.parse(antwoord.getContentText());
                if (!['updated','current'].includes(bevestiging.status) || !bevestiging.printed) throw Error('Onbekende importbevestiging.');
                stand = bevestiging.printed;
                props.setProperty(sleutel, stand);
              } else if (code !== 422 && code !== 409) {
                throw Error('Kerstmatrix import HTTP ' + code);
              }
            }
          }
          const labels = stand ? {addLabelIds:[klaar], removeLabelIds:['INBOX', controleren]} : {addLabelIds:[controleren]};
          const antwoord = UrlFetchApp.fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/' + id + '/modify', {
            method:'post', contentType:'application/json', payload:JSON.stringify(labels),
            headers:{Authorization:'Bearer ' + ScriptApp.getOAuthToken()}, followRedirects:false, muteHttpExceptions:true
          });
          if (antwoord.getResponseCode() !== 200) throw Error('Gmail-label HTTP ' + antwoord.getResponseCode());
          props.setProperty(labelStatus, stand ? 'klaar' : vandaag);
          console.log(stand ? 'Kerstmatrix ingelezen en gearchiveerd: ' + stand : 'Matrix vraagt controle en blijft in de inbox.');
        } catch (fout) {
          fouten.push(String(fout.message));
        }
      }
    }
    if (fouten.length) throw Error(fouten.join(' / '));
  } finally { lock.releaseLock(); }
}

function activeerKerstmatrix() {
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'avondKerstmatrix')) {
    ScriptApp.newTrigger('avondKerstmatrix').timeBased().everyMinutes(15).create();
  }
  importeerKerstmatrix();
}

function avondKerstmatrix() {
  if (Utilities.formatDate(new Date(), 'Europe/Amsterdam', 'yyyy-MM-dd') > '2026-12-26') {
    ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'avondKerstmatrix').forEach(t => ScriptApp.deleteTrigger(t));
    return;
  }
  importeerKerstmatrix();
}

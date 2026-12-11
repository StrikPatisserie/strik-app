function importCashItWeekrapporten() {
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(1000))return;
  try {
    const props=PropertiesService.getScriptProperties();
    const threads=GmailApp.search('in:anywhere newer_than:21d from:administratie@strik-banket.nl subject:"omzet artikel" has:attachment',0,100);
    for(const thread of threads)for(const mail of thread.getMessages()){
      if(!/^custom_weektopartikelen[- ]/i.test(mail.getSubject()) || !/^(?:[^<>]*<)?administratie@strik-banket\.nl>?$/i.test(mail.getFrom()))continue;
      const key='cashweek-v2:'+mail.getId();
      if(props.getProperty(key))continue;
      const files=mail.getAttachments({includeInlineImages:false}).filter(f=>/\.pdf$/i.test(f.getName()));
      if(!files.length)continue;
      let complete=true;
      for(const file of files){
        const r=UrlFetchApp.fetch('https://strik-app.vercel.app/api/management-weekrapport/cash-it',{method:'post',contentType:'application/pdf',payload:file.getBytes(),headers:{'x-strik-logistics-key':WEBSHOP_IMAGE_CONFIG.IMPORT_KEY},muteHttpExceptions:true});
        if(r.getResponseCode()!==200){complete=false;console.warn('Cash-it import HTTP '+r.getResponseCode());continue;}
        console.log(r.getContentText());
      }
      if(complete)props.setProperty(key,'done');
    }
    const label=GmailApp.getUserLabelByName('Cash-it weekrapporten') || GmailApp.createLabel('Cash-it weekrapporten');
    for(const thread of threads){
      const messages=thread.getMessages();
      if(messages.length && messages.every(mail=>props.getProperty('cashweek-v2:'+mail.getId())==='done')){
        thread.addLabel(label);
        if(thread.isInInbox())thread.moveToArchive();
      }
    }
  } finally {lock.releaseLock();}
}
function activeerCashItWeekrapporten(){
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='importCashItWeekrapporten'))ScriptApp.newTrigger('importCashItWeekrapporten').timeBased().everyHours(1).create();
  importCashItWeekrapporten();
}

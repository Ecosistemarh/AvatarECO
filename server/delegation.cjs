'use strict';
const {randomUUID}=require('node:crypto');

// Solo el canal servidor de UniECO. No hay trabajo externo ni una segunda llamada.
module.exports=function delegation(route,report=code=>console.info('[UniECO]',code)){
 const seen=new Set(),pending=new Map();
 return event=>{
  const kind=pending.get(event.client_event_id??event.error?.client_event_id);
  if(kind&&(event.type===kind+'.appended'||event.type==='error')){
   pending.delete(event.client_event_id??event.error?.client_event_id);
   report(event.type==='error'?'context_error':kind+'.appended');
   return true; // Acuse de contexto, no de respuesta oral.
  }
  if(event.type!=='session.delegation.created')return false;
  const d=event.delegation;
  if(d?.target!=='client'||typeof d.id!=='string'||!d.id||seen.has(d.id))return true;
  seen.add(d.id);
  report('client_delegation');
  function append(kind,content){
   const event_id=randomUUID();
   pending.set(event_id,kind);
   try{route.send(JSON.stringify({type:kind+'.append',event_id,delegation_id:d.id,content}))}
   catch{pending.delete(event_id);report('context_send_failed')}
  }
  // Cancelar el acuse automático pendiente. No se da por realizada una consulta.
  append('session.thinking','');
  append('session.instructions','Para esta solicitud no hay ningún proceso externo ni resultado pendiente. Si la duda sigue vigente al terminar de hablar la persona, respóndela directamente desde la referencia o indica el dato que falta. Respeta pausas, cierre y cambios de tema. No vuelvas a delegar.');
  return true;
 };
};

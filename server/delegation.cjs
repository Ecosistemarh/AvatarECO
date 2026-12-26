'use strict';
const {randomUUID}=require('node:crypto');

// Responses entrega la respuesta al modelo de voz. No reenviar texto ni disparar response.create.
module.exports=function monitor(route,report=(code,ms)=>console.info('[UniECO]',code,ms),now=Date.now,notify=()=>{}){
 let task=null,validationFailed=false,serial=0;
 const seen=new Set();
 // Only a session-local ordinal and phase cross the bridge, never provider data.
 function phase(state){
  if(task)try{notify({turn:task.turn,state})}catch{report('phase_unavailable',0)}
 }
 function limit(reason){
  // En Responses el contexto general requiere delegation_id nulo.
  try{route.send(JSON.stringify({type:'session.instructions.append',event_id:randomUUID(),delegation_id:null,content:reason}))}
  catch{report('notice_failed',0)}
 }
 function unavailable(){
  limit('Solo si sigue pendiente la pregunta actual y la persona terminó, reconoce brevemente que no se pudo confirmar el detalle y explica únicamente lo que ya consta. No delegues de nuevo esa pregunta. Respeta pausas, cierre y cambios de tema.');
 }
 function handle(e){
  if(e.type==='error'&&e.error?.code==='responses_validation_failed'){
   report('responses_validation_failed',0);
   phase('failed');task=null;
   if(!validationFailed)limit('La referencia detallada no está disponible en esta sesión. No delegues de nuevo. Ante una duda responde solo lo que sabes y reconoce los límites. Respeta pausas y cierre.');
   validationFailed=true;return true;
  }
  if(e.type==='session.delegation.created'){
   const d=e.delegation;
   if(d?.target!=='responses'||!d.id){report('unexpected_target',0);return true}
   if(seen.has(d.id))return true;
   seen.add(d.id);
   task={turn:++serial,id:d.id,response:d.response_id,start:now(),text:false};
   phase('pending');report('responses_requested',0);return true;
  }
  if(e.type!=='response.event')return false;
  if(!task||task.id!==e.delegation_id)return true;
  const event=e.event||{},r=event.response;
  if(task.response&&r?.id&&task.response!==r.id)return true;
  const elapsed=Math.max(0,now()-task.start);
  if(event.type==='response.output_text.delta'&&typeof event.delta==='string'&&event.delta.trim()&&!task.text){
   task.text=true;phase('text');report('responses_first_text',elapsed);
  }
  if(event.type==='response.completed'){
   report(task.text?'responses_completed_with_text':'responses_completed_unverified',elapsed);
   phase('complete');task=null; // El fin del backend no demuestra que la voz se haya reproducido.
  }else if(['response.failed','response.incomplete','error','response.cancelled'].includes(event.type)){
   const cancelled=event.type==='response.cancelled'||r?.status==='cancelled';
   report(cancelled?'responses_cancelled':'responses_failed',elapsed);
   phase(cancelled?'cancelled':'failed');task=null;if(!cancelled)unavailable();
  }
  return true;
 }
 handle.invalidate=()=>{task=null};
 return handle;
};

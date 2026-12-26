'use strict';
// Se interrumpe la salida, no la entrada ni la sesión. No se registra la pregunta.
async function takeFloor(item,token,emit){
 if(item.mode!=='unieco'||!token||item.voiceToken!==token||item.cutting||item.voiceClosing)return;
 item.cutting=true;item.resetDelegation?.();
 item.directAudio?.reset();
 if(item.audioRoute==='direct'&&item.sideband?.readyState===1){
  try{item.sideband.send(JSON.stringify({type:'session.instructions.append',event_id:require('node:crypto').randomUUID(),delegation_id:null,content:'Deja de hablar y escucha la intervención en curso hasta el final. Conserva el contexto.'}))}catch{}
 }
 let ok=false;
 try{ok=await item.avatar.interruptConfirmed()}catch{}
 if(item.voiceToken!==token)return;
 if(!ok){emit('voice_error',{voiceToken:token,reason:'Vaciado no confirmado'});return}
 item.avatar.setVoiceToken(token);
 item.cutting=false;
 emit('floor_ready',{voiceToken:token});
 item.resetDelegation?.resume?.();
}
module.exports=takeFloor;

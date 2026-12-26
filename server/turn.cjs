'use strict';
// Se interrumpe la salida, no la entrada ni la sesión. No se registra la pregunta.
async function takeFloor(item,token,emit){
 if(item.mode!=='unieco'||!token||item.voiceToken!==token||item.cutting||item.voiceClosing)return;
 item.cutting=true;item.ticket=null;
 item.directAudio?.reset();
 if(item.audioRoute==='direct'&&item.sideband?.readyState===1){
  try{item.sideband.send(JSON.stringify({type:'session.instructions.append',event_id:require('node:crypto').randomUUID(),delegation_id:null,content:'Solo para esta interrupción, cede la palabra ahora. Escucha lo que ya están diciendo sin pedir que lo repitan. No hables hasta que termine la intervención. Respeta una pausa o cierre. Al terminar la pregunta contesta en el acto con el hecho de referencia o reconoce el dato ausente. No tienes herramientas ni puedes pedir tiempo. Tras aclarar, continúa desde el punto pendiente si estabas exponiendo.'}))}catch{}
 }
 let ok=false;
 try{ok=await item.avatar.interruptConfirmed()}catch{}
 if(item.voiceToken!==token)return;
 if(!ok){emit('voice_error',{voiceToken:token,reason:'Vaciado no confirmado'});return}
 item.avatar.setVoiceToken(token);
 item.cutting=false;
 item.ticket=require('node:crypto').randomUUID();
 emit('floor_ready',{voiceToken:token,ticket:item.ticket});
}
module.exports=takeFloor;

// El cliente solo devuelve el identificador efímero de un corte confirmado.
module.exports.resume=function(item,msg,emit){
 if(item.mode!=='unieco'||!item.voiceToken||msg.voiceToken!==item.voiceToken||item.cutting||item.voiceClosing||!item.ticket||item.ticket!==msg.ticket)return;
 item.ticket=null;
 let sent=false;
 if(item.audioRoute==='direct'&&item.sideband?.readyState===1){
  try{
   item.sideband.send(JSON.stringify({type:'session.instructions.append',event_id:require('node:crypto').randomUUID(),delegation_id:null,content:msg.repair===true?
    'Solo si quedó la última pregunta sin respuesta y la persona terminó de hablar, resuélvela ahora con la información disponible. Si falta algo, precisa ese límite. No hay consultas en curso. Respeta pausa y cierre. '+(msg.continueTalk===true?'Si estabas exponiendo, después enlaza con la idea pendiente.':'Después espera el siguiente turno.'):
    'Solo para esta aclaración ya respondida: si la presentación sigue pendiente, nadie está hablando y no recibiste una pausa, cesión o cierre, retoma ahora con una transición corta y desarrolla la siguiente idea del hilo anterior a la pregunta. No repitas la respuesta ni el inicio. Si ya retomaste, esperas precisión o estás en preguntas finales, ignora este aviso.'}));
   sent=true;
  }catch{}
 }
 emit('resume_status',{voiceToken:item.voiceToken,ticket:msg.ticket,sent});
}

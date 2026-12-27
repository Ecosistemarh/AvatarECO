'use strict';
// Enlace de demostración separado. No consulta OpenAI, ni almacena audio.
const { randomBytes }=require('node:crypto');
const {createAvatar,avatarConfigured}=require('./avatar-lite.cjs');
const ORIGIN='https://ecosistemarh.github.io';
function createNexoRelay({env=process.env,WS,WebSocketServer,otherActive=()=>0,clock=Date.now,makeAvatar=createAvatar}){
 const wss=new WebSocketServer({noServer:true,maxPayload:20000,perMessageDeflate:false});
 let session=null,closing=null;
 function status(){return {enabled:env.NEXO_PUBLIC_ENABLED==='true',busy:!!session||!!closing};}
 function send(ws,type,data={}){if(ws?.readyState===WS.OPEN&&ws.bufferedAmount<128000)ws.send(JSON.stringify({type,...data}));}
 function stop(item=session){if(!item||session!==item)return closing||Promise.resolve(false);session=null;clearTimeout(item.lease);clearTimeout(item.watch);clearInterval(item.ping);const ws=item.ws;send(ws,'nexo_closed');try{ws?.close(1000,'Fin de prueba');}catch{}const task=(async()=>{try{const first=item.avatar?.close();await item.startTask;const ok=await (first??item.avatar?.close());return !item.avatar||ok===true;}catch{return false;}})();closing=task;task.finally(()=>{if(closing===task)closing=null;});return task;}
 function prepare(origin,body){
  if(origin!==ORIGIN||body?.demo!==true||!['sofia','nexo'].includes(body.avatar)||Object.keys(body).length!==2)return {code:403,error:'Solicitud de prueba no autorizada'};
  if(!status().enabled)return {code:503,error:'Nexo no está habilitado'};
  if(session||closing||otherActive()>0)return {code:409,error:'Otra sesión está en uso; vuelve a intentar cuando finalice'};
  const avatarEnv={LIVEAVATAR_API_KEY:env.LIVEAVATAR_API_KEY,AVATAR_ECO_ID:body.avatar==='nexo'?env.NEXO_AVATAR_ID:env.ECO_MIS_CURSOS_AVATAR_ID};
  if(!avatarConfigured(avatarEnv))return {code:503,error:'Avatar seleccionado no configurado'};
  const item={handle:randomBytes(24).toString('hex'),token:randomBytes(16).toString('hex'),avatarEnv,ws:null,ready:false,blocked:false,quota:96000,last:clock()};
  session=item;item.lease=setTimeout(()=>void stop(item),25000);item.lease.unref?.();
  return {code:201,handle:item.handle};
 }
 function upgrade(req,socket,head,url){
  if(url.pathname!=='/api/nexo/ws')return false;
  const item=session;if(req.headers.origin!==ORIGIN||!item||item.handle!==url.searchParams.get('handle')||item.ws||item.upgrading){socket.destroy();return true;}
  item.upgrading=true;
  try{wss.handleUpgrade(req,socket,head,ws=>{if(session!==item){ws.close();return;}item.ws=ws;clearTimeout(item.lease);start(item);});}catch{socket.destroy();void stop(item);}
  return true;
 }
 function start(item){
  const ws=item.ws;const emit=(type,data)=>send(ws,type,data);
  const fail=reason=>{if(session!==item)return;emit('avatar_error',{reason});void stop(item);};
  const avatar=makeAvatar({env:item.avatarEnv,WS,audioProfile:'nexo-continuity',send:emit,onReady:()=>{if(session!==item)return;item.ready=true;avatar.setVoiceToken(item.token);emit('avatar_ready');},onEnd:info=>emit('avatar_speak_end',info||{}),onFailure:fail});item.avatar=avatar;
  item.watch=setInterval(()=>{if(otherActive()>0)void stop(item);},1000);item.watch.unref?.();
  let pong=true;item.ping=setInterval(()=>{if(!pong){void stop(item);return;}pong=false;try{ws.ping()}catch{void stop(item)}},15000);item.ping.unref?.();ws.on('pong',()=>{pong=true;});
  ws.on('close',()=>void stop(item));ws.on('error',()=>void stop(item));
  ws.on('message',raw=>{if(session!==item||otherActive()>0){void stop(item);return;}let m;try{m=JSON.parse(raw.toString())}catch{return}
   if(m?.type==='media_ready'){avatar.media(m.ok===true,m.reason);return;}
   if(!item.ready||item.blocked)return;
   if(m?.type==='stats'){
    const fields=['frames','gapMs','clipped','lost','received','concealed','samples','jitterMs','bufferMs'];
    if(clock()-(item.lastStats||0)<4000)return;item.lastStats=clock();
    const stats={};for(const k of fields)if(Number.isFinite(m[k])&&m[k]>=0&&m[k]<=1e12)stats[k]=Math.round(m[k]*100)/100;
    console.info('[Nexo audio] '+JSON.stringify(stats));return;
   }
   if(m?.type==='pcm'){
    const x=m.audio;if(typeof x!=='string'||x.length>16000||!x.length||!/^[A-Za-z0-9+/]+={0,2}$/.test(x))return fail('pcm-inválido');
    const b=Buffer.from(x,'base64');if(!b.length||b.length%2||b.toString('base64')!==x)return fail('pcm-inválido');
    const now=clock();item.quota=Math.min(96000,item.quota+Math.max(0,now-item.last)*48);item.last=now;
    if(b.length>item.quota)return fail('audio-excesivo');item.quota-=b.length;
    if(!avatar.push(x))fail('continuidad-de-audio');
   }else if(m?.type==='end'){avatar.end();}
   else if(m?.type==='interrupt'){item.blocked=true;Promise.resolve(avatar.interruptConfirmed()).then(ok=>{if(session!==item)return;if(!ok){fail('vaciado-no-confirmado');return;}avatar.setVoiceToken(item.token=randomBytes(16).toString('hex'));item.blocked=false;emit('nexo_cleared')}).catch(()=>fail('vaciado-no-confirmado'));}
  });
  item.startTask=Promise.resolve(avatar.start()).catch(()=>fail('inicio-no-confirmado'));
 }
 async function closeHandle(origin,body){if(origin!==ORIGIN||!session||body?.handle!==session.handle)return false;return stop(session);}
 return {prepare,upgrade,closeHandle,stop,status};
}
module.exports={createNexoRelay};

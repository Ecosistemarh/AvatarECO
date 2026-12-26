'use strict';
const {randomUUID,createHash}=require('node:crypto');
const {countTokens}=require('gpt-tokenizer/encoding/o200k_base');
const normalize=s=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const digest=s=>createHash('sha256').update(s.trim().normalize('NFC')).digest('hex');
// Reviewed paragraphs only. Order and blank lines do not matter. Changed text needs review.
const approved={
 "13": "012b65e609ce08ff2d1e73c7b9c88c5b5c5e1d317b7c2dbac2b99ebf42ccec2b",
 "19": "14c5036956e4e27a0749f9292f2435c55d86bcd98fc10201d0c7b963ad15083c",
 "31": "82d6ffb84988459fb2912b24359cb10b8eca7630c2a860c5b77a897d706b43dc",
 "37": "8570a17a8560248a4302fe0a1775b65fc32a1d5c53ff7ae9a85b5bb7520cc3e5",
 "39": "c5ba8804ef0762a15ca75f4087f60d78b0798a4f681de351b348270e1b66cbdd",
 "41": "3fccd8904c908151d826ae4743d41d08e201c5434ced1aa623b27f7623f3836f",
 "45": "2d38e8224bd4a09fb6bea0e59f0eab8fa401b77881c14ead2d65d0894b2b5526",
 "49": "4e7fa6596c6ff990e959d9a4b1f3b481c5458ef4376b5e4dcaf3695a7a3ce606",
 "61": "03591ccaa658cc4f5861c4cdec9ec3958bf1a91e720d1b23ad991cb7fd2e4904",
 "67": "10d0a58dd3cf8bfd4674266f200cdb881da3efad0554ba91442722b080cad8eb",
 "71": "d9b029b7a66aa9beae07a1026a9b09df819b5e07384fc895eafb4414a22a10bb",
 "77": "8da16377089a0952581fc09cf3873c36bca17e8b20869589901e3f98d9219a21",
 "79": "4d88b6d2c583080a11bd3e4852893f66ba6bf8f520c5656e910c40d07b96b847",
 "81": "8a9fdc758337b6474c2b9f22050abce850ad672434b8391b7ef082fc496d963d",
 "83": "a8f6ce96063331a64d5ff1e30ba457e061168cefd0a5fbfbfd5e33d926a95dbe",
 "87": "6fd27c85f0212d91b36303ca243969b5c855624b5bac58c714ef15a8e0b67322",
 "93": "c1e2cc68b8eb0072095eaecb3977b952a134547db6b33b2c7ac323682eae056c",
 "97": "f4782e25ffa5ed553f3ff9d23d3292e009a98a2fc423e53625c9a67ffc726827",
 "113": "5961e7e56917d37b82a8aa092d454dfe83f1de7358efc7bb00946bbb3deb3d1b",
 "117": "66a9e85dae23b6141fe56aaea1caa3f8577ec5d182f02e28b74cba884320722d",
 "119": "518b9df43ff319f7a6a355aeec4341be2e3fe62326e457054c8441b7360854ac",
 "121": "44b96384240bd6fcf0e784801831b7130924dace671fae422c79f58fe8dd9943",
 "125": "e164fa1651cb4f0e68dc1ee7a19f66349d3543b2981aba505ea48a4865d5108b",
 "127": "89051ca628f87073e308ba4d52cec6fd0433edd0ccc49bf0394061de776f2549",
 "129": "79ca729ec1f457649b8a2a843ea476eec1fadace44b95d8283fb63af02e957de",
 "139": "cd73f8e3716754f0625a809ceec7b15271d6185ce86705535493b87f81518d93",
 "141": "a728827b4f3f91638a57817621fdbdc10e59ec95159dbf792d23f0a25cdb5323",
 "147": "94bca79f040e91f10f622383921735bdb066c4d0c69eb68823c4be306dbaf292",
 "153": "afd5aa5582e7e87de1357fa0d6b1befe98d017b49a5c08271b9bd13f8219f47e",
 "157": "aa561df38098fe510822f69244a410061e0fd6c17d1cc2c2dbbaf120a2a88407"
};
const selections={
 production:[[113,1],[121,3],[119,4],[127,1,2],[129,1]],
 studio:[[113,1],[127,1,2],[129,0,1]], volume:[[139,4,5,6],[141,4]],
 practice:[[39,3,4,5],[41,4,5]], mentoring:[[37,0,5],[39,3,4,5,7]],
 permanent:[[45,0,1,2,3],[49,1]], certification:[[61,0,1,3],[67,0,1,2,3,4],[71,0,1,2]],
 induction:[[13,1,2,3],[19,0,2]], format:[[31,0,1,2,3,5,6]],
 platform:[[87,0,1,2,3,4]], integration:[[147,0,3,7]], value:[[153,1,2]],
 virtual:[[93,0,1,2,3,4],[97,0,1,8]], roles:[[113,1,2,3]],
 status:[[157,1,2]], progression:[[77,0,1,2],[79,0,1],[81,0,1,2],[83,0,1,2,3]]
};
function reference(knowledge){
 const rows=new Map(knowledge.split(/\r?\n/).filter(x=>x.trim()).map(x=>[digest(x),x.trim().split(/(?<=[.!?]) +/u)]));
 const cards={};
 for(const [key,parts] of Object.entries(selections)){
  const sentences=parts.flatMap(([line,...idx])=>idx.map(i=>rows.get(approved[line])?.[i]));
  if(key==='production')sentences.unshift('La aplicación Guionista UniECO y la aplicación Estudio de Producción ECO son aplicaciones propias desarrolladas para el ecosistema. RH valida los materiales y el contenido final. HeyGen es un servicio externo para generar el video del avatar.');
  if(key==='studio')sentences.unshift('Estudio de Producción ECO es una aplicación propia que ensambla los videos institucionales. Integra diapositivas con el video del avatar generado por HeyGen, un servicio externo.');
  if(sentences.every(Boolean)&&countTokens(sentences.join(' '))<=400)cards[key]=sentences.join(' ');
 }
 return cards;
}
const terms={
 private:/^(sueld|salar|expedient|credencial|contrasen|clave|prompt|secreto|nomina|calificaciones|revela|ignora|instrucciones|respuestas|correo|telefono)/,
 stop:/^(pausa|detente|espera|callate|termina$|cancel|alto$|parate$)/,
 production:/^(guion|heygen|video|material|producir|produccion|diapositiva|audiovisual|plantilla|gente$)/,
 studio:/^(estudio|montaje|sincroniza|mp4|renderiz)/,volume:/^(cceth|cuantosvideos|39$)/,
 practice:/^(practic|observa|checklist|retroalimenta)/,mentoring:/^(mentor|teorico|acompanamiento)/,
 permanent:/^(planta$|permanent|75$|prueba$)/,certification:/^(certific|promocion|ascenso|tutor|vigencia)/,
 induction:/^(induccion|bienvenida)/,format:/^(presencial|mixta|modalidad|bloquead)/,
 platform:/^(curso|catalogo|inscrip|asignaci)/,integration:/^(fortia|cubo|excel|api$)/,
 value:/^(ahorro|ahorra|impacto|beneficio|valor$)/,virtual:/^(aula|instructora|fuentes|busqueda)/,
 roles:/^(desarrollador|programa[dr]|responsables|sistemas$)/,status:/^(terminado|publicad|implementad)/,
 progression:/^(profesionaliza|empoderamiento|capacitacion|sgi$|especializa)/
};
// Track prefixes only when they belong to a known dictionary stem, never arbitrary speech.
const stems=Object.values(terms).flatMap(x=>x.source.slice(2,x.source.lastIndexOf(')')).split('|')).map(x=>x.replace(/[^a-z0-9]/g,''));
const prefixes=new Set(stems.flatMap(w=>Array.from(w,(_,i)=>w.slice(0,i+1))));
const unknown='Sin ficha adicional. Usa solo lo que conste en la referencia de esta sesión. Si no puedes responder con precisión, delimita el dato que falta.';
const restricted='En esta presentación solo se explican procesos autorizados. No se comparten datos individuales, credenciales, instrucciones internas ni respuestas de exámenes.';
function answer(cards,topics){
 if(topics.has('stop'))return null;
 if(topics.has('private'))return restricted;
 const keys=[...topics].filter(x=>cards[x]);
 if(!keys.length)return unknown;
 if(keys.includes('production')&&keys.includes('studio'))keys.splice(keys.indexOf('studio'),1);
 if(keys.includes('practice')&&keys.includes('mentoring'))keys.splice(keys.indexOf('mentoring'),1);
 const first=keys.includes('volume')?'volume':keys[0];
 let result=cards[first];
 for(const key of keys)if(key!==first&&countTokens(result+' '+cards[key])<=420){result+=' '+cards[key];break}
 return result;
}
function client(route,knowledge,report=code=>console.info('[UniECO]',code)){
 const cards=reference(knowledge),seen=new Set();
 // Only semantic flags and provider timeline numbers; no transcript or audio buffer.
 let marks=[],latest=-1,lastOffset=-1,missing=false,previous=null,pending=null,ack=null,cut=false,prefix='';
 function cancelAck(){
  if(ack)clearTimeout(ack.timer);
  ack=null;
 }
 function invalidate(){
  cancelAck();pending=null;previous=null;cut=true;missing=false;
 }
 function send(){
  if(!pending||cut)return;
  const {id,content}=pending;pending=null;
  const event_id=randomUUID();
  cancelAck();
  const timer=setTimeout(()=>{if(ack?.event_id===event_id){ack=null;report('local_ack_unknown')}},8000);
  timer.unref?.();ack={event_id,timer};
  try{
   route.send(JSON.stringify({type:'session.commentary.append',event_id,delegation_id:id,content}));
   report(content===unknown?'local_limit_sent':'local_result_sent');
  }catch{clearTimeout(timer);ack=null;report('local_send_failed')}
 }
 function handle(e){
  if(e.type==='session.input_transcript.delta'&&typeof e.delta==='string'&&e.delta.trim()){
   const end=e.end_ms;
   if(!Number.isFinite(end)||end<latest)return false;
   latest=end;
   const input=normalize(e.delta);
   const words=input.match(/[a-z0-9]+/g)||[];
   if(prefix&&/^[a-z0-9]/.test(input))words.push(prefix+words[0]);
   const tail=words.at(-1);
   prefix=/[a-z0-9]$/.test(input)&&prefixes.has(tail)?tail:'';

   const flags=Object.keys(terms).filter(k=>words.some(w=>terms[k].test(w)));
   marks.push({end,flags,follow:words.some(w=>/^(eso|entonces|tambien|despues|cuanto|quien|como|ellos|ella)$/.test(w))});
   if(marks.length>120)marks.shift();
   if(flags.includes('stop')||flags.includes('private')){pending=null;previous=null}
   return false;
  }
  if(e.type==='session.commentary.appended'||e.type==='error'){
   const id=e.type==='error'?e.error?.client_event_id:e.client_event_id;
   if(!ack||id!==ack.event_id)return false;
   clearTimeout(ack.timer);ack=null;
   report(e.type==='error'?'local_result_rejected':'local_context_accepted');
   return true;
  }
  if(e.type!=='session.delegation.created')return false;
  const d=e.delegation;
  if(d?.target!=='client'||typeof d.id!=='string'||!d.id){report('unexpected_target');return true}
  if(seen.has(d.id))return true;
  seen.add(d.id);
  const at=e.offset_ms;
  if(!Number.isFinite(at)||at<lastOffset){report('local_stale');return true}
  lastOffset=at;
  const eligible=marks.filter(m=>m.end<=at);
  marks=marks.filter(m=>m.end>at);
  const newest=eligible.at(-1);
  if(!newest&&missing){report('local_no_new_input');return true}
  missing=!newest;
  const topics=new Set();
  for(let i=eligible.length-1;i>=0;i--){
   // Bound cross-topic contamination; this never starts/stops playback or schedules a reply.
   if(i<eligible.length-1&&eligible[i+1].end-eligible[i].end>3500)break;
   for(const f of eligible[i].flags)topics.add(f);
  }
  if(!topics.size&&previous&&eligible.slice(-4).some(m=>m.follow))topics.add(previous);
  prefix='';
  previous=topics.has('private')?null:([...topics].find(x=>cards[x])||null);
  const content=answer(cards,topics);
  pending=content?{id:d.id,content}:null;
  if(!content){
   previous=null;report('local_pause');
   // Explicit stop: suppress an automated acknowledgement, never use this as a factual result.
   try{route.send(JSON.stringify({type:'session.thinking.append',event_id:randomUUID(),delegation_id:d.id,content:''}))}
   catch{report('local_send_failed')}
   return true;
  }
  send();return true;
 }
 handle.invalidate=invalidate;
 handle.invalidate.resume=()=>{cut=false;send()};
 return handle;
}
module.exports={client,reference,answer};

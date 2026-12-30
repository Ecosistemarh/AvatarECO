/* AvatarECO: WebRTC GPT-Live -> PCM24k -> LiveAvatar LITE; una fuente audible. */
(function(){
'use strict';
const liveKit=()=>import('https://esm.sh/livekit-client@2.26.1?bundle');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function deadline(p,ms,label){let t;return Promise.race([p,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error(label)),ms);})]).finally(()=>clearTimeout(t));}
const institutional=()=>location.origin==='https://ecosistemarh.github.io';
const official='https://avatereco-live.onrender.com';
function baseUrl(){
 if(institutional())return official;
 const v=new URL(location.href).searchParams.get('liveBackend');
 if(v){const u=new URL(v);if(u.protocol!=='https:')throw Error('El motor requiere HTTPS');return u.origin;}
 return location.hostname==='avatereco-live.onrender.com'?location.origin:'https://avatereco-live.onrender.com';
}
async function post(base,path,body,signal,keepalive=false){const r=await fetch(base+path,{keepalive,method:'POST',...(institutional()?{redirect:'error'}:{}),headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal});const d=await r.json();if(!r.ok&&body.mode==='unieco'&&path==='/api/live/prepare'&&([400,413].includes(r.status)||(body.mobilePreset&&[403,503].includes(r.status))))throw Object.assign(Error(d.error),{briefRejected:true});if(!r.ok)throw Error(d.error+(d.upstreamStatus?' (HTTP '+d.upstreamStatus+')':''));return d;}
function encode(bytes){let s='';for(let i=0;i<bytes.length;i++)s+=String.fromCharCode(bytes[i]);return btoa(s);}
class EcoLiveBridge{
 constructor({base,context,mic,audioContext,onEvent,onError}){
  Object.assign(this,{base,context,mic,ctx:audioContext,onEvent,onError});this.media=new MediaStream();this.abort=new AbortController();this.closed=false;this.events=new Map();this.speaking=false;this.suppressed=false;this.lastUser=0;this.audioRoute='pending';this.voiceEpoch=0;this.voiceToken=null;
 }
 emit(type,data){this.onEvent?.(type,data);}
 send(type,data={}){if(this.ws?.readyState===1&&this.ws.bufferedAmount<512000){this.ws.send(JSON.stringify({type,voiceToken:this.voiceToken,...data}));return true;}return false;}
 fail(e){if(this.closed||this.failed)return;this.failed=true;this.onError?.(e instanceof Error?e:Error(String(e)));void this.stop().catch(()=>{});}
 async prepare(options={}){
  this.mode=options.mode==='unieco'?'unieco':options.mode==='santa'?'santa':'event';
  if(institutional()){
   if(this.base!==official)throw Error('Destino no autorizado');
  }
  if(this.mode==='unieco')this.uniRequested=true;
  if(this.mode==='event'&&this.requireEventClose)this.eventPrepareRequested=true;
  const start=performance.now();
  let d;
  try{d=await post(this.base,'/api/live/prepare',options,this.abort.signal)}
  catch(e){if(e.briefRejected)this.uniRequested=false;throw e}
  this.briefReady=d.briefReady===true;
  this.handle=d.handle;this.maxSessionSeconds=d.maxSessionSeconds;if(this.closed&&this.mode==='event'&&this.requireEventClose){this.eventStopConfirmed=false;await this.stopEventConfirmed();throw Error('Preparación cancelada');}if(this.closed&&this.mode==='unieco'){
   const late=await post(this.base,'/api/live/stop',{handle:d.handle},AbortSignal.timeout(18000),true);
   if(late?.closed!==true)throw Error('Cierre remoto no confirmado');
   throw Error('Preparación cancelada');
  }if(this.closed){await post(this.base,'/api/live/stop',{handle:d.handle}).catch(()=>{});throw Error('Preparación cancelada');}
  if(options.mobilePreset&&!this.briefReady)throw Error('Precarga no disponible');
  const u=new URL(this.base);u.protocol='wss:';u.pathname='/api/avatar/ws';u.searchParams.set('handle',this.handle);
  const ws=this.ws=new WebSocket(u);
  if(this.mode==='unieco')this.sdkTask=liveKit().catch(()=>null);
  await deadline(new Promise((resolve,reject)=>{
   if(this.mode==='event'&&this.requireEventClose)this.eventPrepareReject=reject;
   ws.onmessage=async ev=>{if(this.closed)return;try{const m=JSON.parse(ev.data);
    if(m.type==='avatar_media'){await this.connectRoom(m);return;}
    if(m.type==='avatar_ready'){this.ready=true;this.emit('prepared',{ms:performance.now()-start});resolve();return;}
    if(m.type==='avatar_error'){throw Error('LiveAvatar: '+m.reason);}
    if(m.type==='santa_ending'&&this.mode==='santa'){this.emit('santaEnding',m);return;}
    if(m.type==='santa_expired'&&this.mode==='santa'){this.emit('santaExpired',m);return;}
    if(m.type==='voice_error'){if(!m.voiceToken||m.voiceToken===this.voiceToken)this.emit('voiceError',{reason:m.reason});return;}
    if(['avatar_speak_start','avatar_speak_end','avatar_interrupted','audio_first_pcm','audio_stats','bridge_backpressure'].includes(m.type)&&(!this.voiceToken||(m.voiceToken&&m.voiceToken!==this.voiceToken)))return;
    if(m.type==='bridge_backpressure'){this.emit('voiceError',{reason:'El puente de audio perdió continuidad. La intervención se detendrá.'});return;}
    if(this.mode==='unieco'&&m.type==='resume_status'&&m.voiceToken===this.voiceToken)this.emit('resumeStatus',m);
    if(this.mode==='unieco'&&this.floorPending){
     if(m.type==='floor_ready'&&m.voiceToken===this.voiceToken){
      clearTimeout(this.floorTimer);this.floorPending=false;this.suppressed=false;this.playingId=null;this.speaking=false;this.flushStandaloneDelay();this.standaloneFloorReady();this.emit('floorReady',m);
     }
     if(['avatar_speak_start','avatar_speak_end','avatar_interrupted','floor_ready'].includes(m.type))return;
    }
    if(m.type==='uni_turn'){
     if(this.mode==='unieco'&&this.voiceToken&&m.voiceToken===this.voiceToken){this.standaloneObserveTurn(m);this.emit('turn',{turn:m.turn,state:m.state});}
     return;
    }
    if(m.type==='avatar_speak_start'){this.eventAvatarStarted();this.standaloneAvatarStarted();this.speaking=true;this.playingId=m.utterance;this.emit('speakStart',m);}
    if(m.type==='avatar_speak_end'){if(this.playingId&&m.utterance&&m.utterance!==this.playingId)return;this.speaking=false;this.audioPending=false;if(m.interrupted){this.clearEventDelay();this.flushStandaloneDelay();}this.emit('speakEnd',m);}
    if(m.type==='avatar_interrupted'){
     // Floor ACKs are handled above. A late, uncorrelated clear cannot end a newer utterance.
     if(this.mode==='unieco'&&this.speaking&&this.playingId)return;
     this.clearEventDelay();this.flushStandaloneDelay();this.emit('interrupted',m);
    }
    if(m.type==='audio_first_pcm')this.emit('firstPCM',{});
    if(m.type==='audio_stats')this.emit('audioStats',m);
    if(m.type==='avatar_stage')this.emit('stage',m);
   }catch(e){reject(e);this.fail(e);}};
   ws.onclose=()=>{if(!this.closed){const e=Error('Conexión audiovisual cerrada');reject(e);this.fail(e);}};
   ws.onerror=()=>{const e=Error('Error en canal audiovisual');reject(e);this.fail(e);};
  }),65000,'LiveAvatar no confirmó preparación').finally(()=>{this.eventPrepareReject=null;});
  return this;
 }
 async connectRoom(m){
  if(this.mode==='unieco'&&!this.ready&&!this.pc&&!this.draft)this.primeOffer();
  const sdk=(await this.sdkTask)||await liveKit();if(this.closed)return;
  const room=this.room=new sdk.Room({adaptiveStream:false,dynacast:false});
  const add=track=>{if(this.closed||!track?.mediaStreamTrack)return;const t=track.mediaStreamTrack;if(!this.media.getTracks().some(x=>x.id===t.id)){for(const old of this.media.getTracks().filter(x=>x.kind===t.kind))this.media.removeTrack(old);this.media.addTrack(t);if(t.kind==='audio')this.checkStandaloneAutoReference();}};
  room.on(sdk.RoomEvent.TrackSubscribed,add);
  room.on(sdk.RoomEvent.TrackUnsubscribed,track=>{const t=track.mediaStreamTrack;if(t){this.media.removeTrack(t);if(t.kind==='audio')this.checkStandaloneAutoReference();}});
  room.on(sdk.RoomEvent.Disconnected,()=>{if(!this.closed)this.fail(Error('LiveKit desconectado'));});
  await room.connect(m.url,m.token,{autoSubscribe:true});
  if(this.closed){await room.disconnect();return;}
  for(const p of room.remoteParticipants.values())for(const pub of p.trackPublications.values())if(pub.track)add(pub.track);
  const start=performance.now();while(!this.closed&&(!this.media.getVideoTracks().length||!this.media.getAudioTracks().length)&&performance.now()-start<25000)await sleep(100);
  if(this.closed)return;
  if(!this.media.getVideoTracks().length||!this.media.getAudioTracks().length)throw Error('LiveKit no entregó ambas pistas');
  this.send('media_ready',{ok:true});
 }
 async attach(video){if(this.closed)throw Error('Sesión cerrada');this.outputVideo=video;let media=this.media;const track=this.media.getAudioTracks()[0];
  // UniECO conserva ambas pistas remotas y sus reemplazos en el mismo reproductor.
  if(this.mode==='event'){
   // Una sola salida de nivel fijo para todo el evento. Nunca alternar pista cruda/procesada.
   if(!track||!this.ctx)throw Error('La salida de audio del evento aún no está disponible');
   if(this.ctx.state!=='running')await this.ctx.resume();
   if(this.closed||this.ctx.state!=='running')throw Error('Activa el sonido del navegador');
   if(this.gainTrack!==track||this.gainContext!==this.ctx){
    for(const n of this.gainNodes||[])try{n.disconnect();}catch{}
    for(const t of this.gainStream?.getTracks()||[])t.stop();
    const source=this.ctx.createMediaStreamSource(new MediaStream([track])),gain=this.ctx.createGain(),compressor=this.ctx.createDynamicsCompressor(),guard=this.ctx.createWaveShaper(),dest=this.ctx.createMediaStreamDestination();
    // Conserva la ganancia nominal; compresión suave de picos, sin ajuste automático por escena.
    gain.gain.value=1.8;compressor.threshold.value=-9;compressor.knee.value=8;compressor.ratio.value=4;compressor.attack.value=.004;compressor.release.value=.18;
    const curve=new Float32Array(1025);for(let i=0;i<curve.length;i++){const x=2*i/(curve.length-1)-1,q=Math.abs(x);curve[i]=Math.sign(x)*(q<=.8?q:.8+.16*Math.tanh((q-.8)/.16));}guard.curve=curve;guard.oversample='none';
    source.connect(gain);gain.connect(compressor);compressor.connect(guard);guard.connect(dest);
    this.gainNodes=[source,gain,compressor,guard];this.gainTrack=track;this.gainContext=this.ctx;this.gainStream=dest.stream;
   }
   this.outputProfile='nivel fijo';
   const output=[...this.media.getVideoTracks(),...this.gainStream.getAudioTracks()];
   const present=video.srcObject?.getTracks?.()||[];if(this.eventAudioEffective==='openai'||this.eventAuto)video.muted=true;
   if(present.length===output.length&&output.every(t=>present.includes(t)))return Promise.resolve();
   media=new MediaStream(output);
  }else if(this.mode!=='unieco'&&track&&this.ctx?.state==='running'){if(this.gainTrack!==track){for(const n of this.gainNodes||[])try{n.disconnect();}catch{};const source=this.ctx.createMediaStreamSource(new MediaStream([track])),gain=this.ctx.createGain(),compressor=this.ctx.createDynamicsCompressor(),dest=this.ctx.createMediaStreamDestination();gain.gain.value=1.8;compressor.threshold.value=-5;compressor.knee.value=3;compressor.ratio.value=16;compressor.attack.value=.003;compressor.release.value=.12;source.connect(gain);gain.connect(compressor);compressor.connect(dest);this.gainNodes=[source,gain,compressor];this.gainTrack=track;this.gainStream=dest.stream;}media=new MediaStream([...this.media.getVideoTracks(),...this.gainStream.getAudioTracks()]);}video.srcObject=media;video.playsInline=true;video.setAttribute('playsinline','');return Promise.resolve();}
 // Event-only alternate playback. One model session, one avatar feed, one audible route.
 configureEventOutput(route,delay){
  if(this.mode!=='event'||this.pc||this.voiceToken)throw Error('Termina la intervención antes de cambiar el audio');
  if(!['avatar','openai','auto'].includes(route)||!Number.isFinite(delay)||delay<.4||delay>3.5)throw Error('Ajuste de audio no válido');
  this.eventAudioSelected=route;this.eventAudioDelay=delay;
 }
 eventAudioStatus(reason='',estimate=null){
  this.emit('eventAudioOutput',{selected:this.eventAudioSelected||'avatar',effective:this.eventAudioEffective||'avatar',delay:this.eventAudioDelay||1.8,reason,estimate});
 }
 stopEventProbe(){
  clearInterval(this.eventAudioTimer);this.eventAudioTimer=null;clearTimeout(this.eventAudioWait);this.eventAudioWait=null;
  try{this.eventAvatarProbeSource?.disconnect(this.eventAvatarProbe);}catch{}
  try{this.eventAvatarProbe?.disconnect();}catch{}
  this.eventAvatarProbe=this.eventAvatarProbeSource=this.eventAvatarSamples=null;
 }
 dropEventDirect(){
  const d=this.eventDirect;this.eventDirect=null;if(!d)return;
  try{d.gate.gain.value=0;}catch{}
  d.track.removeEventListener?.('ended',d.ended);d.ctx?.removeEventListener?.('statechange',d.contextChanged);
  for(const n of [d.source,d.analyser,d.delay,d.gate])try{n?.disconnect();}catch{}
 }
 clearEventOutput(){
  if(this.mode!=='event')return;
  this.stopEventProbe();this.dropEventDirect();this.dropEventAuto();this.eventAudioEffective='off';this.eventAudioSignalAt=null;
 }
 useEventAvatar(reason){
  if(this.mode!=='event'||this.eventAudioEffective!=='pending')return;
  this.stopEventProbe();this.dropEventDirect();this.eventAudioEffective='avatar';
  if(this.outputVideo&&!this.closed)this.outputVideo.muted=false;
  this.eventAudioStatus(reason);
 }
 initEventOutput(epoch){
  if(this.mode!=='event')return;
  this.clearEventOutput();this.eventAudioEffective=this.eventAudioSelected==='openai'?'pending':'avatar';
  if(this.outputVideo)this.outputVideo.muted=false;
  if(this.eventAudioEffective==='avatar'){this.eventAudioStatus();return;}
  try{
   const source=this.gainNodes?.[0];if(!source||!this.ctx)throw Error('Salida LiveAvatar no disponible');
   const probe=this.ctx.createAnalyser();probe.fftSize=512;source.connect(probe);this.eventAvatarProbeSource=source;this.eventAvatarProbe=probe;this.eventAvatarSamples=new Float32Array(probe.fftSize);
   let lastProbe=performance.now();this.eventAudioTimer=setInterval(()=>{
    if(this.closed||this.voiceEpoch!==epoch||this.eventAudioEffective!=='pending'){this.stopEventProbe();return;}
    // If the avatar is already emitting signal, do not switch mid-utterance.
    const energy=(node,samples)=>{node.getFloatTimeDomainData(samples);let e=0;for(const v of samples)e+=v*v;return Math.sqrt(e/samples.length);};
    try{
     if(energy(this.eventAvatarProbe,this.eventAvatarSamples)>.003){this.useEventAvatar('LiveAvatar inició antes de que se confirmara la voz original');return;}
     const d=this.eventDirect,stamp=performance.now(),gap=stamp-lastProbe;lastProbe=stamp;if(!d)return;
     const signal=energy(d.analyser,d.samples)>.003;if(signal&&gap>=Math.round((this.eventAudioDelay||1.8)*1000)-80){this.useEventAvatar('La comprobación de audio local llegó demasiado tarde');return;}
     if(signal){d.hits++;if(d.hits===1)d.first=performance.now();}else{d.hits=0;d.first=null;}
     if(d.hits>=2&&this.outputVideo&&this.ctx.state==='running'){
      // Gate first then unmute ONE route. Buffered first syllable is still in the delay.
      this.outputVideo.muted=true;d.gate.gain.value=1;this.eventAudioSignalAt=d.first;this.eventAudioEffective='openai';this.stopEventProbe();this.eventAudioStatus();
     }
    }catch(e){this.useEventAvatar('No se pudo comprobar la pista original');}
   },20);this.eventAudioStatus('Comprobando pista de OpenAI; LiveAvatar queda disponible como respaldo');
  }catch(e){this.useEventAvatar('No se pudo preparar la comprobación local');}
 }
 eventOriginalTrack(track,epoch){
  if(this.mode!=='event'||this.eventAudioEffective!=='pending'||this.voiceEpoch!==epoch||this.eventDirect)return;
  let d=null;
  try{
   if(track.readyState==='ended'||this.ctx.state!=='running')throw Error('Pista no disponible');
   const ctx=this.ctx,source=ctx.createMediaStreamSource(new MediaStream([track])),analyser=ctx.createAnalyser(),delay=ctx.createDelay(4),gate=ctx.createGain();
   analyser.fftSize=512;delay.delayTime.value=this.eventAudioDelay||1.8;gate.gain.value=0;
   d=this.eventDirect={track,ctx,source,analyser,delay,gate,hits:0,first:null,samples:new Float32Array(analyser.fftSize)};
   source.connect(analyser);source.connect(delay);delay.connect(gate);gate.connect(ctx.destination);
   d.ended=()=>{if(this.voiceEpoch!==epoch||this.eventDirect!==d)return;if(this.eventAudioEffective==='pending')this.useEventAvatar('La pista original terminó antes de confirmar audio');else if(this.eventAudioEffective==='openai'){this.dropEventDirect();this.emit('voiceError',{reason:'La pista original de OpenAI terminó. Intervención detenida; vuelve a elegir Audio LiveAvatar si es necesario.'});}};
   d.contextChanged=()=>{if(this.voiceEpoch!==epoch||this.eventDirect!==d||ctx.state==='running')return;if(this.eventAudioEffective==='pending')this.useEventAvatar('El audio local no está activo');else if(this.eventAudioEffective==='openai'){this.dropEventDirect();this.emit('voiceError',{reason:'El audio local se suspendió; intervención detenida.'});}};
   track.addEventListener?.('ended',d.ended,{once:true});ctx.addEventListener?.('statechange',d.contextChanged);
  }catch(e){this.useEventAvatar('El navegador no pudo preparar la pista original');}
 }
 eventAvatarStarted(){
  if(this.mode!=='event')return;
  if(this.eventAudioEffective==='pending'){this.useEventAvatar('El avatar empezó a hablar sin confirmar señal original');return;}
  if(this.eventAudioEffective==='openai'&&Number.isFinite(this.eventAudioSignalAt)){const estimate=Math.max(0,performance.now()-this.eventAudioSignalAt);this.eventAudioSignalAt=null;this.eventAudioStatus('',estimate);}
 }
 clearEventDelay(){
  if(this.cutEventAuto())return;
  const d=this.eventDirect;if(this.mode!=='event'||this.eventAudioEffective!=='openai'||!d)return;
  try{
   d.gate.gain.value=0;d.source.disconnect(d.delay);d.delay.disconnect();
   const n=d.ctx.createDelay(4);n.delayTime.value=this.eventAudioDelay||1.8;d.source.connect(n);n.connect(d.gate);d.delay=n;d.gate.gain.value=1;
  }catch(e){this.dropEventDirect();this.emit('voiceError',{reason:'No se pudo limpiar el audio retrasado; intervención detenida.'});}
 }
 // Event-only adaptive synchronization. Worklet reference is never a second audible path.
 async initEventAuto(epoch){
  if(this.mode!=='event'||this.eventAudioSelected!=='auto')return;
  this.clearEventOutput();let a=null;
  try{
   const ctx=this.ctx,v=this.outputVideo,track=this.gainStream?.getAudioTracks()[0];if(!ctx||!v||!track||ctx.state!=='running'||!ctx.audioWorklet||typeof AudioWorkletNode!=='function')throw Error('Sin motor local compatible');
   await deadline(ctx.audioWorklet.addModule(new URL('avatar-sync-worklet.js?v=1',document.baseURI)),5000,'Sincronizador local no disponible');
   if(this.closed||this.voiceEpoch!==epoch)return;
   const node=new AudioWorkletNode(ctx,'eco-event-sync',{numberOfInputs:2,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'}),ref=ctx.createMediaStreamSource(new MediaStream([track])),gate=ctx.createGain();
   a=this.eventAuto={epoch,ctx,node,ref,gate,route:null,generation:0,cutPending:false,lastCutAt:-Infinity};gate.gain.value=1;
   node.port.onmessage=e=>{
    if(this.eventAuto!==a||this.closed||this.voiceEpoch!==epoch)return;
    const m=e.data;if(m.generation!==a.generation)return;
    if(m.type==='cut'){a.cutPending=false;gate.gain.value=1;return;}
    if(m.type==='waiting'){this.eventAudioEffective='auto-wait';a.route=null;this.eventAudioStatus(m.reason);return;}
    if(m.type==='route'){
     a.route=m.route;this.eventAudioEffective=m.route==='openai'?'auto-openai':'auto-avatar';
     this.eventAudioStatus(m.reason,Number.isFinite(m.lagMs)?m.lagMs:null);
    }
   };
   a.error=()=>{if(this.eventAuto===a){this.dropEventAuto();this.emit('voiceError',{reason:'Se interrumpió el sincronizador local; vuelve a iniciar con Audio LiveAvatar o modo manual.'});}};
   a.state=()=>{if(this.eventAuto===a&&ctx.state!=='running')a.error();};
   node.addEventListener('processorerror',a.error);ctx.addEventListener?.('statechange',a.state);
   ref.connect(node,0,1);node.connect(gate);
   v.muted=true;gate.connect(ctx.destination);this.eventAudioEffective='auto-wait';this.eventAudioStatus('Comparando audio original con referencia LiveAvatar');
  }catch(e){
   this.dropEventAuto();if(this.closed||this.voiceEpoch!==epoch)return;
   if(this.outputVideo)this.outputVideo.muted=false;this.eventAudioEffective='avatar';this.eventAudioStatus('Sincronía automática no disponible; Audio LiveAvatar');
  }
 }
 receiveEventAutoTrack(track,epoch){
  const a=this.eventAuto;if(this.mode!=='event'||!a||a.epoch!==epoch||a.track===track)return;
  if(a.track){this.dropEventAuto();this.emit('voiceError',{reason:'Cambió la pista original durante la sincronización; vuelve a iniciar.'});return;}
  try{
   if(track.readyState==='ended')return;
   a.track=track;a.original=a.ctx.createMediaStreamSource(new MediaStream([track]));a.original.connect(a.node,0,0);
   a.ended=()=>{if(this.eventAuto!==a)return;if(a.route==='openai'){this.dropEventAuto();this.emit('voiceError',{reason:'Finalizó la pista original durante la locución; vuelve a iniciar.'});}else{try{a.original?.disconnect();}catch{}a.original=null;}};
   track.addEventListener?.('ended',a.ended,{once:true});
  }catch(e){try{a.original?.disconnect();}catch{}a.original=null;}
 }
 dropEventAuto(){
  const a=this.eventAuto;this.eventAuto=null;if(!a)return;
  try{a.gate.gain.value=0;}catch{}
  try{a.node.port.onmessage=null;a.node.port.postMessage({type:'stop'});}catch{}
  a.track?.removeEventListener?.('ended',a.ended);a.node.removeEventListener?.('processorerror',a.error);a.ctx.removeEventListener?.('statechange',a.state);
  for(const n of [a.original,a.ref,a.node,a.gate])try{n?.disconnect();}catch{}
 }
 cutEventAuto(){
  const a=this.eventAuto;if(!a)return false;
  if(a.cutPending||(!a.route&&performance.now()-a.lastCutAt<350))return true;
  try{a.gate.gain.value=0;a.route=null;a.cutPending=true;a.lastCutAt=performance.now();a.generation++;a.node.port.postMessage({type:'cut',generation:a.generation});this.eventAudioEffective='auto-wait';this.eventAudioStatus('Audio pendiente descartado; esperando nueva voz');}
  catch(e){this.dropEventAuto();this.emit('voiceError',{reason:'No se pudo limpiar el audio automático'});}
  return true;
 }
 // Independent UniECO presenter, desktop or mobile: same local DSP as event, distinct lifecycle and raw reference.
 syncStandaloneAutoGate(){
  const a=this.standaloneAuto;if(!a)return;
  a.gate.gain.value=!this.standaloneHeld&&!this.floorPending&&!this.standaloneFloorWaiting&&!a.cutPending?1:0;
 }
 async initStandaloneAuto(epoch){
  let a=null;const ctx=this.ctx,v=this.outputVideo;
  try{
   const track=this.media.getAudioTracks()[0];
   if(!ctx||!v||!track||track.readyState==='ended'||ctx.state!=='running'||!ctx.audioWorklet||typeof AudioWorkletNode!=='function')throw Error('Sin motor local compatible');
   v.muted=true;
   await deadline(ctx.audioWorklet.addModule(new URL('avatar-sync-worklet.js?v=1',document.baseURI)),5000,'Sincronizador local no disponible');
   if(this.closed||this.voiceEpoch!==epoch)return;
   if(track!==this.media.getAudioTracks()[0]||track.readyState==='ended')throw Error('Cambió la referencia durante la preparación');
   const node=new AudioWorkletNode(ctx,'eco-event-sync',{numberOfInputs:2,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'}),ref=ctx.createMediaStreamSource(new MediaStream([track])),gate=ctx.createGain();
   a=this.standaloneAuto={epoch,ctx,node,ref,refTrack:track,gate,route:null,generation:0,cutPending:false};gate.gain.value=0;
   node.port.onmessage=e=>{
    if(this.standaloneAuto!==a||this.closed||this.voiceEpoch!==epoch||e.data.generation!==a.generation)return;
    const m=e.data;
    if(m.type==='cut'){a.cutPending=false;this.syncStandaloneAutoGate();return;}
    if(m.type==='waiting'){a.route=null;this.standaloneEffective='auto-wait';this.standaloneStatus(m.reason);return;}
    if(m.type==='route'){
     a.route=m.route;if(this.standaloneHeld||this.floorPending||this.standaloneFloorWaiting)a.heldRoute=true;this.standaloneEffective=m.route==='openai'?'auto-openai':'auto-avatar';
     this.standaloneStatus(m.reason,Number.isFinite(m.lagMs)?m.lagMs:null);
    }
   };
   a.error=()=>this.failStandaloneAuto(a,'Se interrumpió el sincronizador local');
   a.state=()=>{if(ctx.state!=='running')a.error();};
   a.refEnded=()=>this.failStandaloneAuto(a,'Finalizó la referencia LiveAvatar');
   node.addEventListener('processorerror',a.error);ctx.addEventListener?.('statechange',a.state);track.addEventListener?.('ended',a.refEnded,{once:true});
   ref.connect(node,0,1);node.connect(gate);gate.connect(ctx.destination);
   this.standaloneEffective='auto-wait';this.syncStandaloneAutoGate();this.standaloneStatus('Comparando audio original con referencia LiveAvatar');
   if(this.standaloneOriginal)this.receiveStandaloneAutoTrack(this.standaloneOriginal,epoch);
  }catch(e){
   this.dropStandaloneAuto();if(this.closed||this.voiceEpoch!==epoch)return;
   this.standaloneEffective='avatar';if(v)v.muted=!!this.standaloneHeld;
   this.standaloneStatus('Sincronía automática no disponible; Audio LiveAvatar');
  }
 }
 checkStandaloneAutoReference(){
  const a=this.standaloneAuto;if(a&&this.media.getAudioTracks()[0]!==a.refTrack)this.failStandaloneAuto(a,'Cambió la referencia LiveAvatar; vuelve a iniciar.');
 }
 receiveStandaloneAutoTrack(track,epoch){
  const a=this.standaloneAuto;if(!a||a.epoch!==epoch||a.track===track)return;
  if(a.track){this.failStandaloneAuto(a,'Cambió la pista original; vuelve a iniciar.');return;}
  try{
   if(track.readyState==='ended')return;
   a.track=track;a.original=a.ctx.createMediaStreamSource(new MediaStream([track]));a.original.connect(a.node,0,0);
   a.ended=()=>this.failStandaloneAuto(a,'Finalizó la pista original; vuelve a iniciar.');
   track.addEventListener?.('ended',a.ended,{once:true});
  }catch(e){this.failStandaloneAuto(a,'No se pudo conectar la pista original');}
 }
 failStandaloneAuto(a,reason){
  if(this.standaloneAuto!==a||this.closed)return;
  this.standaloneEffective='auto-error';if(this.outputVideo)this.outputVideo.muted=true;
  this.dropStandaloneAuto();this.emit('voiceError',{reason});
 }
 dropStandaloneAuto(){
  const a=this.standaloneAuto;this.standaloneAuto=null;if(!a)return;
  try{a.gate.gain.value=0;}catch{}
  try{a.node.port.onmessage=null;a.node.port.postMessage({type:'stop'});}catch{}
  a.track?.removeEventListener?.('ended',a.ended);a.refTrack?.removeEventListener?.('ended',a.refEnded);
  a.node.removeEventListener?.('processorerror',a.error);a.ctx.removeEventListener?.('statechange',a.state);
  for(const n of [a.original,a.ref,a.node,a.gate])try{n?.disconnect();}catch{}
 }
 cutStandaloneAuto(){
  const a=this.standaloneAuto;if(!a)return false;
  try{a.gate.gain.value=0;a.route=null;a.heldRoute=false;a.cutPending=true;a.generation++;a.node.port.postMessage({type:'cut',generation:a.generation});this.standaloneEffective='auto-wait';this.standaloneStatus('Audio pendiente descartado; esperando nueva voz');}
  catch(e){this.failStandaloneAuto(a,'No se pudo limpiar el audio automático');}
  return true;
 }
 // Opt-in only from AvatarECO's independent UniECO presenter, never the classroom.
 configureStandaloneAudio(route,delay,allowAuto=false){
  if(this.mode!=='unieco'||(!['avatar','openai'].includes(route)&&!(allowAuto===true&&route==='auto'))||!Number.isFinite(delay)||delay<.4||delay>3.5)throw Error('Ajuste de audio no válido');
  if(this.voiceToken&&(!this.standaloneWarm||this.standaloneArmed||this.mic))throw Error('Termina el diálogo antes de cambiar el audio');
  this.standaloneConfigured=true;this.standaloneSelected=route;this.standaloneDelay=delay;
  if(this.voiceToken){this.dropStandaloneAudio();this.standaloneEffective=route==='auto'?'auto-wait':route==='openai'?'pending':'avatar';this.standaloneStatus();}
 }
 standaloneStatus(reason='',estimate=null){
  if(this.standaloneConfigured)this.emit('standaloneAudioOutput',{selected:this.standaloneSelected,effective:this.standaloneEffective||'avatar',delay:this.standaloneDelay,reason,...(this.standaloneSelected==='auto'?{estimate}:{})});
 }
 dropStandaloneProbe(){
  clearInterval(this.standaloneTimer);this.standaloneTimer=null;
  for(const n of [this.standaloneProbeSource,this.standaloneProbe])try{n?.disconnect();}catch{}
  this.standaloneProbeSource=this.standaloneProbe=this.standaloneProbeSamples=null;
 }
 dropStandaloneAudio(){
  this.dropStandaloneAuto();this.dropStandaloneProbe();const d=this.standaloneDirect;this.standaloneDirect=null;if(!d)return;
  try{d.gate.gain.value=0;}catch{}
  d.track.removeEventListener?.('ended',d.ended);d.ctx.removeEventListener?.('statechange',d.contextChanged);
  for(const n of [d.source,d.analyser,d.delay,d.gate])try{n?.disconnect();}catch{}
 }
 clearStandaloneAudio(){
  if(!this.standaloneConfigured)return;
  this.dropStandaloneAudio();this.standaloneOriginal=null;this.standaloneEffective='off';this.standaloneArmed=false;this.standaloneHeld=true;this.standaloneDropOnResume=false;this.standaloneFloorWaiting=false;this.standaloneLatestTurn=0;
 }
 initStandaloneAudio(warm,epoch){
  if(!this.standaloneConfigured||this.mode!=='unieco')return;
  this.clearStandaloneAudio();this.standaloneWarm=warm;this.standaloneEpoch=epoch;this.standaloneHeld=warm;
  if(this.standaloneSelected==='auto'){if(warm){this.standaloneEffective='auto-wait';this.standaloneStatus('Esperando permiso de audio');return;}return this.initStandaloneAuto(epoch);}
  this.standaloneEffective=this.standaloneSelected==='openai'?'pending':'avatar';
  this.standaloneStatus();
  if(!warm)this.armStandaloneAudio();
 }
 fallbackStandalone(reason){
  if(!this.standaloneConfigured||this.standaloneEffective!=='pending')return;
  this.dropStandaloneAudio();this.standaloneEffective='avatar';
  if(this.outputVideo)this.outputVideo.muted=!!this.standaloneHeld;
  this.standaloneStatus(reason);
 }
 armStandaloneAudio(){
  if(!this.standaloneConfigured||this.standaloneEffective!=='pending'||this.standaloneArmed||this.ctx?.state!=='running')return;
  this.standaloneArmed=true;const epoch=this.standaloneEpoch;
  try{
   const track=this.media.getAudioTracks()[0];if(!track)throw Error('Audio de respaldo no disponible');
   const source=this.ctx.createMediaStreamSource(new MediaStream([track])),probe=this.ctx.createAnalyser();probe.fftSize=512;source.connect(probe);
   this.standaloneProbeSource=source;this.standaloneProbe=probe;this.standaloneProbeSamples=new Float32Array(512);
   let last=performance.now();
   this.standaloneTimer=setInterval(()=>{
    if(this.closed||epoch!==this.voiceEpoch||this.standaloneEffective!=='pending'){this.dropStandaloneProbe();return;}
    const now=performance.now(),gap=now-last;last=now;
    const energy=(node,samples)=>{node.getFloatTimeDomainData(samples);let sum=0;for(const v of samples)sum+=v*v;return Math.sqrt(sum/samples.length);};
    try{
     if(!this.standaloneHeld&&energy(this.standaloneProbe,this.standaloneProbeSamples)>.003){this.fallbackStandalone('LiveAvatar inició antes de confirmar voz original');return;}
     const d=this.standaloneDirect;if(!d||this.standaloneHeld)return;
     const signal=energy(d.analyser,d.samples)>.003;
     if(signal&&gap>=Math.round(this.standaloneDelay*1000)-80){this.fallbackStandalone('La comprobación local llegó tarde');return;}
     d.hits=signal?d.hits+1:0;
     if(d.hits>=2&&this.outputVideo&&this.ctx.state==='running'){
      this.outputVideo.muted=true;d.gate.gain.value=1;this.standaloneEffective='openai';this.dropStandaloneProbe();this.standaloneStatus();
     }
    }catch(e){this.fallbackStandalone('No se pudo comprobar audio original');}
   },20);
   if(this.standaloneOriginal)this.prepareStandaloneTrack(this.standaloneOriginal,epoch);
  }catch(e){this.fallbackStandalone('No se pudo preparar audio local');}
 }
 receiveStandaloneTrack(track,epoch){
  if(!this.standaloneConfigured||this.mode!=='unieco'||epoch!==this.standaloneEpoch)return;
  if(this.standaloneSelected==='auto'){
   if(this.standaloneAuto){this.receiveStandaloneAutoTrack(track,epoch);return;}
   if(this.standaloneEffective==='auto-wait')this.standaloneOriginal=track;return;
  }
  if(this.standaloneEffective==='openai'&&this.standaloneDirect?.track!==track){this.dropStandaloneAudio();this.emit('voiceError',{reason:'Cambió la pista original; vuelve a iniciar'});return;}
  this.standaloneOriginal=track;
  if(this.standaloneArmed&&this.standaloneEffective==='pending')this.prepareStandaloneTrack(track,epoch);
 }
 prepareStandaloneTrack(track,epoch){
  if(this.standaloneDirect||this.standaloneEffective!=='pending'||this.ctx?.state!=='running')return;
  try{
   if(track.readyState==='ended')throw Error('Pista finalizada');
   const ctx=this.ctx,source=ctx.createMediaStreamSource(new MediaStream([track])),analyser=ctx.createAnalyser(),delay=ctx.createDelay(4),gate=ctx.createGain();
   analyser.fftSize=512;delay.delayTime.value=this.standaloneDelay;gate.gain.value=0;
   const d=this.standaloneDirect={track,ctx,source,analyser,delay,gate,hits:0,samples:new Float32Array(512)};
   source.connect(analyser);source.connect(delay);delay.connect(gate);gate.connect(ctx.destination);
   const fail=reason=>{if(epoch!==this.voiceEpoch||this.standaloneDirect!==d)return;if(this.standaloneEffective==='pending')this.fallbackStandalone(reason);else if(this.standaloneEffective==='openai'){this.dropStandaloneAudio();this.emit('voiceError',{reason});}};
   d.ended=()=>fail('La pista original terminó');d.contextChanged=()=>{if(ctx.state!=='running')fail('Audio local suspendido');};
   track.addEventListener?.('ended',d.ended,{once:true});ctx.addEventListener?.('statechange',d.contextChanged);
  }catch(e){this.fallbackStandalone('Pista original no disponible en este navegador');}
 }
 standaloneAvatarStarted(){if(!this.standaloneConfigured)return;this.standaloneFloorWaiting=false;this.syncStandaloneAutoGate();if(this.standaloneEffective==='pending')this.fallbackStandalone('Avatar comenzó sin señal original confirmada');}
 standaloneFloorReady(){if(!this.standaloneConfigured||(this.standaloneEffective!=='openai'&&!this.standaloneAuto))return;this.standaloneFloorWaiting=true;this.standaloneFloorAfterTurn=this.standaloneLatestTurn||0;}
 standaloneObserveTurn(m){
  if(!this.standaloneConfigured||!Number.isSafeInteger(m.turn)||m.turn<1)return;
  this.standaloneLatestTurn=Math.max(this.standaloneLatestTurn||0,m.turn);
  // Only a new server-confirmed response after the matching floor ACK can lift the gate before avatar start.
  if(this.standaloneFloorWaiting&&m.turn>this.standaloneFloorAfterTurn&&m.state==='text'){
   this.standaloneFloorWaiting=false;this.emit('standaloneAudioResume',{});
  }
 }
 flushStandaloneDelay(){
  if(this.cutStandaloneAuto())return;
  const d=this.standaloneDirect;if(!this.standaloneConfigured||!d)return;
  try{d.gate.gain.value=0;d.source.disconnect(d.delay);d.delay.disconnect();const n=d.ctx.createDelay(4);n.delayTime.value=this.standaloneDelay;d.source.connect(n);n.connect(d.gate);d.delay=n;d.hits=0;d.gate.gain.value=this.standaloneEffective==='openai'&&!this.standaloneHeld?1:0;}
  catch(e){if(this.standaloneEffective==='pending')this.fallbackStandalone('No se logró vaciar audio local');else{this.dropStandaloneAudio();this.emit('voiceError',{reason:'No se logró vaciar audio local'});}}
 }
 holdStandaloneOutput(held,discardOnResume=false){
  if(!this.standaloneConfigured)return false;
  const previous=!!this.standaloneHeld;if(held&&discardOnResume)this.standaloneDropOnResume=true;
  if(!held&&previous&&(this.standaloneDropOnResume||this.standaloneAuto?.heldRoute)){this.flushStandaloneDelay();this.standaloneDropOnResume=false;}
  this.standaloneHeld=!!held;
  if(held&&!previous)this.flushStandaloneDelay();
  if(this.standaloneSelected==='auto'&&this.standaloneEffective!=='avatar'){if(this.outputVideo)this.outputVideo.muted=true;this.syncStandaloneAutoGate();return true;}
  if(this.outputVideo)this.outputVideo.muted=!!held||this.standaloneEffective==='openai';
  const d=this.standaloneDirect;if(d)d.gate.gain.value=!held&&this.standaloneEffective==='openai'?1:0;
  return true;
 }
 standaloneOutputAudible(){if(this.standaloneSelected==='auto'&&this.standaloneEffective!=='avatar')return !!this.standaloneAuto?.route&&this.standaloneAuto.gate.gain.value===1;return this.standaloneEffective==='openai'?!!this.standaloneDirect&&!this.standaloneHeld:!this.outputVideo?.muted;}
 // GPT-Live needs a running input timeline, even for an opening without a caller.
 makeSilentInput(){
  const dest=this.ctx.createMediaStreamDestination(),source=this.ctx.createConstantSource();
  source.offset.value=0;source.connect(dest);source.start();
  this.silentInput={source,dest};return dest.stream;
 }
 releaseSilentInput(){const s=this.silentInput;this.silentInput=null;if(!s)return;try{s.source.stop();s.source.disconnect();}catch{}for(const t of s.dest.stream.getTracks())t.stop();}
 async localOffer(pc){await pc.setLocalDescription(await pc.createOffer())}
 async waitIce(pc){
  if(pc.iceGatheringState!=='complete')await deadline(new Promise(resolve=>{const f=()=>{if(pc.iceGatheringState==='complete'){pc.removeEventListener('icegatheringstatechange',f);resolve();}};pc.addEventListener('icegatheringstatechange',f);}),10000,'No se completó la conexión de red (ICE)');
 }
 // Preparar SDP e ICE locales en paralelo con LiveKit. Sin POST, captura ni voz remota.
 primeOffer(){
  let pc;
  try{
   if(!this.mic&&!(typeof RTCPeerConnection.prototype.addTransceiver==='function'&&
    typeof RTCRtpSender!=='undefined'&&typeof RTCRtpSender.prototype.replaceTrack==='function'))return;
   pc=new RTCPeerConnection();
   const ch=pc.createDataChannel('oai-events');
   const slot=this.mic?null:pc.addTransceiver('audio',{direction:'sendrecv'}).sender;
   if(this.mic)for(const t of this.mic.getAudioTracks()){t.enabled=false;pc.addTrack(t,this.mic)}
   const draft=this.draft={pc,ch,slot};
   draft.offer=this.localOffer(pc).then(()=>true,()=>{
    if(this.draft===draft){this.draft=null;pc.close()}
    return false;
   });
  }catch{pc?.close()}
 }
 async begin(opening,context,scripted=false,options={}){
  if(this.closed||!this.ready||this.pc)throw Error('Sesión no preparada o ya iniciada');
  const warm=this.mode==='unieco'&&options.preconnect===true;
  if(!warm){
   if(!this.ctx)throw Error('El navegador no admite AudioContext');
   await this.ctx.resume();if(this.ctx.state!=='running')throw Error('Activa el sonido del navegador');
   if(this.mode==='event'){
    if(!this.outputVideo)throw Error('La salida de audio del evento aún no está disponible');
    await this.attach(this.outputVideo); // idempotente, incluso entre locución y diálogo
   }
  }
  if(this.closed)throw Error('Sesión cerrada');
  const epoch=++this.voiceEpoch, token=this.voiceToken=crypto.randomUUID();this.voiceAbort=new AbortController();this.audioRoute='pending';this.speaking=false;this.audioPending=false;this.suppressed=false;this.lastUser=0;
  const valid=()=>!this.closed&&this.voiceEpoch===epoch;
  if(this.mode==='event'&&this.eventAudioSelected==='auto')await this.initEventAuto(epoch);else this.initEventOutput(epoch);
  if(!valid())throw Error('Intervención cancelada');
  const standaloneInit=this.initStandaloneAudio(warm,epoch);if(standaloneInit){await standaloneInit;if(!valid())throw Error('Intervención cancelada');}
  let draft=this.draft;this.draft=null;
  if(draft&&(!!draft.slot!==warm||draft.pc.connectionState==='failed')){draft.pc.close();draft=null}
  const pc=this.pc=draft?.pc||new RTCPeerConnection();const ch=this.ch=draft?.ch||pc.createDataChannel('oai-events');let started=false;
  ch.onmessage=ev=>{if(!valid())return;try{const m=JSON.parse(ev.data);if(m.type==='session.started'){started=true;this.emit('voiceReady',{});}else if(m.type==='session.input_transcript.delta'){
   const first=performance.now()-this.lastUser>900;this.lastUser=performance.now();
   // GPT-Live owns turn-taking. A transcript fragment alone is not proof of interruption.
   this.emit('transcript',{role:'user',delta:m.delta,start:m.start_ms,end:m.end_ms});
  }else if(m.type==='session.output_transcript.delta'){this.suppressed=false;this.emit('transcript',{role:'assistant',delta:m.delta,start:m.start_ms,end:m.end_ms});}
  else if(m.type==='session.closed')this.emit('voiceError',{reason:'OpenAI cerró la intervención'});
  else if(this.mode==='unieco'&&m.type==='error'&&m.error?.code==='responses_validation_failed')this.emit('referenceUnavailable',{});
  else if(m.type==='error')this.emit('voiceError',{reason:m.error?.message||'Error GPT-Live'});else if(m.type==='session.usage.updated')this.emit('usage',m);
  }catch(e){if(valid())this.emit('voiceError',{reason:e.message});}};
  ch.onclose=()=>{if(valid())this.emit('voiceError',{reason:'Canal GPT-Live cerrado'});};
  pc.onconnectionstatechange=()=>{if(valid()&&['failed','closed'].includes(pc.connectionState))this.emit('voiceError',{reason:'WebRTC GPT-Live desconectado'});};
  pc.ontrack=e=>{if(!valid()||e.track.kind!=='audio')return;
   this.eventOriginalTrack(e.track,epoch); // listen locally only; never duplicate the avatar transport
   this.receiveEventAutoTrack(e.track,epoch);
   this.receiveStandaloneTrack(e.track,epoch);
   if(this.audioRoute==='browser'){if(warm&&!this.mic)this.pendingOutput=e.track;else this.capture(e.track);}
  };
  // Play confirma la conexión antes de habilitar la captura; beginOpening habilita después.
  if(draft)this.inputSlot=draft.slot;
  else if(warm){
   // Negotiate audio without obtaining a device or sending a placeholder track.
   this.inputSlot=pc.addTransceiver('audio',{direction:'sendrecv'}).sender;
  }else if(scripted){const stream=this.makeSilentInput();for(const t of stream.getAudioTracks()){t.enabled=true;pc.addTrack(t,stream);}}else{for(const t of this.mic.getAudioTracks()){t.enabled=false;pc.addTrack(t,this.mic);}}
  const start=performance.now();
  if(draft){if(!await draft.offer)throw Error('No se pudo preparar la conexión local')}
  else await this.localOffer(pc);
  if(!valid())throw Error('Intervención cancelada');
  await this.waitIce(pc);
  if(!valid())throw Error('Intervención cancelada');
  const d=await post(this.base,'/api/live/start',{handle:this.handle,voiceToken:token,sdp:pc.localDescription.sdp,instructions:context||this.context,opening,scripted,...(this.mode==='unieco'&&!this.briefReady?{eventText:options.eventText,knowledgeText:options.knowledgeText}:this.mode==='santa'?{demoData:options.demoData}:{} )},this.voiceAbort.signal);
  if(!valid())throw Error('Intervención cancelada');
  this.audioRoute=d.audioRoute||'browser';if(!warm&&this.audioRoute==='browser')await this.ctx.audioWorklet.addModule(new URL('avatar-pcm-worklet.js?v=0.2.4',document.baseURI));
  await pc.setRemoteDescription({type:'answer',sdp:d.sdp});
  await deadline((async()=>{while(valid()&&!started)await sleep(50);if(!valid())throw Error('Intervención cancelada');})(),18000,'GPT-Live no confirmó el inicio');
  if(this.mode==='event'&&this.eventAudioEffective==='pending')this.eventAudioWait=setTimeout(()=>{if(valid()&&this.eventAudioEffective==='pending')this.useEventAvatar('No se recibió voz original comprobada al iniciar');},12000);
  this.emit('connected',{ms:performance.now()-start,negotiationMs:d.negotiationMs,audioRoute:this.audioRoute,...(this.mode==='event'?{outputProfile:this.outputProfile}:{}),expiresAt:d.expiresAt,remainingMs:d.remainingMs});
 }
 async attachInput(stream,ctx){
  const pc=this.pc,slot=this.inputSlot;
  if(!pc||!slot||this.closed||slot.track)throw Error('Canal no disponible');
  this.ctx=ctx;
  if(this.audioRoute==='browser')await ctx.audioWorklet.addModule(new URL('avatar-pcm-worklet.js?v=0.2.4',document.baseURI));
  if(this.closed||this.pc!==pc)throw Error('Cancelado');
  this.mic=stream;
  if(this.standaloneConfigured&&this.standaloneSelected==='auto'&&!this.standaloneAuto&&this.standaloneEffective==='auto-wait'){
   if(ctx.state!=='running')await deadline(ctx.resume(),5000,'Audio bloqueado');
   if(this.closed||this.pc!==pc)throw Error('Cancelado');
   await this.initStandaloneAuto(this.voiceEpoch);
   if(this.closed||this.pc!==pc)throw Error('Cancelado');
  }
  if(this.pendingOutput){this.capture(this.pendingOutput);this.pendingOutput=null}
  await slot.replaceTrack(stream.getAudioTracks()[0]);
  this.armStandaloneAudio();
 }
 capture(track){
  const source=this.source=this.ctx.createMediaStreamSource(new MediaStream([track]));
  const node=this.pcm=new AudioWorkletNode(this.ctx,'eco-pcm',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
  const zero=this.zero=this.ctx.createGain();zero.gain.value=0;source.connect(node);node.connect(zero);zero.connect(this.ctx.destination);
  let lastAudio=0,inUtterance=false;const epoch=this.voiceEpoch;
  node.port.onmessage=e=>{if(this.closed||this.voiceEpoch!==epoch||!this.voiceToken)return;const m=e.data;const n=performance.now();
   if(this.floorPending||this.suppressed){inUtterance=false;return;}
   if(m.level>.002){if(!inUtterance){inUtterance=true;this.audioPending=true;this.emit('firstPCM',{});}lastAudio=n;}
   if(inUtterance&&n-lastAudio<3000){if(!this.send('pcm',{audio:encode(new Uint8Array(m.pcm))}))this.fail(Error('Conexión de audio saturada'));}
   else if(inUtterance){inUtterance=false;this.send('end');}
  };
 }
 mute(muted){for(const t of this.mic?.getAudioTracks()||[])t.enabled=!muted;this.send('listening',{on:!muted});}
 takeFloor(){
  if(this.mode!=='unieco'||this.floorPending||!this.voiceToken||this.ch?.readyState!=='open')return false;
  this.floorPending=true;
  if(this.standaloneConfigured)this.holdStandaloneOutput(true);
  this.floorTimer=setTimeout(()=>{if(this.floorPending&&!this.closed)this.emit('voiceError',{reason:'Sin confirmación de salida'})},5000);
  return this.send('floor');
 }
 requestSantaFarewell(){if(this.mode!=='santa'||this.ch?.readyState!=='open')return false;try{this.ch.send(JSON.stringify({type:'session.instructions.append',event_id:crypto.randomUUID(),delegation_id:null,content:'La llamada está por terminar. Despídete ahora brevemente usando el nombre ficticio y agradeciendo a Embotelladora de Colima. Desea feliz Navidad, sin preguntas nuevas.'}));return true;}catch{return false;}}
 silenceOutput(){if(this.outputVideo)this.outputVideo.muted=true;this.clearEventOutput();this.clearStandaloneAudio();}
 async stopVoice({localOnly=false}={}){
  clearTimeout(this.floorTimer);this.floorPending=false;this.silenceOutput();const token=this.voiceToken;this.voiceEpoch++;this.voiceAbort?.abort();this.mute(true);this.voiceToken=null;
  const ch=this.ch,pc=this.pc;this.ch=null;this.pc=null;this.releaseSilentInput();
  try{if(ch?.readyState==='open')ch.send(JSON.stringify({type:'session.close'}));}catch{}
  try{pc?.close();}catch{}
  if(this.pcm)this.pcm.port.onmessage=null;
  for(const n of [this.source,this.pcm,this.zero])try{n?.disconnect();}catch{}
  this.source=this.pcm=this.zero=null;this.audioRoute='pending';this.speaking=false;this.playingId=null;this.audioPending=false;this.suppressed=false;
  if(!localOnly&&this.handle&&token)await post(this.base,'/api/live/voice-stop',{handle:this.handle,voiceToken:token},AbortSignal.timeout(14000));
 }
 async stopEventConfirmed(){
  if(this.mode!=='event')throw Error('Confirmación reservada al evento');
  if(this.eventStopConfirmed)return true;
  if(this.eventStopTask)return this.eventStopTask;
  this.closed=true;this.abort.abort();this.eventPrepareReject?.(Error('Preparación cancelada'));this.silenceOutput();
  this.eventStopTask=(async()=>{
   try{
    await this.stopVoice({localOnly:true});
    if(!this.handle){if(this.ws)throw Error('No se confirmó el handle remoto');this.eventStopConfirmed=true;return true;}
    const r=await post(this.base,'/api/live/stop',{handle:this.handle,confirmEventClose:true},AbortSignal.timeout(40000));
    if(r?.closed!==true||r?.confirmedEventClose!==true)throw Error('Cierre LiveAvatar no confirmado');
    this.eventStopConfirmed=true;return true;
   }finally{
    for(const n of this.gainNodes||[])try{n?.disconnect();}catch{}
    for(const t of this.gainStream?.getTracks()||[])t.stop();
    try{this.ws?.close();}catch{}try{await this.room?.disconnect();}catch{}
    this.eventStopTask=null;
   }
  })();return this.eventStopTask;
 }
 async stop(){
  if(this.mode==='event'&&this.requireEventClose)return this.stopEventConfirmed();
  if(this.mode==='unieco'){
   if(this.uniStopTask)return this.uniStopTask;
   this.closed=true;this.abort.abort();this.silenceOutput();
   this.draft?.pc.close();this.draft=null;
   this.uniStopTask=(async()=>{
    try{
     const local=this.stopVoice({localOnly:true});
     if(!this.handle){
      if(this.uniRequested)throw Error('Preparación pendiente');
      return;
     }
     // Mantener el canal de control hasta que el servidor procese el cierre.
     const [result]=await Promise.all([post(this.base,'/api/live/stop',{handle:this.handle},AbortSignal.timeout(18000),true),local]);
     if(result?.closed!==true)throw Error('Cierre remoto no confirmado');
    }finally{
     for(const n of this.gainNodes||[])try{n?.disconnect();}catch{}
     for(const t of this.gainStream?.getTracks()||[])t.stop();
     try{this.ws?.close();}catch{}
     try{Promise.resolve(this.room?.disconnect()).catch(()=>{});}catch{}
    }
   })();
   return this.uniStopTask;
  }
  if(this.mode==='santa'){
   if(this.santaStopTask)return this.santaStopTask;this.closed=true;this.abort.abort();this.silenceOutput();
   this.santaStopTask=(async()=>{try{await this.stopVoice({localOnly:true});if(this.handle)await post(this.base,'/api/live/stop',{handle:this.handle},AbortSignal.timeout(35000));}finally{for(const n of this.gainNodes||[])try{n?.disconnect();}catch{}for(const t of this.gainStream?.getTracks()||[])t.stop();try{this.ws?.close();}catch{}try{await this.room?.disconnect();}catch{}}})();return this.santaStopTask;
  }
  if(this.closed)return;this.closed=true;this.abort.abort();try{await this.stopVoice();}catch{}
  for(const n of this.gainNodes||[])try{n?.disconnect();}catch{}
  for(const t of this.gainStream?.getTracks()||[])t.stop();
  try{this.ws?.close();}catch{}
  try{await this.room?.disconnect();}catch{}
  if(this.handle)await post(this.base,'/api/live/stop',{handle:this.handle}).catch(()=>{});
 }
}
window.EcoLiveBridge=EcoLiveBridge;window.ecoLiveBase=baseUrl;
})();
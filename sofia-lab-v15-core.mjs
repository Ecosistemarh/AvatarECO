export function rms(samples){let sq=0;for(let i=0;i<samples.length;i++)sq+=samples[i]*samples[i];return Math.sqrt(sq/(samples.length||1))}
export function alignmentAt(track,time){const pos=(Math.max(0,time)*track.fps)%track.offset.length;const i=Math.floor(pos),a=track.offset[i],b=track.offset[(i+1)%track.offset.length],f=pos-i;return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]}
export function newMouthState(){return{speaking:false,voiceMs:0,quietMs:0,phase:0,closing:false}}
// Input loudness is a Boolean gate only. The same speaking pattern produces the same pose sequence at any detected volume.
export function advanceMouth(value,state,dt,interval=20800,threshold=.04){dt=Math.min(80,Math.max(0,dt));const gate=Math.max(.015,Math.min(.12,threshold));const voice=value>(state.speaking?gate*.67:gate);if(voice){state.voiceMs=Math.min(320,state.voiceMs+dt);state.quietMs=0;}else{state.voiceMs=Math.max(0,state.voiceMs-dt*.5);state.quietMs+=dt;}if(!state.speaking&&state.voiceMs>=320){state.speaking=true;state.closing=false;}if(state.speaking&&state.quietMs>=720){state.speaking=false;state.voiceMs=0;state.closing=state.phase>0;if(state.phase<.5)state.phase=1-state.phase;}
const period=Math.max(500,Math.min(40000,Number(interval)||20800))*2;
if(state.speaking){state.phase=(state.phase+dt/period)%1;}else if(state.closing){state.phase+=dt/period;if(state.phase>=1){state.phase=0;state.closing=false;}}else state.phase=0;
return .5-.5*Math.cos(state.phase*2*Math.PI);}
export function frameIndex(p){return Math.max(0,Math.min(32,Math.round(p*32)))}

export function frameBlend(p){const q=Math.max(0,Math.min(32,p*32));const low=Math.floor(q),high=Math.min(32,low+1);return{low,high,mix:q-low};}

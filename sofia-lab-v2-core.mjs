export function rms(samples){let sq=0;for(let i=0;i<samples.length;i++)sq+=samples[i]*samples[i];return Math.sqrt(sq/(samples.length||1))}
export function poseFromRms(value,previous){const target=Math.min(1,Math.max(0,(value-.010)/.09));if(target===0&&previous<.055)return 0;return previous+(target-previous)*(target>previous?.65:.50)}
export function alignmentAt(track,time){const pos=(Math.max(0,time)*track.fps)%track.offset.length;const i=Math.floor(pos),a=track.offset[i],b=track.offset[(i+1)%track.offset.length],f=pos-i;return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]}
export function articulation(samples,sampleRate,prior){let lo=0,mid=0,hi=0; // rough speech-band energy, not word or phoneme recognition
let total=0;for(let i=0;i<samples.length;i++){const v=samples[i];const hz=i*sampleRate/(samples.length*2);if(hz<180||hz>4200)continue;const p=10**(Math.max(-100,v)/10);total+=p;if(hz<750)lo+=p;else if(hz<2200)mid+=p;else hi+=p;}
if(total<1e-9)return prior;const target=lo/total>.60?1:((mid+hi)/total>.60?2:0);return prior*.73+target*.27;}
export function spriteIndex(pose,shape){const lev=Math.max(0,Math.min(7,Math.round(pose*7)));return lev?Math.max(0,Math.min(2,Math.round(shape)))*7+lev:0;}

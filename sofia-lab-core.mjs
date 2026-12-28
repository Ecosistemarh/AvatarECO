export function rms(samples){let sq=0;for(let i=0;i<samples.length;i++)sq+=samples[i]*samples[i];return Math.sqrt(sq/(samples.length||1))}
export function poseFromRms(value,previous){const target=Math.min(1, Math.max(0,(value-.012)/.085));if(target===0 && previous<.06)return 0;return previous+(target-previous)*(target>previous?.72:.48)}
export function alignmentAt(track,time){const pos=(Math.max(0,time)*track.fps)%track.offset.length;const i=Math.floor(pos),a=track.offset[i],b=track.offset[(i+1)%track.offset.length],f=pos-i;return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]}

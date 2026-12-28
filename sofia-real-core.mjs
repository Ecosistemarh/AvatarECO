export const POSES=9, WIDTH=228, HEIGHT=126, COLS=5;
export function rms(samples){let sum=0;for(const sample of samples)sum+=sample*sample;return Math.sqrt(sum/Math.max(samples.length,1));}
export function trackerAt(data,time){const f=(Math.max(0,time)*data.fps)%data.offset.length,i=Math.floor(f),u=f-i,a=data.offset[i],b=data.offset[(i+1)%data.offset.length];return[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];}
export function newMotion(){return{speaking:false,onMs:0,offMs:0,phase:0,returning:false};}
// A binary gate: noise level cannot resize the mouth or change the tempo of the original photographic sequence.
export function sampleMotion(rmsValue,s,dtMs,openingSeconds,threshold=.04){const dt=Math.min(80,Math.max(0,dtMs));const t=Math.max(.015,Math.min(.12,threshold));const voiced=rmsValue>(s.speaking?t*.67:t);const previously=s.speaking;if(voiced){s.onMs=Math.min(320,s.onMs+dt);s.offMs=0;}else{s.onMs=0;s.offMs+=dt;}
 if(!s.speaking&&s.onMs>=320){s.speaking=true;s.returning=false;}
 if(s.speaking&&s.offMs>=720){s.speaking=false;s.returning=s.phase!==0;if(s.phase<.5)s.phase=1-s.phase;}
 const half=Math.max(.5,Math.min(40,Number(openingSeconds)||20.8))*1000;
 if(s.speaking){s.phase=(s.phase+dt/(2*half))%1;}else if(s.returning){s.phase+=dt/(2*half);if(s.phase>=1){s.phase=0;s.returning=false;}}else{s.phase=0;}
 return .5-.5*Math.cos(Math.PI*2*s.phase);
}
export function blendPose(value){const pos=Math.max(0,Math.min(POSES-1,value*(POSES-1))),first=Math.floor(pos),second=Math.min(POSES-1,first+1);return {first,second,weight:pos-first};}
export function poseRect(index){return {x:(index%COLS)*WIDTH,y:Math.floor(index/COLS)*HEIGHT,w:WIDTH,h:HEIGHT};}

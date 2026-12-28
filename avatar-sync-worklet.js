/* Event-only audio synchronization: two bounded rings; no image processing, stretching or upload. */
class EcoEventSync extends AudioWorkletProcessor {
 constructor(){
  super();this.rate=sampleRate;this.win=Math.round(sampleRate/100);this.cap=Math.ceil(sampleRate*4.2);this.envCap=430;
  this.o=new Float32Array(this.cap);this.r=new Float32Array(this.cap);
  this.oe=new Float32Array(this.envCap);this.re=new Float32Array(this.envCap);
  this.pre=Math.round(sampleRate*.025);this.maxLag=Math.round(sampleRate*3.5);
  this.generation=0;this.port.onmessage=e=>{if(e.data?.type==='cut'){this.generation=Number(e.data.generation)||0;this.reset(true);}else if(e.data?.type==='stop'){this.reset(true);this.stopped=true;}};
  this.reset(false);
 }
 reset(cut){
  this.o.fill(0);this.r.fill(0);this.oe.fill(0);this.re.fill(0);
  this.n=0;this.block=0;this.inWin=0;this.osq=this.rsq=this.ysq=0;
  this.oh=0;this.rh=0;this.oq=0;this.rq=0;this.yq=0;
  this.on=this.rn=null;this.oCount=0;this.oPeak=0;this.lock=null;this.read=0;this.forceAvatar=false;
  this.no=.0005;this.nr=.0005;this.state=cut?'cut':'idle';
  this.port.postMessage({generation:this.generation,type:cut?'cut':'ready'});
 }
 envelope(buf,k){return k<0||k<=this.block-this.envCap||k>this.block?0:buf[k%this.envCap];}
 choose(src,start,reason,lagMs=null,confidence=null){
  if(this.state!=='idle')return;
  const read=Math.max(0,start-this.pre);
  if(this.n-read>=this.cap||read>this.n){this.forceAvatar=true;return;}
  this.state='playing';this.lock=src;this.read=read;this.yq=0;
  this.port.postMessage({generation:this.generation,type:'route',route:src,reason,lagMs,confidence});
 }
 compare(){
  // The reference has to start within 3.5 s of original; compare 6 local 10 ms windows.
  const count=6;let best=null;
  for(let shift=-2;shift<=2;shift++){
   const o0=this.on+shift,r0=this.rn;if(o0<0||this.block<o0+count-1)continue;
   const delay=(r0-o0)*this.win;if(delay<0||delay>this.maxLag)continue;
   let op=0,rp=0,os=0,rs=0;const ov=[],rv=[];
   for(let j=0;j<count;j++){const x=this.envelope(this.oe,o0+j),y=this.envelope(this.re,r0+j);ov.push(x);rv.push(y);op=Math.max(op,x);rp=Math.max(rp,y);if(x>Math.max(.003,this.no*3))os++;if(y>Math.max(.003,this.nr*3))rs++;}
   if(os<3||rs<3||op<.004||rp<.004)continue;
   let xy=0,xx=0,yy=0,error=0,sx=0,sy=0;
   for(let j=0;j<count;j++){const x=ov[j]/op,y=rv[j]/rp;xy+=x*y;xx+=x*x;yy+=y*y;sx+=x;sy+=y;error+=(x-y)*(x-y);}
   const cosine=xy/Math.sqrt(xx*yy||1),rmse=Math.sqrt(error/count),vx=Math.max(0,xx-sx*sx/count),vy=Math.max(0,yy-sy*sy/count);
   const correlation=vx>=.025&&vy>=.025?(xy-sx*sy/count)/Math.sqrt(vx*vy):0;
   const score=cosine-.22*rmse+.15*correlation;
   if(!best||score>best.score)best={o0,delay,score,cosine,rmse,correlation};
  }
  if(best&&best.cosine>=.88&&best.rmse<=.36&&best.correlation>=.68)return best;
  return null;
 }
 finishWindow(){
  const k=this.block,oe=Math.sqrt(this.osq/this.win),re=Math.sqrt(this.rsq/this.win),ye=Math.sqrt(this.ysq/this.win);
  this.oe[k%this.envCap]=oe;this.re[k%this.envCap]=re;this.osq=this.rsq=this.ysq=0;this.inWin=0;
  const oSpeech=oe>Math.max(.003,this.no*3.4),rSpeech=re>Math.max(.003,this.nr*3.4);
  if(!oSpeech)this.no=.98*this.no+.02*Math.min(oe,.006);
  if(!rSpeech)this.nr=.98*this.nr+.02*Math.min(re,.006);
  this.oh=oSpeech?this.oh+1:0;this.rh=rSpeech?this.rh+1:0;
  this.oq=oSpeech?0:this.oq+1;this.rq=rSpeech?0:this.rq+1;this.yq=ye>.003?0:this.yq+1;
  if(this.state==='cut'){
   // Do not release a tail cancelled by the existing server/voice controller.
   if(this.oq>=15&&this.rq>=15){this.state='idle';this.on=this.rn=null;this.forceAvatar=false;}
  }else if(this.state==='idle'){
   if(this.on===null&&this.oh>=2){this.on=k-1;this.oCount=2;this.oPeak=oe;}else if(this.on!==null&&oSpeech){this.oCount++;this.oPeak=Math.max(this.oPeak,oe);}
   if(this.rn===null&&this.rh>=2)this.rn=k-1;
   if(this.on!==null&&this.rn===null&&!this.forceAvatar&&(k-this.on)*this.win>this.maxLag){
    if(this.oCount>=6&&this.oPeak>.01)this.choose('openai',this.on*this.win,'Sin referencia a tiempo; voz original de respaldo, sin sincronía comprobada');
    else{this.forceAvatar=true;this.port.postMessage({generation:this.generation,type:'waiting',reason:'Referencia no confirmada dentro del margen de 3.5 s; esperando LiveAvatar'});}
   }
   if(this.rn!==null&&k>=this.rn+5){
    const match=!this.forceAvatar&&this.on!==null&&this.on<=this.rn+2?this.compare():null;
    if(match)this.choose('openai',match.o0*this.win,'Envolventes coincidentes',Math.round(match.delay*1000/this.rate),Math.round(Math.min(1,match.correlation)*100)/100);
    else this.choose('avatar',this.rn*this.win,this.forceAvatar?'Referencia tardía':this.on===null?'Sin señal original confirmada':'Coincidencia insuficiente; respaldo LiveAvatar');
   }
   // A short noise burst alone must not poison a later real start.
   if(this.rn===null&&this.on!==null&&!this.forceAvatar&&this.oCount<3&&this.oq>=45){this.on=null;this.oCount=0;this.oPeak=0;}
   if(this.on===null&&this.rn===null&&this.oq>=80&&this.rq>=80)this.forceAvatar=false;
  }else if(this.state==='playing'&&this.oq>=55&&this.rq>=55&&this.yq>=55){
   // Only a real quiet gap in BOTH inputs and the audible output permits a new measurement.
   this.state='idle';this.on=this.rn=null;this.oCount=0;this.oPeak=0;this.forceAvatar=false;this.lock=null;this.oh=this.rh=0;
   this.port.postMessage({generation:this.generation,type:'waiting',reason:'Silencio confirmado; se medirá el siguiente fragmento'});
  }
  this.block++;
 }
 process(inputs,outputs){
  const out=outputs[0]?.[0];if(!out)return !this.stopped;
  if(this.stopped){out.fill(0);return false;}
  const orig=inputs[0]?.[0],ref=inputs[1]?.[0];
  for(let i=0;i<out.length;i++){
   const o=orig?.[i]||0,r=ref?.[i]||0;
   this.o[this.n%this.cap]=o;this.r[this.n%this.cap]=r;
   let y=0;
   if(this.state==='playing'&&this.read<=this.n&&this.n-this.read<this.cap){y=(this.lock==='openai'?this.o:this.r)[this.read%this.cap];this.read++;}
   out[i]=y;this.n++;this.osq+=o*o;this.rsq+=r*r;this.ysq+=y*y;
   if(++this.inWin>=this.win)this.finishWindow();
  }
  return true;
 }
}
registerProcessor('eco-event-sync',EcoEventSync);

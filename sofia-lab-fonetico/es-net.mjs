export async function loadNet(name='es-net-mix.bin'){
 const a=new Float32Array(await fetch(name+'?v=5').then(r=>r.arrayBuffer()));let offset=0;const take=n=>{const x=a.subarray(offset,offset+n);offset+=n;return x};const mean=take(108),std=take(108),W1=take(128*108),b1=take(128),W2=take(64*128),b2=take(64),W3=take(12*64),b3=take(12);if(offset!==a.length)throw Error('Modelo inválido');
 const x=new Float32Array(108),h1=new Float32Array(128),h2=new Float32Array(64),y=new Float32Array(12),buf=[];const idx=[0,2,4,6,8,9,10,11,12];let count=0;
 function dense(input,out,w,b,relu){for(let j=0;j<out.length;j++){let v=b[j],k=j*input.length;for(let i=0;i<input.length;i++)v+=w[k+i]*input[i];out[j]=relu?Math.max(0,v):v}}
 return {reset(){buf.length=0;count=0},push(f){buf.push(Float32Array.from(f));if(buf.length<13)return null;if(buf.length>13)buf.shift();if(count++%2)return null;let n=0;for(const j of idx){for(const v of buf[j]){x[n]=(v-mean[n])/std[n];n++}}dense(x,h1,W1,b1,true);dense(h1,h2,W2,b2,true);dense(h2,y,W3,b3,false);let k=0;for(let i=1;i<12;i++)if(y[i]>y[k])k=i;return k}};
}

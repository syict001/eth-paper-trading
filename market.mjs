export function indicators(rows) {
  if(rows.length<61) throw Error('历史行情不足');
  const c=rows.map(r=>Number(r[4])), v=rows.map(r=>Number(r[5]));
  if(c.some(x=>!Number.isFinite(x)||x<=0)||v.some(x=>!Number.isFinite(x)||x<0)) throw Error('无效行情');
  const last=c.at(-1), ret=n=>last/c.at(-1-n)-1;
  const avg=v.slice(-21,-1).reduce((a,b)=>a+b,0)/20;
  return {r5:ret(5),r15:ret(15),r60:ret(60),volumeRatio:avg?v.at(-1)/avg:0,breakUp:last>Math.max(...c.slice(-21,-1)),breakDown:last<Math.min(...c.slice(-21,-1))};
}
export class Market {
  constructor({interval=10000,onData=()=>{},onError=()=>{}}={}) {this.interval=Math.max(5000,interval);this.onData=onData;this.onError=onError;this.active=false;}
  async get(path){const r=await fetch('https://data-api.binance.vision'+path,{signal:AbortSignal.timeout(8000),cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);return r.json();}
  async snapshot(){const start=Date.now();const [clock,raw,book]=await Promise.all([this.get('/api/v3/time'),this.get('/api/v3/klines?symbol=ETHUSDT&interval=1m&limit=180'),this.get('/api/v3/ticker/bookTicker?symbol=ETHUSDT')]);const rows=raw.filter(r=>Number(r[6])<clock.serverTime);if(rows.length<120||rows.some((r,i)=>i&&Number(r[0])-Number(rows[i-1][0])!==60000))throw Error('K线缺失');const age=clock.serverTime-Number(rows.at(-1)[6])-1;if(age<0||age>=90000||Date.now()-start>10000||Math.abs(Date.now()-clock.serverTime)>15000)throw Error('行情过期');const bid=Number(book.bidPrice),ask=Number(book.askPrice),bidQty=Number(book.bidQty),askQty=Number(book.askQty);if(![bid,ask,bidQty,askQty].every(x=>Number.isFinite(x)&&x>0)||bid>ask)throw Error('报价异常');return {symbol:'ETHUSDT',bid,ask,bidQty,askQty,price:(bid+ask)/2,received:Date.now(),minute:Number(rows.at(-1)[0]),rows,features:{...indicators(rows),spread:(ask-bid)/((ask+bid)/2)}};}
  start(){if(this.active)return;this.active=true;const generation=this.generation=(this.generation||0)+1;let delay=this.interval;const tick=async()=>{const start=Date.now();try{const s=await this.snapshot();if(this.active&&this.generation===generation)this.onData(s);delay=this.interval;}catch(e){if(this.active&&this.generation===generation)this.onError(e);delay=Math.min(60000,delay*2);}if(this.active&&this.generation===generation)this.timer=setTimeout(tick,Math.max(0,delay-(Date.now()-start)));};tick();}
  stop(){this.active=false;clearTimeout(this.timer);}
}
// Independent spot-only simulation; no exchange order calls.
export class PaperEngine {
 constructor({initialETH=50,fee=.0005,slippage=.0003,slice=.05,state=null}={}){
  if(![initialETH,fee,slippage,slice].every(Number.isFinite)||initialETH<=0||fee<0||fee>=1||slippage<0||slippage>=1||slice<=0||slice>1)throw Error('Invalid settings');
  this.config={initialETH,fee,slippage,slice};this.state=state?structuredClone(state):{eth:initialETH,cash:0,lastMinute:-1,lastReceived:0,trades:[],fees:0};
  if(![this.state.eth,this.state.cash,this.state.lastMinute,this.state.lastReceived,this.state.fees].every(Number.isFinite)||this.state.eth<0||this.state.cash<0||!Array.isArray(this.state.trades))throw Error('Invalid state');
 }
 snapshot(){return structuredClone(this.state);}
 report(bid){const a=this.state,equity=a.eth*bid+a.cash,hold=this.config.initialETH*bid;return {eth:a.eth,cash:a.cash,equity,hold,ethEquivalent:equity/bid,relativeHoldPct:100*(equity/hold-1),fees:a.fees,tradeCount:a.trades.length};}
 step(q,signal=0,{riskOff=false}={}){
  const {bid,ask,bidQty,askQty,minute,received}=q;
  if(![bid,ask,bidQty,askQty,minute,received].every(Number.isFinite)||Math.min(bid,ask,bidQty,askQty)<=0||bid>ask||Math.abs(Date.now()-received)>15000)throw Error('Invalid or stale quote');
  if(![-1,0,1].includes(signal))throw Error('Invalid signal');
  const a=this.state,c=this.config;
  if(received<=a.lastReceived||minute<a.lastMinute)return {...this.report(bid),reason:'duplicate',trade:null};
  let trade=null,reason='wait';const fresh=minute>a.lastMinute;
  if(riskOff)signal=-1;
  if(signal&&(fresh||riskOff)){
   const price=signal>0?ask*(1+c.slippage):bid*(1-c.slippage),eq=a.eth*bid+a.cash;
   const limit=riskOff?Infinity:eq*c.slice/price;
   const qty=signal>0?Math.min(askQty,limit,a.cash/(price*(1+c.fee))):Math.min(bidQty,limit,a.eth);
   if(qty>1e-8&&(riskOff||qty*price>=10)){
    const fee=qty*price*c.fee;const cash=a.cash-signal*qty*price-fee,eth=a.eth+signal*qty;
    if(cash< -1e-7||eth< -1e-9)throw Error('Negative balance');
    a.cash=Math.max(0,cash);a.eth=Math.max(0,eth);a.fees+=fee;
    trade={side:signal>0?'BUY':'SELL',qty,price,fee,received,minute};a.trades.push(trade);reason=riskOff?'risk_off':'filled';
   }else reason='insufficient_balance_or_depth';
  }else if(signal)reason='already_evaluated';
  a.lastMinute=minute;a.lastReceived=received;return {...this.report(bid),reason,trade};
 }
}
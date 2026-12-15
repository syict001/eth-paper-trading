import {RiskControl} from './risk.mjs';
import {PaperEngine} from './paper_engine.mjs';
export const names={trend:'趋势突破',pullback:'趋势回调',momentum:'短线动量',hold:'持币基准'};
export function decide(name,f,{fee=.0005,slippage=.0003}={}){
 if(!(name in names))throw Error('Unknown strategy');
 if(name==='hold')return {signal:0,reason:'hold_baseline'};
 if(!['r5','r15','r60','volumeRatio','spread'].every(k=>Number.isFinite(f[k]))||f.spread<0||f.volumeRatio<0)throw Error('Invalid features');
 if(f.spread>.001)return {signal:0,reason:'spread_gate'};
 const threshold=Math.max(.003,2*(2*(fee+slippage)+f.spread));
 let signal=0;
 if(name==='trend'&&f.volumeRatio>=1.2){if(f.r60>0&&f.r15>0&&f.r5>=threshold&&f.breakUp)signal=1;else if(f.r60<0&&f.r15<0&&f.r5<=-threshold&&f.breakDown)signal=-1;}
 if(name==='pullback'){if(f.r60>0&&f.r5<=-Math.max(.004,threshold))signal=1;else if(f.r60<0&&f.r5>=Math.max(.004,threshold))signal=-1;}
 if(name==='momentum'&&f.volumeRatio>=1){if(f.r5>=threshold&&f.r15>0)signal=1;else if(f.r5<=-threshold&&f.r15<0)signal=-1;}
 return {signal,reason:signal?'signal':'no_signal'};
}
export class StrategyLab{
 constructor({config={},state=null,riskConfig={},riskState=null}={}){this.riskConfig=riskConfig;this.risks=Object.fromEntries(Object.keys(names).map(k=>[k,new RiskControl(riskConfig,riskState?.[k])]));this.config={...config};delete this.config.state;this.engines=Object.fromEntries(Object.keys(names).map(k=>[k,new PaperEngine({...this.config,state:state?.[k]??null})]));if(state&&Object.keys(names).some(k=>!state[k]))throw Error('Incomplete lab state');}
 snapshot(){return Object.fromEntries(Object.entries(this.engines).map(([k,e])=>[k,e.snapshot()]));}
 riskSnapshot(){return Object.fromEntries(Object.entries(this.risks).map(([k,r])=>[k,r.snapshot()]));}
 step(q){const next={},nextRisk={},results=[];for(const k of Object.keys(names)){const e=new PaperEngine({...this.config,state:this.engines[k].snapshot()});const d=decide(k,q.features,e.config);const rc=new RiskControl(this.riskConfig,this.risks[k].snapshot());const duplicate=q.received<=e.state.lastReceived||q.minute<e.state.lastMinute;const risk=duplicate||k==='hold'?null:rc.evaluate(e.report(q.bid).equity,q.received,q.features.volatility??0);const r=e.step(q,risk?.dayLocked?Math.min(0,d.signal):d.signal,{riskOff:!!risk?.riskOff});nextRisk[k]=rc;next[k]=e;results.push({id:k,name:names[k],signal:d.signal,signalReason:d.reason,risk,...r});}this.engines=next;this.risks=nextRisk;return results.sort((a,b)=>b.relativeHoldPct-a.relativeHoldPct);}
}
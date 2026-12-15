import {StrategyLab,names} from './strategy_lab.mjs';
const keys=Object.keys(names), finite=Number.isFinite;
export class AccountStore {
 constructor(storage=globalThis.localStorage,key='eth-paper-v1'){this.storage=storage;this.key=key;}
 validate(raw){const d=structuredClone(raw);if(d.version!==1||!Number.isInteger(d.revision)||d.revision<1||!Array.isArray(d.history)||!d.state||!d.riskState)throw Error('Invalid account format');
 for(const k of keys){const a=d.state[k],r=d.riskState[k];if(!a||!r||!Array.isArray(a.trades)||!finite(a.fees)||a.fees<0||!Number.isSafeInteger(a.lastReceived)||!Number.isSafeInteger(a.lastMinute))throw Error('Invalid ledger');for(const t of a.trades){if(!['BUY','SELL'].includes(t.side)||![t.qty,t.price,t.fee,t.received,t.minute].every(finite)||t.qty<=0||t.price<=0||t.fee<0)throw Error('Invalid trade');}if(typeof r.locked!=='boolean'||typeof r.dayLocked!=='boolean'||(r.peak!==null&&(!finite(r.peak)||r.peak<=0))||(r.dayStart!==null&&(!finite(r.dayStart)||r.dayStart<=0)))throw Error('Invalid risk state');}
 for(const h of d.history){if(!finite(h.time)||!finite(h.bid)||h.bid<=0||!keys.every(k=>finite(h.returns?.[k])))throw Error('Invalid history');}
 new StrategyLab({config:d.config,riskConfig:d.riskConfig,state:d.state,riskState:d.riskState});return d;}
 load(){const s=this.storage.getItem(this.key);return s===null?null:this.validate(JSON.parse(s));}
 restore(){const d=this.load();return d?{lab:new StrategyLab({config:d.config,riskConfig:d.riskConfig,state:d.state,riskState:d.riskState}),history:d.history,revision:d.revision}:null;}
 save(lab,history=[],expectedRevision=0){const current=this.load();if((current?.revision??0)!==expectedRevision)throw Error('Account changed; reload before saving');const d=this.validate({version:1,revision:expectedRevision+1,config:lab.config,riskConfig:lab.riskConfig,state:lab.snapshot(),riskState:lab.riskSnapshot(),history:history.slice(-10080)});this.storage.setItem(this.key,JSON.stringify(d));return d.revision;}
 export(){const d=this.load();if(!d)throw Error('No saved account');return JSON.stringify(d,null,2);}
 import(text,{replace=false}={}){const d=this.validate(JSON.parse(text));const old=this.load();if(old&&!replace)throw Error('Explicit replacement required');d.revision=(old?.revision??0)+1;this.storage.setItem(this.key,JSON.stringify(d));return d.revision;}
}
export function appendHistory(history,quote,results){const time=Math.floor(quote.received/60000)*60000;const point={time,bid:quote.bid,returns:Object.fromEntries(results.map(r=>[r.id,r.relativeHoldPct]))};if(history.length&&history.at(-1).time>time)throw Error('Out of order history');return [...(history.at(-1)?.time===time?history.slice(0,-1):history),point].slice(-10080);}
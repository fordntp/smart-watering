export type Schedule = {id:string; channel:1|2; time:string; days:number[]; duration:number; enabled:boolean};
export type Reading = {meta?:import("./panel").Telemetry;temperature:number|null;humidity:number|null;soil:number|null;raw:number|null;at:string};
export type Command = {id:string;channel:1|2;action:'start'|'stop';duration:number;status:'pending'|'claimed'|'completed'|'expired'|'failed';created_at:string;expires_at:string};
export type Device = {panel?:import("./panel").Panel;profile?:Profile;id:string;name:string;last_seen:string|null;reading:Reading|null;relays:boolean[];rtc_valid:boolean;schedules:Schedule[]};
export type Snapshot = {device:Device;history:Reading[];commands:Command[]};
export const MAX_SECONDS=30;
export const DAYS=['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];
export function validSchedule(x:unknown):x is Schedule {
 if(!x||typeof x!=='object')return false;
 const s=x as Schedule;
 return /^[a-zA-Z0-9-]{1,64}$/.test(s.id)&&[1,2].includes(s.channel)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)&&Array.isArray(s.days)&&s.days.length>0&&s.days.length<=7&&new Set(s.days).size===s.days.length&&s.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6)&&Number.isInteger(s.duration)&&s.duration>=1&&s.duration<=MAX_SECONDS&&typeof s.enabled==='boolean';
}
export function validCommand(x:unknown):x is Pick<Command,'channel'|'action'|'duration'>{
 if(!x||typeof x!=='object')return false;
 const c=x as Command;
 return [1,2].includes(c.channel)&&['start','stop'].includes(c.action)&&Number.isInteger(c.duration)&& (c.action==='stop'?c.duration===0:c.duration>=1&&c.duration<=MAX_SECONDS);
}
export function isOnline(last:string|null,now=Date.now()){return !!last&&now-Date.parse(last)<90000;}
export function due(s:Schedule,date:Date){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
 const part=(type:string)=>parts.find(p=>p.type===type)?.value;
 return s.enabled&&s.days.includes(['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(part('weekday')||''))&&s.time===part('hour')+':'+part('minute');
}
export function demoSnapshot(now=Date.now()):Snapshot{
 const history=Array.from({length:24},(_,i)=>({temperature:26+Math.sin(i/4)*2,humidity:65+Math.cos(i/4)*7,soil:Math.round(62-i*.8+(i===9?12:0)),raw:500,at:new Date(now-(23-i)*3600000).toISOString()}));
 return {device:{id:'demo-001',name:'Garden controller',last_seen:new Date(now).toISOString(),reading:history[23],relays:[false,false],rtc_valid:true,schedules:[{id:'demo-morning',channel:1,time:'06:00',days:[1,2,3,4,5],duration:15,enabled:true},{id:'demo-evening',channel:2,time:'18:30',days:[0,2,4,6],duration:20,enabled:true}]},history,commands:[]};
}

export const profiles={
 LOCKED:'ยังไม่ยืนยันวงจร',
 SINGLE_PUMP:'ปั๊มเดียว',
 PUMP_VALVE:'ปั๊มพร้อมวาล์ว',
 DUAL_ZONE:'สองโซนแยกกัน'
} as const;
export type Profile=keyof typeof profiles;
export function allows(p:Profile,ch:number){
 return (ch===1 && (p==='SINGLE_PUMP'||p==='PUMP_VALVE'||p==='DUAL_ZONE')) || (ch===2 && p==='DUAL_ZONE');
}

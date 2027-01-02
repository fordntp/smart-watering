export type Telemetry={ota?:string;syncMs?:number;fw:string;boot:string;mask:number;rssi:number;up:number;rtc:string;tick:number;known:boolean;pin:number;low:boolean;armed:boolean;ready:boolean;auto:boolean;wait:number;ack:string;ok:boolean;wifiAge:number};
export type Panel={target?:number;rev?:string;action?:string;expires?:number;boot?:string;dry?:number;wet?:number};
export function telemetry(v:Telemetry):Telemetry|null {
 const int=(x:number,a:number,b:number)=>Number.isInteger(x)&&x>=a&&x<=b;
 if(!v||!['4.0','5.0','5.1','5.2'].includes(v.fw)||typeof v.boot!=='string'||!/^[0-9a-f]{16}$/.test(v.boot)||!int(v.mask,0,7)||!int(v.tick,0,6)||!int(v.pin,0,2)||!int(v.rssi,-127,0)||!int(v.up,0,4294967)||!int(v.wait,0,60)||!int(v.wifiAge,-1,4294967)||typeof v.rtc!=='string'||!/^[0-9 :-]{0,20}$/.test(v.rtc)||typeof v.ack!=='string'||!/^[a-f0-9-]{0,36}$/.test(v.ack)||![v.armed,v.ready,v.auto,v.ok,v.known,v.low].every(x=>typeof x==='boolean'))return null;
 return {...(typeof v.ota==='string'&&['idle','download','failed','config'].includes(v.ota)?{ota:v.ota}:{}),...(typeof v.syncMs==='number'&&int(v.syncMs,1,120000)?{syncMs:v.syncMs}:{}),fw:v.fw,boot:v.boot,mask:v.mask,rssi:v.rssi,up:v.up,rtc:v.rtc,tick:v.tick,known:v.known,pin:v.pin,low:v.low,armed:v.armed,ready:v.ready,auto:v.auto,wait:v.wait,ack:v.ack,ok:v.ok,wifiAge:v.wifiAge}
}
export function calibrated(raw:number|null,p:Panel){
 if(raw==null||p.dry==null||p.wet==null||Math.abs(p.dry-p.wet)<10)return null;
 return Math.min(100,Math.max(0,Math.round(100*(raw-p.dry)/(p.wet-p.dry))))
}
export function pending(p:Panel,m:Telemetry,now:number){
 return !!p.rev&&p.rev!==m.ack&&p.boot===m.boot&&(p.expires??0)>now
}
export function permit(action:string,m:Telemetry){
 if(action==='ota')return otaReady(m);
 if(action==='arm')return m.low&&m.known&&!m.armed&&m.pin>0;
 if(action==='autoOn')return m.low&&m.ready&&m.armed;
 return ['lock','autoOff','dry','wet','clear','all','none','airOn','airOff','soilOn','soilOff','rtcOn','rtcOff'].includes(action)
}

export const currentRelease={build:501,version:'5.1'};
export function otaReady(m:Telemetry){
 return m.fw==='5.0'&&(m.ota==='idle'||m.ota==='failed')&&!m.armed&&!m.auto&&!m.ready;
}
export function installing(p:Panel,m:Telemetry,now:number){
 return p.action==='ota'&&!!p.rev&&p.boot===m.boot&&p.target===currentRelease.build&&
  (p.expires||0)>now&&(m.ack!==p.rev||m.ota==='download');
}

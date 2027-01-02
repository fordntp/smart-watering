import {currentRelease,installing,pending,permit,telemetry,type Panel} from '../../../lib/panel';
import {user,rest,errorResponse,json,ApiError} from '../../../lib/server';
import {sameOrigin} from '../../../lib/session';
import {allows,profiles,validCommand,validSchedule} from '../../../lib/model';
async function owned(owner:string,id?:string){
 if(id&&!/^[a-zA-Z0-9-]{1,64}$/.test(id))throw new ApiError(400,'Invalid device ID');
 const rows=await rest('sw_devices?owner_id=eq.'+encodeURIComponent(owner)+(id?'&id=eq.'+encodeURIComponent(id):'')+'&enabled=eq.true&select=id,profile,name,last_seen,reading,relays,rtc_valid,schedules,panel&order=name&limit=1');
 if(!rows.length)throw new ApiError(404,'No device provisioned');return rows[0];
}
export async function GET(req:Request){try{
 const owner=await user(req),selected=new URL(req.url).searchParams.get('id');
 const available=await rest('sw_devices?owner_id=eq.'+encodeURIComponent(owner)+'&enabled=eq.true&select=id,name,profile,last_seen,reading,relays,rtc_valid,schedules,panel&order=name,id');
 const devices=available.map(({id,name,profile,last_seen}:{id:string;name:string;profile:string;last_seen:string|null})=>({id,name,profile,last_seen}));
 const active=available.find((d:{id:string})=>d.id===selected)||available[0];
 if(!active)return Response.json({device:null,history:[],commands:[],devices},{headers:{'Cache-Control':'no-store'}});
 const device=active,id=encodeURIComponent(device.id);
 const [history,commands]=await Promise.all([rest('sw_readings?device_id=eq.'+id+'&select=temperature,humidity,soil,raw,at&order=at.desc&limit=144'),rest('sw_commands?device_id=eq.'+id+'&select=id,channel,action,duration,status,created_at,expires_at&order=created_at.desc&limit=20')]);
 return Response.json({device,history:history.reverse(),commands,devices},{headers:{'Cache-Control':'no-store'}})
 }catch(e){return errorResponse(e)}}
export async function POST(req:Request){try{if(!/^Bearer .+$/.test(req.headers.get('authorization')||''))sameOrigin(req);const owner=await user(req),b=await json(req);if(typeof b?.device_id!=='string')throw new ApiError(400,'Device ID required');const device=await owned(owner,b.device_id);
 const m=telemetry(device.reading?.meta),p:Panel=device.panel||{},now=Date.now();
 if(m&&installing(p,m,now)&&!(b.type==='panel'&&b.action==='lock'))throw new ApiError(409,'กำลังอัปเดต รอเครื่องกลับมาออนไลน์');
 if(b.type==='panel'){
  const a=b.action;
  if(!m||device.profile!=='SINGLE_PUMP'||typeof a!=='string'||!permit(a,m)||!device.last_seen||now-Date.parse(device.last_seen)>45000||b.boot!==m.boot)throw new ApiError(409,'อุปกรณ์ยังไม่พร้อม กรุณารอข้อมูลล่าสุด');
  if(['arm','autoOn'].includes(a)&&now-Date.parse(device.last_seen)>=10000)throw new ApiError(409,'รอข้อมูลล่าสุดจากบอร์ด');
  if(a!=='lock'&&(pending(p,m,now)||(p.rev||'')!==b.rev))throw new ApiError(409,'รอผลจากบอร์ดหรือรีเฟรชก่อนลองอีกครั้ง');
  if(a==='ota'&&(device.id!=='watering-001'||device.relays.some(Boolean)||now-Date.parse(device.last_seen)>20000||b.target!==currentRelease.build))throw new ApiError(409,'กรุณาตรวจรุ่น สถานะปั๊ม และการเชื่อมต่อ');
  const calibration=['dry','wet','clear'].includes(a);
  const next={...p};
  if(a==='ota')next.target=currentRelease.build;
  else delete next.target;
  if(calibration){
   const raw=device.reading.raw;
   if(a==='clear'){delete next.dry;delete next.wet}
   else {
    if(!(m.mask&2)||!Number.isInteger(raw)||raw<=0||raw>=1023)throw new ApiError(409,'ยังไม่มีค่า A0 ที่ใช้ได้');
    if(a==='dry')next.dry=raw;else next.wet=raw;
    if(next.dry!=null&&next.wet!=null&&Math.abs(next.dry-next.wet)<10)throw new ApiError(409,'ค่าแห้งและเปียกใกล้กันเกินไป ลองวัดใหม่');
   }
  }else Object.assign(next,{rev:crypto.randomUUID(),boot:m.boot,action:a,expires:now+(['airOn','airOff','soilOn','soilOff','rtcOn','rtcOff','all','none'].includes(a)?90000:45000)});
  if(a==='ota')next.expires=now+180000;
  const match=a==='lock'?'':p.rev?'&panel->>rev=eq.'+encodeURIComponent(p.rev):'&panel->>rev=is.null';
  const rows=await rest('sw_devices?id=eq.'+encodeURIComponent(device.id)+'&owner_id=eq.'+encodeURIComponent(owner)+'&enabled=eq.true&profile=eq.SINGLE_PUMP&select=id'+match,'PATCH',{panel:next});
  if(!rows.length)throw new ApiError(409,'สถานะเครื่องเปลี่ยนแล้ว ลองใหม่อีกครั้ง');
  return Response.json({ok:true})
 }
 if(b.type==='command'&&b.command?.action==='start'&&device.profile==='SINGLE_PUMP'&&device.id!=='mock-002'&&(!m||!m.low||!m.armed||!m.ready||pending(p,m,now)||!device.last_seen||now-Date.parse(device.last_seen)>=10000))throw new ApiError(409,'รอเครื่องยืนยันว่าพร้อมรับคำสั่ง');
 if(b.type==='delete'){if(b.confirm!==true)throw new ApiError(400,'Confirmation required');const ok=await rest('rpc/sw_remove_device','POST',{p_owner:owner,p_device:device.id});if(!ok)throw new ApiError(409,'ลบไม่ได้: กรุณาหยุดรดน้ำและลบตารางทั้งหมดก่อน');return Response.json({ok:true})}
 if(b.type==='profile'){
  if(device.id!=='mock-002'||typeof b.profile!=='string'||!Object.hasOwn(profiles,b.profile)||b.profile==='LOCKED')
   throw new ApiError(400,'เปลี่ยนได้เฉพาะเครื่องจำลอง');
  const ok=await rest('rpc/sw_select_profile','POST',{p_owner:owner,p_device:device.id,p_profile:b.profile});
  if(!ok)throw new ApiError(409,'รอให้จบรอบและตรวจตารางช่อง 2 ก่อนเปลี่ยน');
  return Response.json({ok:true})
 }
 if(b.type==='command'&&validCommand(b.command)){const c=b.command;if(c.action==='start'&&!allows(device.profile,c.channel))throw new ApiError(409,'ช่องนี้ไม่พร้อมใช้งาน');const out=await rest('rpc/sw_enqueue','POST',{p_device:device.id,p_owner:owner,p_channel:c.channel,p_action:c.action,p_duration:c.duration});return Response.json(out)}
 if(b.type==='schedules'&&Array.isArray(b.schedules)&&b.schedules.length<=8&&b.schedules.every(validSchedule)&&b.schedules.every((s:{channel:number})=>allows(device.profile,s.channel))&&new Set(b.schedules.map((s:{id:string})=>s.id)).size===b.schedules.length){await rest('sw_devices?id=eq.'+encodeURIComponent(device.id)+'&owner_id=eq.'+encodeURIComponent(owner)+'&enabled=eq.true','PATCH',{schedules:b.schedules});return Response.json({ok:true})}
 throw new ApiError(400,'Invalid operation');
 }catch(e){return errorResponse(e)}}

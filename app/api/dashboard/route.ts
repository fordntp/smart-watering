import {user,rest,errorResponse,json,ApiError} from '../../../lib/server';
import {sameOrigin} from '../../../lib/session';
import {allows,profiles,validCommand,validSchedule} from '../../../lib/model';
async function owned(owner:string,id?:string){
 if(id&&!/^[a-zA-Z0-9-]{1,64}$/.test(id))throw new ApiError(400,'Invalid device ID');
 const rows=await rest('sw_devices?owner_id=eq.'+encodeURIComponent(owner)+(id?'&id=eq.'+encodeURIComponent(id):'')+'&enabled=eq.true&select=id,profile,name,last_seen,reading,relays,rtc_valid,schedules&order=name&limit=1');
 if(!rows.length)throw new ApiError(404,'No device provisioned');return rows[0];
}
export async function GET(req:Request){try{
 const owner=await user(req),selected=new URL(req.url).searchParams.get('id');
 const devices=await rest('sw_devices?owner_id=eq.'+encodeURIComponent(owner)+'&enabled=eq.true&select=id,name,profile,last_seen&order=name,id');
 const active=devices.find((d:{id:string})=>d.id===selected)||devices[0];
 if(!active)return Response.json({device:null,history:[],commands:[],devices},{headers:{'Cache-Control':'no-store'}});
 const device=await owned(owner,active.id),id=encodeURIComponent(device.id);
 const [history,commands]=await Promise.all([rest('sw_readings?device_id=eq.'+id+'&select=temperature,humidity,soil,raw,at&order=at.desc&limit=144'),rest('sw_commands?device_id=eq.'+id+'&select=id,channel,action,duration,status,created_at,expires_at&order=created_at.desc&limit=20')]);
 return Response.json({device,history:history.reverse(),commands,devices},{headers:{'Cache-Control':'no-store'}})
 }catch(e){return errorResponse(e)}}
export async function POST(req:Request){try{if(!/^Bearer .+$/.test(req.headers.get('authorization')||''))sameOrigin(req);const owner=await user(req),b=await json(req);if(typeof b?.device_id!=='string')throw new ApiError(400,'Device ID required');const device=await owned(owner,b.device_id);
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

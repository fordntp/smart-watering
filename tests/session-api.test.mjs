import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createRequire,stripTypeScriptTypes} from 'node:module';
const require=createRequire(import.meta.url);
test('session and dashboard route authentication, device switching and deletion',async()=>{
 const origin='https://smart-watering.example',owner='11111111-1111-4111-8111-111111111111';
 const rows=['device-a','device-b'].map(id=>({id,name:id,profile:'PUMP_VALVE',last_seen:null,reading:null,relays:[false,false],rtc_valid:false,schedules:[]}));
 const fakeFetch=async(url,options={})=>{
  const u=new URL(url),send=(data,status=200)=>Response.json(data,{status});
  if(u.pathname==='/auth/v1/token')return send({access_token:'test-access',refresh_token:'test-refresh',expires_in:3600});
  if(u.pathname==='/auth/v1/user')return options.headers.Authorization==='Bearer test-access'?send({id:owner}):send({},401);
  if(u.pathname==='/auth/v1/signup')return send({id:owner});
  if(u.pathname==='/auth/v1/logout')return new Response(null,{status:204});
  if(u.pathname==='/rest/v1/sw_devices'){
   assert.equal(u.searchParams.get('owner_id'),'eq.'+owner);
   assert.equal(u.searchParams.get('enabled'),'eq.true');
   const id=u.searchParams.get('id');return send(id?rows.filter(x=>'eq.'+x.id===id):rows)
  }
  if(u.pathname==='/rest/v1/sw_commands'||u.pathname==='/rest/v1/sw_readings')return send([]);
  if(u.pathname==='/rest/v1/rpc/sw_remove_device'){const p=JSON.parse(options.body);assert.equal(p.p_owner,owner);assert.equal(p.p_device,'device-b');return send(true)}
  return send({},404);
 };
 const modules=new Map(),env={SUPABASE_URL:'https://mock.supabase.co',SUPABASE_PUBLISHABLE_KEY:'test-pub',SUPABASE_SERVICE_ROLE_KEY:'test-secret'};
 const load=(path)=>{
  path=resolve(path);if(modules.has(path))return modules.get(path);
  const js=stripTypeScriptTypes(readFileSync(path,'utf8'),{mode:'transform'}).replace(/import \{([^}]+)\} from '([^']+)';/g,(_,names,path)=>'const {'+names+'}=require('+JSON.stringify(path)+');').replace(/export (async function|function|class|const) (\w+)/g,(_,kind,name)=>kind+' '+name)+ '\n'+[...readFileSync(path,'utf8').matchAll(/export (?:async function|function|class|const) (\w+)/g)].map(m=>'exports.'+m[1]+'='+m[1]).join(';');
  const exports={};modules.set(path,exports);
  new Function('require','exports','fetch','process',js+(path.endsWith('/session.ts')?'\nexports.REFRESH=REFRESH;':''))(id=>id.startsWith('.')?load(resolve(dirname(path),id+'.ts')):require(id),exports,fakeFetch,{env});return exports;
 };
 const session=load('app/api/session/route.ts'),dashboard=load('app/api/dashboard/route.ts');
 const req=(path,body,cookie='',o=origin)=>new Request(origin+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Cookie:cookie,Origin:o},body:body?JSON.stringify(body):undefined});
 const login=await session.POST(req('/api/session',{action:'login',email:'test@example.invalid',password:'test-password'}));assert.equal(login.status,200);assert.deepEqual(await login.json(),{authenticated:true});
 const cookies=login.headers.getSetCookie();assert.equal(cookies.length,2);assert.ok(cookies.every(v=>v.includes('HttpOnly')&&v.includes('Secure')));const cookie=cookies.map(v=>v.split(';')[0]).join('; ');
 assert.equal((await (await session.GET(req('/api/session',null,cookie))).json()).authenticated,true);
 const data=await (await dashboard.GET(req('/api/dashboard?id=device-b',null,cookie))).json();assert.equal(data.device.id,'device-b');assert.equal(data.devices.length,2);
 assert.equal((await dashboard.POST(req('/api/dashboard',{type:'delete',device_id:'other-owner',confirm:true},cookie))).status,404);
 assert.equal((await dashboard.POST(req('/api/dashboard',{type:'delete',device_id:'device-b',confirm:true},cookie,'https://other.invalid'))).status,403);
 assert.equal((await dashboard.POST(req('/api/dashboard',{type:'delete',device_id:'device-b',confirm:true},cookie))).status,200);
 assert.equal((await session.POST(req('/api/session',{action:'refresh'},'sw_refresh=test-refresh'))).status,200);
 assert.equal((await (await session.POST(req('/api/session',{action:'register',email:'test@example.invalid',password:'test-password'}))).json()).confirmEmail,true);
 const logout=await session.POST(req('/api/session',{action:'logout'},cookie));assert.equal(logout.headers.getSetCookie().length,2);assert.ok(logout.headers.getSetCookie().every(v=>v.includes('Max-Age=0')));
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('device removal is owner scoped, refuses active schedules, preserves readings, blocks sync',async()=>{
 const db=new PGlite();
 try{
 await db.exec("create schema auth; create table auth.users(id uuid primary key); create role anon; create role authenticated; create role service_role;");
 await db.exec(await readFile('supabase/schema.sql','utf8'));
 await db.exec(await readFile('supabase/device_management.sql','utf8'));
 const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
 await db.query('insert into auth.users values($1),($2)',[a,b]);
 await db.query("insert into sw_devices(id,owner_id,name,token_hash) values('test-device',$1,'Test',repeat('a',64))",[a]);
 await db.exec("insert into sw_readings(device_id,soil) values('test-device',45)");
 const remove=async owner=>(await db.query("select sw_remove_device($1,'test-device') as ok",[owner])).rows[0].ok;
 assert.equal(await remove(b),false);
 await db.exec("update sw_devices set schedules='[{\"enabled\":true}]' where id='test-device'");
 assert.equal(await remove(a),false);
 await db.exec("update sw_devices set schedules='[]',relays='[true,false]' where id='test-device'");
 assert.equal(await remove(a),false);
 await db.exec("update sw_devices set relays='[false,false]' where id='test-device'");
 await db.exec("insert into sw_commands(device_id,channel,action,duration) values('test-device',1,'start',5)");
 assert.equal(await remove(a),false);
 await db.exec("update sw_commands set status='completed' where device_id='test-device'");
 assert.equal(await remove(a),true);
 assert.equal((await db.query("select enabled from sw_devices where id='test-device'")).rows[0].enabled,false);
 assert.equal((await db.query("select count(*)::int n from sw_readings where device_id='test-device'")).rows[0].n,1);
 await assert.rejects(db.exec("select sw_sync('test-device','{}','[false,false]',false,false,null)"));
 }finally{await db.close()}
});

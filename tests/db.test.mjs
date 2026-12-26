import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
test('schema, owner enforcement, atomic command claim, ack and grants',async()=>{
 const db=new PGlite();
 try{
 await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key);");
 await db.exec(await readFile(new URL('../supabase/schema.sql',import.meta.url),'utf8'));
 const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
 await db.query('insert into auth.users values ($1),($2)',[owner,other]);
 await db.query("insert into sw_devices(id,owner_id,name,token_hash,last_seen) values ('d1',$1,'Demo',$2,now())",[owner,'a'.repeat(64)]);
 await db.exec('set role authenticated');
 await assert.rejects(db.query('select * from sw_devices'));
 await assert.rejects(db.query("select sw_sync('d1','{}','[false,false]',true,true,null)"));
 await db.exec('reset role; set role service_role');
 await assert.rejects(db.query("select sw_enqueue('d1',$1,1,'start',10)",[other]));
 const cmd=(await db.query("select sw_enqueue('d1',$1,1,'start',10) as c",[owner])).rows[0].c;
 const sync=(ack=null)=>db.query("select sw_sync('d1','{\"temperature\":28,\"humidity\":72,\"soil\":40,\"raw\":612}','[false,false]',true,true,$1) as s",[ack?JSON.stringify(ack):null]);
 const s=(await sync()).rows[0].s;assert.equal(s.command.id,cmd.id);
 assert.equal((await sync()).rows[0].s.command,null);
 await sync({id:cmd.id,status:'completed'});
 assert.equal((await db.query("select status from sw_commands where id=$1",[cmd.id])).rows[0].status,'completed');
 assert.equal((await db.query('select count(*)::int as n from sw_readings')).rows[0].n,1);
 const expired=(await db.query("select sw_enqueue('d1',$1,2,'start',10) as c",[owner])).rows[0].c;
 await db.query("update sw_commands set expires_at=now()-interval '1 minute' where id=$1",[expired.id]);assert.equal((await sync()).rows[0].s.command,null);
 assert.equal((await db.query("select status from sw_commands where id=$1",[expired.id])).rows[0].status,'expired');
 }finally{await db.close()}
});

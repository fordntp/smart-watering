// Prints SQL and a new device token locally. Never share or commit the token.
import {randomBytes,createHash} from 'node:crypto';
const [owner,id='watering-001']=process.argv.slice(2);
if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(owner||'')||!/^[a-zA-Z0-9-]{1,64}$/.test(id)){console.error('Usage: node scripts/provision.mjs <Supabase Auth user UUID> [device-id]');process.exit(1)}
const token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex');
console.log(`DEVICE_ID=${id}\nDEVICE_TOKEN=${token}\n\nDefault profile LOCKED. For a local simulator explicitly set DUAL_ZONE. Run SQL in Supabase SQL Editor:\ninsert into public.sw_devices(id,owner_id,name,token_hash) values ('${id}','${owner}','Garden controller','${hash}');`);

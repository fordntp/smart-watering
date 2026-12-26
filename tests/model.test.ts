import test from 'node:test';
import assert from 'node:assert/strict';
import {validCommand,validSchedule,due,isOnline,demoSnapshot} from '../lib/model.ts';
test('limits relay duration and validates channels',()=>{assert(validCommand({channel:1,action:'start',duration:30}));assert(!validCommand({channel:1,action:'start',duration:31}));assert(!validCommand({channel:3,action:'start',duration:5}));assert(validCommand({channel:2,action:'stop',duration:0}));assert(!validCommand({channel:2,action:'stop',duration:1}))});
test('schedule uses Bangkok time and weekday',()=>{const s={id:'s',channel:1,time:'07:00',days:[1],duration:15,enabled:true} as const;const x={...s,days:[1]};assert(validSchedule(x));assert(due(x,new Date('2026-12-28T00:00:00Z')));assert(!due(x,new Date('2026-12-27T00:00:00Z')));assert(!validSchedule({...x,time:'25:00'}));assert(!validSchedule({...x,days:[1,1]}))});
test('stale devices and mock initial state',()=>{assert(!isOnline(null));assert(!isOnline('2020-01-01'));assert(isOnline(new Date().toISOString()));assert.deepEqual(demoSnapshot().device.relays,[false,false])});

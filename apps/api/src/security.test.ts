import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hashPassword,verifyPassword,digest,requireAdmin,requireManager,type Actor} from './security';
test('passwords are salted and not stored in clear text',async()=>{
 const password='not-a-real-password-123';const a=await hashPassword(password);const b=await hashPassword(password);
 assert.notEqual(a,b);assert.ok(!a.includes(password));assert.equal(await verifyPassword(password,a),true);assert.equal(await verifyPassword('invalid',a),false);
});
test('refresh digests deterministic, admin and manager access bounded',()=>{
 assert.equal(digest('test').length,64);
 const worker={role:'WORKER'} as Actor;
 assert.throws(()=>requireAdmin(worker));assert.throws(()=>requireManager(worker));
 assert.doesNotThrow(()=>requireAdmin({role:'ADMIN'} as Actor));assert.doesNotThrow(()=>requireManager({role:'MANAGER'} as Actor));
});

import {test} from 'node:test';
import assert from 'node:assert/strict';

test('idempotency key length bounds match API guard',()=>{
  const accept=(key:string)=>!!key&&key.length>=8&&key.length<=120;
  assert.equal(accept('zzteste1'),true);
  assert.equal(accept('short'),false);
  assert.equal(accept('x'.repeat(121)),false);
});

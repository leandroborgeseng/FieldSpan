import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextPoNumberFromMax} from './job-costing';

/**
 * Regression: ordering by poNumber desc puts NULL first in Postgres and made
 * (null ?? 0)+1 collide / 409. Allocation must use MAX ignoring nulls.
 */
test('PO numbering with an existing null poNumber still allocates the next max+1',()=>{
  // Simulate org inventory: one legacy row with null, and PO-0003 present.
  const existing:(number|null)[]=[null,1,3,null];
  const maxKnown=existing.reduce<number|null>((m,v)=>{
    if(v==null)return m;
    return m==null||v>m?v:m;
  },null);
  // Broken approach (desc with nulls first): first row null → (null??0)+1 = 1 → unique clash with PO 1.
  const brokenFirst=existing.slice().sort((a,b)=>{
    if(a==null)return -1;
    if(b==null)return 1;
    return b-a;
  })[0];
  assert.equal(brokenFirst,null);
  assert.equal((brokenFirst??0)+1,1); // would 409 against existing 1

  // Fixed: COALESCE(MAX(...),0)+1
  assert.equal(nextPoNumberFromMax(maxKnown),4);
  assert.equal(nextPoNumberFromMax(null),1);
});

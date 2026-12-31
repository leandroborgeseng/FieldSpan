import {test} from 'node:test';
import assert from 'node:assert/strict';
import {migrateColumnPrefs} from './table-prefs';

test('column prefs migration keeps hidden columns hidden and only adds new ones',()=>{
  // User hid "notes"; saved visible without notes. Legacy string[] format.
  const legacy=['name','code','status'];
  const allWithNotes=['name','code','notes','status'];
  const migrated=migrateColumnPrefs(legacy,allWithNotes);
  assert.deepEqual(migrated.visible,['name','code','status']);
  assert.ok(migrated.known.includes('notes'));
  assert.equal(migrated.visible.includes('notes'),false);

  // After migration, a truly new column appears as visible.
  const nextAll=[...allWithNotes,'authorName'];
  const again=migrateColumnPrefs({visible:migrated.visible,known:migrated.known},nextAll);
  assert.ok(again.visible.includes('authorName'));
  assert.equal(again.visible.includes('notes'),false);
});

test('fresh prefs default to all columns',()=>{
  const all=['a','b','c'];
  const prefs=migrateColumnPrefs(null,all);
  assert.deepEqual(prefs.visible,all);
});

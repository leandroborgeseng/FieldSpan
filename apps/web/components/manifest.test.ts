import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import manifest from '../app/manifest';

test('manifest contains required PWA fields and icons',()=>{
  const m=manifest();
  assert.equal(m.name,'FieldSpan — Construction operations');
  assert.equal(m.short_name,'FieldSpan');
  assert.equal(m.display,'standalone');
  assert.equal(m.theme_color,'#112b43');
  assert.equal(m.background_color,'#f4f7fa');
  assert.ok(m.start_url);
  const icons=m.icons??[];
  const sizes=icons.map(i=>i.sizes+':'+(i.purpose??'any'));
  assert.ok(sizes.includes('192x192:any')||icons.some(i=>i.sizes==='192x192'&&!i.purpose));
  assert.ok(icons.some(i=>i.sizes==='512x512'));
  assert.ok(icons.some(i=>i.sizes==='192x192'&&i.purpose==='maskable'));
  assert.ok(icons.some(i=>i.sizes==='512x512'&&i.purpose==='maskable'));
  const root=join(process.cwd());
  for(const icon of icons){
    const path=join(root,'public',String(icon.src).replace(/^\//,''));
    assert.ok(existsSync(path),'missing icon '+icon.src);
  }
  assert.ok(existsSync(join(root,'public','apple-touch-icon.png')));
  assert.ok(existsSync(join(root,'public','favicon.ico')));
});

test('layout declares viewport-fit cover without maximum-scale lock',()=>{
  const src=readFileSync(join(process.cwd(),'app/layout.tsx'),'utf8');
  assert.match(src,/viewportFit:\s*'cover'/);
  assert.doesNotMatch(src,/maximum-scale/);
  assert.doesNotMatch(src,/user-scalable=no/);
});

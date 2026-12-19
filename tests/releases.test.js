'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/releases.json'), 'utf8'));
const source = fs.readFileSync(path.join(root, 'script.js'), 'utf8');

function loadCode(document = {querySelector: () => null, querySelectorAll: () => [], addEventListener() {}}) {
  const context = vm.createContext({document, window:{location:{hash:''}}, console, Intl, Date, fetch: async () => ({ok: true, json: async () => data})});
  vm.runInContext(source, context);
  return context;
}
const ctx = loadCode();
const fromVm = value => JSON.parse(JSON.stringify(value));
test('public catalogue has unique ids, valid dates and existing original artwork', () => {
  assert.equal(new Set(data.releases.map(r => r.id)).size, data.releases.length);
  data.releases.forEach(r => {
    assert.ok(data.artists[r.artist], r.artist);
    assert.ok(fs.existsSync(path.join(root,r.cover)),r.cover);
    if (r.releaseDate) {
      assert.match(r.releaseDate, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(new Date(r.releaseDate + 'T00:00:00Z').toISOString().slice(0,10),r.releaseDate);
    } else assert.equal(r.alreadyReleased,true);
  });
});
test('as of October 1, Numb and I Was Here are the two coming releases', () => {
  const groups=ctx.releaseGroups(data.releases,'2026-10-01');
  assert.equal(groups.released[0].id,'meet-me-tomorrow');
  assert.deepEqual(fromVm(groups.upcoming.map(r=>r.id)),['numb','i-was-here']);
});
test('release day rolls over at midnight Central', () => {
  assert.equal(ctx.todayISO(new Date('2026-10-06T04:59:59Z')), '2026-10-05');
  assert.equal(ctx.todayISO(new Date('2026-10-06T05:00:00Z')), '2026-10-06');
  const onDate=ctx.releaseGroups(data.releases, '2026-10-06');
  assert.equal(onDate.released[0].id,'numb');
  assert.deepEqual(fromVm(onDate.upcoming.map(r=>r.id)),['i-was-here']);
  assert.equal(ctx.releaseGroups(data.releases,'2026-10-20').released[0].id,'i-was-here');
});
test('December catalogue has eight released entries and no stale upcoming dates', () => {
  const now=ctx.releaseGroups(data.releases,'2026-12-19');
  assert.equal(now.released.length,8);
  assert.equal(now.upcoming.length,0);
  assert.deepEqual(fromVm(now.released.slice(0,3).map(r=>r.id)),['i-was-here','numb','meet-me-tomorrow']);
  assert.equal(ctx.statusText(now.released[0],now.released[0],false),'Latest release');
  assert.equal(ctx.statusText(now.released[1],now.released[0],false),'Out now');
  assert.equal(ctx.dateLabel('2026-10-20'),'October 20, 2026');
});
test('the mobile menu updates open/closed state and accessibility labels', () => {
  const attributes={}; const handlers={}; const linkHandlers={}; const documentHandlers={};
  let opened=false, focused=false;
  const button={addEventListener:(name,fn)=>handlers[name]=fn,setAttribute:(name,value)=>attributes[name]=value,focus:()=>focused=true};
  const nav={classList:{toggle(){opened=!opened;return opened;},contains(){return opened;},remove(){opened=false;}},querySelectorAll:()=>[{addEventListener:(name,fn)=>linkHandlers[name]=fn}]};
  loadCode({querySelector:(selector)=>selector==='.menu-btn'?button:selector==='.nav'?nav:null,querySelectorAll:()=>[],addEventListener:(name,fn)=>documentHandlers[name]=fn});
  handlers.click(); assert.equal(opened,true); assert.equal(attributes['aria-expanded'],'true');
  linkHandlers.click(); assert.equal(opened,false); assert.equal(attributes['aria-expanded'],'false');
  handlers.click(); documentHandlers.keydown({key:'Escape'});
  assert.equal(opened,false); assert.equal(focused,true); assert.equal(attributes['aria-label'],'Open menu');
});

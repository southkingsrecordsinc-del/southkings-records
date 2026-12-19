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

test('RonJon is publicly listed with a real page and portrait, not a hidden placeholder', () => {
  const home=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const ronjon=fs.readFileSync(path.join(root,data.artists.RonJon.page),'utf8');
  assert.match(home, /class="artist-card ronjon-card"/);
  assert.match(home, /href="ronjon\.html"/);
  assert.match(ronjon, /data-artist="RonJon"/);
  assert.match(ronjon, /id="resurrection"/);
  assert.ok(fs.existsSync(path.join(root,'assets/ronjon-profile.webp')));
  assert.equal(data.releases.filter(r=>r.artist==='RonJon').length,0);
});
test('artist catalogues render only their own releases, and future RonJon tracks become public on the homepage', async () => {
  const fake={...data,releases:[...data.releases,
    {id:'test-rj-old',artist:'RonJon',title:'Test old',type:'Single',releaseDate:'2026-12-01',cover:'assets/ronjon-profile.webp'},
    {id:'test-rj-new',artist:'RonJon',title:'Test new',type:'Single',releaseDate:'2027-01-01',cover:'assets/ronjon-profile.webp'}]};
  const node=(tag='div')=>{
    const section={hidden: false,hasAttribute: key=>key==='data-hide-empty'};
    return {tag,children:[],dataset:{},append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children},closest:()=>section,
      get childElementCount(){return this.children.length}};
  };
  const testPage=async(name,fixture,fail=false)=>{
    const ids=['#featured-release','#released-release-cards','#upcoming-release-cards','#release-grid'];
    const targets=Object.fromEntries(ids.map(id=>[id,node()]));
    const document={body:{dataset:{artist:name}},querySelector:s=>targets[s]||null,querySelectorAll:s=>s==='[data-release-target]'?Object.values(targets):[],createElement:node,addEventListener(){}};
    class FixedDate extends Date{constructor(...args){super(...(args.length?args:['2026-12-19T16:00:00Z']))}}
    const context=vm.createContext({document,window:{location:{hash:''}},console:{error(){}},Intl,Date:FixedDate,fetch:async()=>({ok:!fail,json:async()=>fixture})});
    vm.runInContext(source,context);
    await new Promise(resolve=>setImmediate(resolve));
    return targets;
  };
  const titles=n=>n.children.filter(c=>c.tag==='article').map(c=>c.children.find(x=>x.tag==='h3').textContent);
  const rj=await testPage('RonJon',fake);
  assert.deepEqual(titles(rj['#released-release-cards']),['Test old']);
  assert.deepEqual(titles(rj['#upcoming-release-cards']),['Test new']);
  assert.equal(rj['#released-release-cards'].closest().hidden,false);
  assert.equal(rj['#upcoming-release-cards'].closest().hidden,false);
  const empty=await testPage('RonJon',data);
  assert.equal(empty['#released-release-cards'].closest().hidden,true);
  assert.equal(empty['#upcoming-release-cards'].closest().hidden,true);
  assert.match(empty['#featured-release'].children[0].textContent,/original RonJon catalog/);
  assert.equal(empty['#featured-release'].children[1].children[0].href,data.artists.RonJon.spotify);
  const metal=await testPage('404//SANITY',fake);
  assert.equal(titles(metal['#released-release-cards']).length,8);
  const home=await testPage(undefined,fake);
  assert.equal(home['#release-grid'].children[0].dataset.releaseId,'test-rj-old');
  assert.equal(home['#upcoming-release-cards'].children[0].dataset.releaseId,'test-rj-new');
  const error=await testPage('RonJon',data,true);
  assert.equal(error['#featured-release'].children.length,1);
});

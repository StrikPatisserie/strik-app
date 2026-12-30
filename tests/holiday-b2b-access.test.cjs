const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, imports = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(source, { exports, URLSearchParams, require: name => name in imports ? imports[name] : require(name) });
  return exports;
}

const access = load('app/lib/auth/access.ts');
const pickupModel = {
  ...load('app/oliebollenshop/model.ts', {'../lettershop/shops':load('app/lettershop/shops.ts')}),
  localDate: () => '2026-12-28',
};
const shopAccess = load('app/oliebollenshop/access.ts',{'../lib/auth/access':access,'./model':pickupModel});
const bakery = {
  active: true, role: 'bakkerij', email: 'strikpatisserie1937@gmail.com',
  permissions: { 'bakkerij.data': true, 'productie.manage': true, 'sinterklaas.view': true,
    'bakkerij.logistiek': true, 'bruidstaarten.view': true, 'bakkerij.patisserie': true, 'bakkerij.ijs_chocolade': true },
};

test('season management routes are restricted to active management, including direct nested links', () => {
  for (const season of ['sint', 'kerst', 'oud-en-nieuw']) {
    for (const section of ['evaluatie', 'assortiment', 'documenten', 'start', 'afsluiten']) {
      for (const suffix of ['', '/', '/detail']) {
        const path = `/feestdagen/${season}/${section}${suffix}`;
        for (const profile of [bakery, { active: true, role: 'winkel', permissions: { 'kerst.view': true } }, null, { active: false, role: 'admin' }]) {
          assert.equal(access.canAccessPath(profile, path), false, path);
        }
        for (const role of ['manager', 'admin', 'management']) assert.equal(access.canAccessPath({ active: true, role }, path), true, path);
      }
    }
    assert.equal(access.canAccessPath({ active: true, role: 'winkel' }, `/feestdagen/${season}`), true);
  }
});

function nodes(node, predicate) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(child => nodes(child, predicate));
  return [...(predicate(node) ? [node] : []), ...nodes(node.props?.children, predicate)];
}

test('Oud & Nieuw links directly to the shop desk and limits both the business menu and page to bakery and management', async () => {
  let profile = bakery, reads = 0;
  const session = { requireCurrentProfile: async () => profile };
  const page = load('app/feestdagen/[season]/page.tsx', {
    'next/link': {default:'link'}, 'next/navigation':{}, '../../StrikUI':{StrikShell:'shell',strikIcons:{logistiek:'/aoo-logistiek.svg'}},
    '../../oliebollenshop/model':pickupModel, '../../oliebollenshop/access':shopAccess,
    '../../lib/auth/session':session, '../../lib/auth/access':access, '../server':{getSeason:async()=>null},
    '../visibility.server':{getHolidaySelection:async()=>({ids:['oud-en-nieuw']})},
    '../model':{holiday:()=>({id:'oud-en-nieuw',name:'Oud & Nieuw'})}, '../Feestdagen.module.css':{default:{}},
  });
  const desk = load('app/feestdagen/[season]/b2b/page.tsx',{
    'next/navigation':{notFound(){throw Error('geen toegang')}}, '../../../StrikUI':{StrikShell:'shell'},
    '../../../lib/auth/session':session,'../../../oliebollenshop/business/access.server':load('app/oliebollenshop/business/access.server.ts',{
      'server-only':{},'../../feestdagen/visibility.server':{getHolidaySelection:async()=>({ids:['oud-en-nieuw']})},'../../lib/auth/access':access,
    }),
    '../../../productie/operationalStore.server':{readOperational:async()=>{reads++;return {revision:0,rounds:[]}}},
    '../../../oliebollenshop/server':{readStoreSnapshot:async()=>[]},
    '../../../oliebollenshop/business/shopPlanning':{shopPlanning:()=>[]},
    '../../../oliebollenshop/business/rounds':{bookKey:()=>'',emptyBook:()=>({})},
    '../../../oliebollenshop/model':{pickupDates:year=>[year+'-12-28']}, '../../../oliebollenshop/business/BusinessDesk':{default:'desk'},
  });
  const params={params:Promise.resolve({season:'oud-en-nieuw'}),searchParams:Promise.resolve({jaar:'2026'})};
  for (const [user,allowed] of [[bakery,true],[{active:true,role:'management',email:'feline@strik-patisserie.nl'},true],[{active:true,role:'management'},true],[{active:true,role:'winkel',email:'strikpatisserielent@gmail.com'},false],
    [{...bakery,email:'zakelijk@strik-patisserie.nl'},false]]) {
    profile=user;
    const menu=await page.default(params);
    assert.equal(menu.props.backHref, '/feestdagen?jaar=2026');
    assert.equal(nodes(menu,n=>n.props?.href==='/winkel/oliebollen?jaar=2026&van=oud-en-nieuw').length,1);
    const counts = nodes(menu,n=>n.props?.href==='/winkel/oliebollen?jaar=2026&van=oud-en-nieuw&retouren=1');
    assert.equal(counts.length,Number(user.email==='feline@strik-patisserie.nl'));
    const logisticsLinks = nodes(menu,n=>n.props?.href==='/feestdagen/oud-en-nieuw/b2b?jaar=2026');
    assert.equal(logisticsLinks.length,Number(allowed));
    if (allowed) {
      assert.equal(nodes(logisticsLinks[0], n => n.props?.children === 'Logistiek').length, 1);
      assert.equal(nodes(logisticsLinks[0], n => n.props?.src === '/aoo-logistiek.svg').length, 1);
    }
    const before=reads;
    if (allowed) assert.equal((await desk.default(params)).props.backHref, '/feestdagen/oud-en-nieuw?jaar=2026');
    else await assert.rejects(desk.default(params),/geen toegang/);
    assert.equal(reads-before,Number(allowed));
  }
  for (const [login,store] of [['IjsDaal','daalseweg'],['IjsHey','heyendaal'],['IjsLent','lent'],['IjsZiek','ziekerstraat']]) {
    profile={active:true,role:'ijs',email:access.resolveLoginEmail(login),store,permissions:{}};
    const menu=await page.default(params);
    const links=nodes(menu,n=>n.type==='link');
    assert.deepEqual(links.map(n=>n.props.href),[
      '/winkel/oliebollen/afhalen?van=oud-en-nieuw',
      '/winkel/oliebollen/afhalen?telling=1&van=oud-en-nieuw',
      '/winkel/oliebollen/afhalen?nieuw=1&van=oud-en-nieuw',
    ]);
    assert.equal(nodes(menu,n=>n.type==='span'&&n.props.children.toLowerCase()===store).length,3);
    assert.equal(nodes(menu,n=>n.type==='strong'&&n.props.children==='Bestelling invoeren').length,1);
    assert.equal(nodes(menu,n=>n.type==='strong'&&n.props.children==='Oliebollen afhalen').length,1);
    assert.equal(nodes(menu,n=>n.type==='strong'&&n.props.children==='Retouren & tekorten').length,1);
    await assert.rejects(desk.default(params),/geen toegang/);
    const later=await page.default({...params,searchParams:Promise.resolve({jaar:'2027'})});
    assert.equal(nodes(later,n=>n.type==='link').length,0);
    assert.equal(nodes(later,n=>n.type==='p'&&String(n.props.children).includes('afhalen en tellen')).length,1);
  }
  profile = {...profile,email:'personal@example.invalid'};
  assert.equal(nodes(await page.default(params),n=>n.props?.href?.includes('/afhalen')).length,0);
  profile = bakery;
  const fromDayStart = await desk.default({...params, searchParams:Promise.resolve({jaar:'2026',van:'dagstart',dag:'2026-12-28'})});
  assert.equal(fromDayStart.props.backHref, '/bakkerij/logistiek/dagstart?date=2026-12-28');
  assert.equal(fromDayStart.props.children.props.initialTab,'deliver');
  assert.equal(fromDayStart.props.children.props.initialDay,'2026-12-28');
  const invalid = await desk.default({...params, searchParams:Promise.resolve({jaar:'2026',van:'dagstart',dag:'2025-12-31'})});
  assert.equal(invalid.props.backHref, '/feestdagen/oud-en-nieuw?jaar=2026');
});

test('the shared bakery account can open both B2B seasons without a separate Christmas permission', () => {
  for (const path of ['/feestdagen/bedrijven', '/sinterklaas/b2b', '/kerst/b2b']) {
    assert.equal(access.canAccessPath(bakery, path), true, path);
  }
  assert.equal(access.canAccessPath(bakery, '/kerst/mailing'), false);
  assert.equal(access.canAccessPath(bakery, '/feestdagen/kerst/start'), false);
  assert.equal(access.canAccessPath(bakery, '/feestdagen/kerst/afsluiten'), false);
});

test('the B2B correction does not grant Christmas access to unrelated or inactive accounts', () => {
  for (const profile of [null, { ...bakery, active: false },
    { active: true, role: 'winkel', email: 'shop@example.invalid', permissions: {} },
    { ...bakery, email: 'other-baker@example.invalid', permissions: {} },
    { active: true, role: 'bakkerij', email: 'zakelijk@strik-patisserie.nl', permissions: { 'sinterklaas.view': true } }]) {
    assert.equal(access.canAccessPath(profile, '/kerst/b2b'), false);
  }
  assert.equal(access.canAccessPath({ active: true, role: 'admin' }, '/kerst/b2b'), true);
  assert.equal(access.canAccessPath({ active: true, role: 'bakkerij', permissions: { 'kerst.view': true } }, '/kerst/b2b'), false);
});

test('the bakery sees the Christmas B2B link and the shared page opens the Christmas order list', async () => {
  const seasons = ['sint', 'kerst'].map(season => ({ season, year: 2026, state: 'active', config: { business: true, mailing: true } }));
  const common = {
    'next/link': { default: 'link' },
    '../../StrikUI': { StrikShell: 'shell' },
    '../../lib/auth/access': access,
    '../../lib/auth/session': { requireCurrentProfile: async () => bakery },
    '../Feestdagen.module.css': { default: {} },
  };
  const seasonPage = load('app/feestdagen/[season]/page.tsx', { ...common,
    '../../oliebollenshop/model':pickupModel, '../../oliebollenshop/access':shopAccess,
    'next/navigation': { notFound: () => assert.fail('Existing season should be visible') },
    '../server': { getSeason: async () => seasons[1] },
    '../visibility.server': { getHolidaySelection: async () => ({ ids: ['kerst'] }) },
    '../model': { holiday: () => ({ id: 'kerst', name: 'Kerst' }) },
  });
  const menu = await seasonPage.default({ params: Promise.resolve({ season: 'kerst' }), searchParams: Promise.resolve({ jaar: '2026' }) });
  assert.equal(nodes(menu, n => n.props?.href === '/feestdagen/bedrijven?seizoen=kerst&jaar=2026').length, 1);
  assert.equal(nodes(menu, n => n.props?.href?.startsWith('/feestdagen/nieuwsbrief')).length, 0);

  const page = load('app/feestdagen/bedrijven/page.tsx', { ...common,
    '../server': { getSeasons: async () => seasons },
    '../../sinterklaas/b2b/SinterklaasB2BClient': { default: 'b2b-list' },
  });
  const props = { searchParams: Promise.resolve({ seizoen: 'kerst', jaar: '2026' }) };
  const tree = await page.default(props);
  const list = nodes(tree, n => n.type === 'b2b-list');
  assert.equal(list.length, 1, 'The active Christmas season must not be reported as switched off');
  assert.equal(list[0].props.season, 'kerst');
  assert.equal(list[0].props.initialYear, '2026');
  assert.equal(list[0].props.canViewProduction, true);
});

test('management can select holidays, clear every tile and restore an unconfigured holiday', async () => {
  const model = load('app/feestdagen/model.ts');
  let saved = null;
  let manager = true;
  const store = {
    readOperational: async () => saved,
    saveOperational: async (key, previous, next, actor) => {
      assert.equal(key, 'holiday_overview_visibility');
      assert.equal(previous, saved?.revision ?? 0);
      assert.equal(actor, 'manager');
      saved = next;
    },
  };
  const visibility = load('app/feestdagen/visibility.server.ts', {
    'server-only': {}, './model': { ...model, amsterdamYear: () => 2026 }, './server': {}, '../productie/operationalStore.server': store,
  });
  const actions = load('app/settings/app/actions.ts', {
    '../../feestdagen/model': model, '../../feestdagen/visibility.server': visibility,
    '../../productie/operationalStore.server': store, '../../productie/documents.server': {},
    'next/cache': { revalidatePath() {} }, '../../featureVisibility': {},
    '../../lib/supabase/admin': {}, '../../lib/auth/session': {
      requireAdminProfile: async () => { if (!manager) throw Error('unauthorized'); return {id: 'manager'}; },
    },
  });
  const overview = load('app/feestdagen/HolidayOverview.tsx', {
    'next/link': { default: 'link' }, './model': model, './HolidayOverview.module.css': {default:{}},
  }).default;
  const editions = [{season:'kerst', year:2026, state:'active',config:{business:true,mailing:true}}];
  async function links() {
    const { ids } = await visibility.getHolidaySelection(editions);
    const tree = overview({ids, editions, year:2026, years:[2026], manager, b2bSeasons:ids, mailingSeasons:ids});
    return nodes(tree,n => n.props.href).map(n=>n.props.href);
  }
  assert.ok((await links()).includes('/feestdagen/kerst?jaar=2026'));
  const form = new FormData();
  form.set('revision','0');
  assert.equal((await actions.saveHolidaySelection({},form)).ok,true);
  assert.ok(!(await links()).some(href=>href.startsWith('/feestdagen/')));
  form.set('revision','1');
  form.append('holidays','pasen');
  form.append('holidays','vierdaagse');
  assert.equal((await actions.saveHolidaySelection({},form)).ok,true);
  assert.ok((await links()).includes('/feestdagen/pasen/start?jaar=2026'));
  assert.ok((await links()).includes('/feestdagen/vierdaagse?jaar=2026'));
  manager=false;
  assert.ok((await links()).includes('/feestdagen/vierdaagse?jaar=2026'));
  assert.ok((await links()).includes('/feestdagen/pasen?jaar=2026'));
  await assert.rejects(actions.saveHolidaySelection({},form), /unauthorized/);
});

test('editing user rights omits personal holiday settings and preserves unrelated rights', async () => {
  const groups = load('app/settings/users/permissionGroups.ts');
  const types = load('app/lib/supabase/types.ts');
  const ids = groups.permissionGroups.flatMap(group => group.ids);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!ids.some(id => /^(vierdaagse|kerst|sinterklaas)\./.test(id)));
  assert.ok(ids.every(id => types.PERMISSION_OPTIONS.some(option => option.id === id)));
  let updated;
  const db = {
    from: () => ({
      select: () => ({ eq: () => ({ single: async () => ({data:{permissions:{
        'bakkerij.data':true,'home.day_revenue':true,'sinterklaas.view':true,
      }}}) }) }),
      upsert: async row => { updated=row;return {}; },
    }),
    auth: {admin:{updateUserById:async () => ({})}},
  };
  const actions = load('app/settings/users/actions.ts', {
    './permissionGroups': groups, '../../lib/supabase/types':types,
    'next/cache': {revalidatePath(){}}, '../../lib/supabase/admin':{createAdminClient:()=>db},
    '../../lib/supabase/config':{}, '../../lib/supabase/passwordReset':{}, '../../lib/auth/access':access,
    '../../lib/auth/session':{requireAdminProfile:async()=>({id:'manager'})},
  });
  const form=new FormData();
  form.set('email','shop@example.invalid');
  form.set('active','on');
  form.append('permissions','kerst.view');
  form.append('permissions','home.week_report');
  form.append('permissions','arbitrary');
  assert.equal((await actions.updateUserProfileAction('shop',{},form)).ok,true);
  assert.equal(updated.permissions['kerst.view'],undefined);
  assert.equal(updated.permissions['home.week_report'],true);
  assert.equal(updated.permissions['bakkerij.data'],true);
  assert.equal(updated.permissions.arbitrary,undefined);
  assert.equal(updated.permissions['sinterklaas.view'],true);
  assert.equal(updated.permissions['home.day_revenue'],undefined);
});

test('holiday newsletter belongs to Feline, business orders to management and the bakery account', () => {
  const full = {active:true, role:'manager', permissions:{'sinterklaas.view':true,'kerst.view':true}};
  const feline = {...full,email:'feline@strik-patisserie.nl'};
  const roos = {...full,email:'roos@strik-patisserie.nl'};
  const shop = {...full,role:'winkel'};
  for (const [profile, orders, newsletter] of [[feline,true,true],[roos,true,false],[bakery,true,false],[shop,false,false],[{...feline,active:false},false,false]]) {
    for (const path of ['/sinterklaas/mailing','/kerst/mailing','/feestdagen/nieuwsbrief']) assert.equal(access.canAccessPath(profile,path),newsletter,path);
    for (const path of ['/sinterklaas/b2b','/kerst/b2b','/feestdagen/bedrijven']) assert.equal(access.canAccessPath(profile,path),orders,path);
  }
});

test('a published Vierdaagse opens the stall tools without setup or a personal grant', async () => {
  const model = load('app/feestdagen/model.ts');
  let published = true;
  const page = load('app/feestdagen/[season]/page.tsx', {
    'next/link': { default: 'link' }, 'next/navigation': {notFound: () => { throw Error('404'); }},
    '../../oliebollenshop/model':pickupModel, '../../oliebollenshop/access':shopAccess,
    '../../StrikUI': {StrikShell: 'shell'}, '../../lib/auth/access': access,
    '../../lib/auth/session': { requireCurrentProfile: async () => ({ active: true, role: 'medewerker' }) },
    '../server': {getSeason: async () => null}, '../model': model, '../Feestdagen.module.css': {default:{}},
    '../visibility.server': { getHolidaySelection: async () => ({ ids: published ? ['vierdaagse'] : [] }) },
  });
  const props = {params:{season:'vierdaagse'},searchParams:{jaar:'2026'}};
  const tree = await page.default(props);
  assert.ok(nodes(tree, n => n.props.href === '/vierdaagse').length);
  assert.equal(nodes(tree, n => n.props.href?.includes('/start')).length, 0);
  published = false;
  await assert.rejects(page.default(props), /404/);
});

test('obsolete holiday flags never grant management, store or production rights', () => {
  for (const permissions of [{}, {'sinterklaas.view':true,'kerst.view':true,'vierdaagse.view':true}]) {
    const member = { active:true, role:'medewerker', permissions };
    for (const page of ['/sinterklaas','/kerst','/feestdagen/pasen','/vierdaagse','/kraamrekenaar']) {
      assert.equal(access.canAccessPath(member, page), true, page);
      assert.equal(access.canAccessPath({...member,active:false}, page), false, page);
    }
    for (const page of ['/sinterklaas/letters/management','/sinterklaas/letters/winkel','/sinterklaas/letters/productie','/winkel']) {
      assert.equal(access.canAccessPath(member, page), false, page);
    }
    assert.equal(access.canAccessSinterklaas(member), false);
    assert.equal(access.canAccessPath({...member,role:'winkel'}, '/sinterklaas/letters/winkel'), true);
    assert.equal(access.canAccessPath({...member,role:'bakkerij'}, '/sinterklaas/letters/productie'), true);
  }
});

test('only Oud & Nieuw is visible, with independent Christmas evaluation and order access', async () => {
  const model = load('app/feestdagen/model.ts');
  const overview = load('app/feestdagen/HolidayOverview.tsx', {
    'next/link': {default:'link'}, './model':model, './HolidayOverview.module.css':{default:{}},
  }).default;
  const editions = ['sint','kerst','oud-en-nieuw'].map(season => ({
    season, year:2026, state:'active', config:{business:season!=='oud-en-nieuw',mailing:season!=='oud-en-nieuw'},
  }));
  let profile = {active:true,role:'admin'};
  const page = load('app/feestdagen/page.tsx', {
    '../StrikUI':{StrikShell:'shell'}, '../lib/auth/session':{requireCurrentProfile:async()=>profile},
    '../lib/auth/access':access, './server':{getSeasons:async()=>editions}, './model':model,
    './visibility.server':{getHolidaySelection:async()=>({ids:['oud-en-nieuw']})}, './HolidayOverview':{default:overview},
  }).default;
  async function links() {
    const tree = await page({searchParams:Promise.resolve({jaar:'2026'})});
    const rendered = overview(tree.props.children.props);
    return nodes(rendered,n=>n.props.href?.startsWith('/feestdagen/')).map(n=>n.props.href);
  }
  const main = '/feestdagen/oud-en-nieuw?jaar=2026';
  const invoices = '/feestdagen/bedrijven?seizoen=kerst&jaar=2026';
  const evaluation = '/feestdagen/kerst/evaluatie?jaar=2026';
  const checklist = '/feestdagen/najaar/checklist?jaar=2027';
  assert.deepEqual(await links(), [main,checklist,invoices,evaluation]);
  assert.equal(access.canAccessPath(bakery, '/feestdagen/najaar/checklist'), false);
  assert.equal(access.canAccessPath(profile, '/feestdagen/najaar/checklist'), true);
  profile = bakery;
  assert.deepEqual(await links(), [main,invoices]);
  profile = {active:true,role:'winkel'};
  assert.deepEqual(await links(), [main]);
  profile = {active:true,role:'manager'};
  editions[1].config.business = false;
  assert.deepEqual(await links(), [main,checklist,evaluation]);
  editions[1].state = 'closed';
  assert.deepEqual(await links(), [main,checklist]);
});

test('winkelritten returns to the selected date and only carries known navigation options', async () => {
  const trips = load('app/feestdagen/[season]/b2b/winkelritten/page.tsx', {
    'next/navigation':{notFound(){throw Error('not found')}}, '../../../../StrikUI':{StrikShell:'shell'},
    '../../../../lib/auth/session':{requireCurrentProfile:async()=>bakery},
    '../../../../oliebollenshop/business/access.server':{canOpenBusinessDesk:async()=>true},
    '../../../../oliebollenshop/model':{pickupDates:()=>['2026-12-28','2026-12-29'],localDate:()=> '2026-12-27'},
    '../../../../oliebollenshop/business/shopTrips.server':{readTripDashboard:async()=>({}),readPickupLabels:async()=>({revision:0,checked:[]})},
    '../../../../oliebollenshop/business/ShopTripsDesk':{default:'desk'},
  }).default;
  const render = (van,tab)=>trips({params:Promise.resolve({season:'oud-en-nieuw'}),
    searchParams:Promise.resolve({jaar:'2026',dag:'2026-12-29',van,tab})});
  assert.equal((await render('dagstart','deliver')).props.backHref,
    '/bakkerij/logistiek/dagstart?date=2026-12-29');
  assert.equal((await render('https://example.invalid','other')).props.backHref,
    '/feestdagen/oud-en-nieuw/b2b?jaar=2026&dag=2026-12-29');
});

test('shop desk preserves the holiday entry point separately from the shop entry point', async () => {
  const shop = load('app/winkel/oliebollen/page.tsx', {
    '../../lib/auth/access':access,
    'next/navigation':{}, '../../lib/auth/session':{getCurrentProfile:async()=>bakery},
    '../../oliebollenshop/access':{shopStores:()=>['lent'],initialShopStore:()=> 'lent',initialOrderEntryStore:()=> 'lent'},
    '../../oliebollenshop/model':{yearNow:()=>2027,validYear:n=>n}, './OrderDesk':{default:'desk'},
  }).default;
  for (const van of ['oud-en-nieuw',undefined,'https://example.invalid']) {
    const tree = await shop({searchParams:Promise.resolve({jaar:'2026',van})});
    assert.equal(tree.props.year,2026);
    assert.equal(tree.props.fromHoliday,van==='oud-en-nieuw');
    assert.equal(tree.props.countStore,'');
  }
});

test('only fixed iPads have the daily count shortcut and it returns to the originating screen', async () => {
  let today='2026-12-28', profile=bakery;
  const model = {localDate:()=>today,pickupDates:()=>['2026-12-28'],SHOPS:[{id:'lent',name:'Strik Lent'}]};
  const shortcut = load('app/winkel/OliebollenAfhalenLink.tsx', {
    'next/link':{default:'a'}, '../lib/auth/access':access, '../oliebollenshop/model':model,
  }).default;
  const screen = load('app/winkel/oliebollen/afhalen/page.tsx', {
    'next/navigation':{redirect(){throw Error('redirect');}},
    '../../../lib/auth/access':access, '../../../lib/auth/session':{getCurrentProfile:async()=>profile},
    '../../../oliebollenshop/model':model, '../OrderDesk':{default:'desk'}, '../LocalShopCount':{default:'count'},
  }).default;
  const render = (van,telling='1',nieuw='')=>screen({searchParams:Promise.resolve({van,telling,nieuw})});
  assert.equal(shortcut({profile}),null);
  await assert.rejects(render(),/redirect/);
  for (const role of ['winkel','ijs']) {
    profile={active:true,role,store:'lent',email:role==='ijs'?access.resolveLoginEmail('IjsLent'):'strikpatisserielent@gmail.com'};
    const links=shortcut({profile}).props.children;
    assert.equal(links[0].props.href,'/winkel/oliebollen/afhalen');
    assert.equal(links[1].props.href,'/winkel/oliebollen/afhalen?telling=1');
    assert.equal(links[2].props.href,'/winkel/oliebollen/afhalen?nieuw=1');
    assert.equal(shortcut({profile,home:true}).props.children[2].props.href,'/winkel/oliebollen/afhalen?nieuw=1&van=start');
    assert.equal(shortcut({profile,home:true}).props.children[1].props.href,'/winkel/oliebollen/afhalen?telling=1&van=start');
    assert.equal((await render('start','')).type,'desk');
    const holiday=await render('oud-en-nieuw','');
    assert.equal(holiday.props.fromHoliday,true); assert.equal(holiday.props.pickupOnly,role);
    assert.equal(holiday.props.startNewOrder,false);
    const entry = await render('oud-en-nieuw','','1');
    assert.equal(entry.props.startNewOrder,true); assert.equal(entry.props.initialStore,'lent');
    assert.equal(entry.props.initialDate,today); assert.equal(entry.props.pickupOnly,role);
    assert.equal((await render('start','','1')).props.pickupOnly,'start');
    for (const [van,back] of [['start','/'],['afhalen','/winkel/oliebollen/afhalen'],
      ['oud-en-nieuw','/feestdagen/oud-en-nieuw?jaar=2026'],['afhalen-oud-en-nieuw','/winkel/oliebollen/afhalen?van=oud-en-nieuw'],
      ['overzicht-oud-en-nieuw',role==='ijs'?'/ijs':'/winkel/oliebollen?jaar=2026&van=oud-en-nieuw'],
      ['afhalen-start','/winkel/oliebollen/afhalen?van=start'],[undefined,'/'+role],['https://example.invalid','/'+role]]) {
      const page=await render(van);
      assert.equal(page.type,'count'); assert.equal(page.props.store,'lent');
      assert.equal(page.props.date,today); assert.equal(page.props.back,back);
    }
  }
  today='2027-01-01';
  assert.equal(shortcut({profile}),null);
  await assert.rejects(render('start','','1'),/redirect/);
  await assert.rejects(render(),/redirect/);
});

test('the cross-shop count screen requires shop management, even through a direct URL', async () => {
  let profile = bakery;
  const shop = load('app/winkel/oliebollen/page.tsx', {
    '../../lib/auth/access':access, '../../oliebollenshop/access':shopAccess,
    'next/navigation':{redirect(){throw Error('geen toegang')}}, '../../lib/auth/session':{getCurrentProfile:async()=>profile},
    '../../oliebollenshop/model':pickupModel, './OrderDesk':{default:'desk'},
  }).default;
  const params={searchParams:{jaar:'2026',van:'oud-en-nieuw',retouren:'1',datum:'2026-12-28'}};
  await assert.rejects(shop(params),/geen toegang/);
  profile={active:true,role:'management',email:'feline@strik-patisserie.nl'};
  const tree = await shop(params);
  assert.equal(tree.props.countsOnly,true);
  assert.equal(tree.props.fromHoliday,true);
  assert.equal(tree.props.initialStore,'alle');
  assert.equal(tree.props.initialDate,'2026-12-28');
});

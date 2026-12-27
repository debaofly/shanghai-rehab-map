import assert from 'node:assert/strict';
import { renderPage } from './ui_fixture.mjs';
import { buildLocalSpatialReport, buildSpatialAiPrompt, simulateNewRehabSites, haversineKm, analyzeZones } from '../src/analyzer.mjs';

export async function verifyReports(html,script,real,demo) {
  const ids=[...html.matchAll(/\sid="([\w-]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  const mockHtml = html.replace('init(); details();','window.openMockMap=openMap; init(); details();');
  const zones=real.analysis.zones, z=zones.find(z=>z.level==='red_gap');
  assert.match(html,/圈内康复点 ≤ 1 会提示替代性风险，但不单独触发红区/);
  assert.match(html,/最近距离中位数达到 2\.5 公里/);
  assert.doesNotMatch(html,/若检索范围不足，结果会标为待补查/);
  assert.match(html,/并非逐场馆完整检索 3 km 范围/);
  const sim=sites=>simulateNewRehabSites(z,real.sports,real.validRehab,sites);
  const first=sim([sim().recommendedPoint]);
  const prompt=buildSpatialAiPrompt(z,first,real);
  const report=buildLocalSpatialReport(z,first,real);
  const context=JSON.parse(prompt.slice(prompt.indexOf('{')));
  const crossStats=zone=>{
    const inside=p=>haversineKm(zone.center.lat,zone.center.lng,p.lat,p.lng)<=zone.radiusKm+1e-9;
    let outside=0,outside18=0;
    for(const venue of real.sports.filter(inside)) {
      let best=null;
      for(const rehab of real.validRehab) {
        const d=haversineKm(venue.lat,venue.lng,rehab.lat,rehab.lng);
        if(!best||d<best.d) best={d,rehab};
      }
      if(best&&!inside(best.rehab)) { outside++; if(best.d<=1.8+1e-9) outside18++; }
    }
    return {outside,outside18};
  };
  assert.equal(context.基线.场馆数,z.sportsCount);
  assert.equal(context.基线.圈内康复候选数,z.rehabCount);
  assert.equal(context.剔除足浴推拿噪声数,z.noiseCount);
  assert.equal(context.综合医院线索数,z.generalHospitalCount);
  assert.equal(context.直线补位模拟.新增覆盖场馆数,first.newlyCovered3kmCount);
  assert.equal(context.直线补位模拟.试放后.最近距离中位数,first.after.medianNearestRehabKm.toFixed(2)+' km');
  for (const fragment of ['新增覆盖 '+first.newlyCovered3kmCount+' 座',first.improvedVenueCount+' 座距离缩短',
    '仍有 '+first.after.uncovered3kmCount+' 座','优先补位红区 → '+context.直线补位模拟.试放后.分级,
    context.原始最远场馆到最近候选]) assert.ok(report.includes(fragment),fragment);
  assert.equal(buildSpatialAiPrompt(z,first,{...real,privateField:'excluded'}),prompt);
  assert.doesNotMatch(prompt,/excluded|sportsIndex|"lng"|"lat"|farthestPair/);
  assert.match(buildLocalSpatialReport(z,sim(),real),/尚未试放/);
  assert.match(buildLocalSpatialReport({...z,farthestPair:null},null,real),/暂无路径记录/);
  assert.match(buildLocalSpatialReport(demo.analysis.zones[0],null,demo),/合成演示样本/);
  assert.doesNotMatch(buildSpatialAiPrompt(demo.analysis.zones[0],null,demo),/高德开放平台实测样本|真实路径耗时/);

  function checkLabels(svg,width,height) {
    const boxes=[...svg.matchAll(/<g data-zone="\w+" aria-label=[^>]+>.*?<rect x="(-?\d+)" y="(-?\d+)" width="(\d+)" height="(\d+)"/g)]
      .map(m=>m.slice(1).map(Number));
    assert.equal(boxes.length,zones.length,width+"×"+height);
    for (const [i,[x,y,bw,bh]] of boxes.entries()) {
      assert.ok(x>=0 && y>=0 && x+bw<=width && y+bh<=height);
      for (const [l,t,a,b] of boxes.slice(0,i))
        assert.ok(x+bw<=l || l+a<=x || y+bh<=t || t+b<=y);
    }
  }
  for (const [width,height] of [[288,508],[360,510],[655,318],[881,421],[930,538]]) {
    const ui=renderPage(mockHtml,script,width,height,real);
    checkLabels(ui.get('plane').innerHTML,width,height);
    ui.window.openMockMap();
    ui.map().events.complete();
    assert.equal(ui.map().fitted.length,zones.length);
    checkLabels(ui.get('onlineLabels').innerHTML,width,height);
    ui.map().events.movestart();
    assert.equal(ui.get('onlineLabels').innerHTML,'');
    ui.map().events.moveend();
    checkLabels(ui.get('onlineLabels').innerHTML,width,height);
    for (const rank of ui.ranks) {
      rank.onclick();
      assert.equal(rank.attributes['aria-pressed'],'true');
      assert.equal(ui.get('selected').textContent,zones.find(z=>z.id===rank.dataset.id).name);
    }
  }
  // Approximate stage sizes derived from the desktop CSS. No browser pixel assertions.
  for (const [w,h] of [[1366,768],[1440,900]]) {
    const width=Math.round(w*(.94-.28)-18-2), height=h-(h<=810?345:360)-2;
    let calls=0;
    const ui=renderPage(mockHtml,script,width,height,real,{fetch:()=>{calls++;}});
    const {get}=ui, click=id=>get(id).onclick(), choose=z=>get('locate').onchange({target:{value:z.id}});
    assert.doesNotMatch(get('plane').innerHTML,/NaN|Infinity|undefined/);
    checkLabels(get('plane').innerHTML,width,height);
    const ranked=level=>zones.filter(z=>z.level===level).map(z=>z.id);
    assert.deepEqual(ui.ranks.map(b=>b.dataset.id),[...ranked('red_gap').slice(0,4),...ranked('green_balanced')]);
    const conflicts=real.audit.typeTagConflicts || [];
    assert.equal(get('conflictCount').textContent,conflicts.length+' 条');
    const manualReview=real.audit.manualReview || [];
    assert.equal(get('manualReviewCount').textContent,manualReview.length+' 条');
    const escape=t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
    for (const item of conflicts)
      assert.ok(get('conflicts').innerHTML.includes(escape(item.name)+'<small>原始类别 · '+escape(item.type || '未记录')+'</small>'));
    for (const online of [false,true]) {
      if (online) { ui.window.openMockMap(); ui.map().events.complete(); }
      for (const zone of zones) {
        choose(zone);
        assert.equal(get('selected').textContent,zone.name);
        const route=zone.farthestPair?.route, detail=get('routeDetail').textContent;
        if (route?.drivingMin!=null) {
          assert.match(detail,/采集时高德路径规划估算/);
          assert.ok(detail.includes('驾车约 '+route.drivingMin+' 分钟'));
        } else assert.match(detail,/暂无/);
        if (route?.walkingMin!=null) assert.ok(detail.includes('步行约 '+route.walkingMin+' 分钟'));
        if (route && zone.farthestPair.distanceKm>4) assert.match(detail,/步行未查询/);
        const cross=crossStats(zone), showCross=zone.level==='green_balanced' && zone.rehabCount<=4;
        const crossText='最近候选在圈外且直线距离不超过 1.8 km：'+cross.outside18+'/'+zone.sportsCount+' 个场馆';
        assert.equal(get('diagnosis').textContent.includes(crossText),showCross);
        assert.doesNotMatch(get('diagnosis').textContent,/故判为已成圈对照区/);
        const original=get('diagnosis').textContent;
        for (const show of [true,false]) {
          get('noiseMassage').checked=show;
          get('noiseMassage').onchange();
          assert.equal(get('diagnosis').textContent,original);
          const orange=online ? ui.map().items.some(m=>m.options.content?.includes('#d97706')) :
            get('plane').innerHTML.includes('#d97706');
          assert.equal(orange,show);
        }
        click('pairButton');
        assert.equal(get('pairDetail').hidden,false);
        if (online) assert.ok(ui.map().fitted[0].options.path);
        else assert.match(get('plane').innerHTML,/直线 /);
        for (const show of [true,false]) {
          get('generalHospitals').checked=show;
          get('generalHospitals').onchange();
          assert.equal(get('pairDetail').hidden,false);
          assert.equal(get('diagnosis').textContent,original);
          if (online) assert.equal(ui.map().items.filter(m=>m.options.content?.includes('#087d91')).length,
            show ? real.generalHospitals.length : 0);
          else if (!show) assert.doesNotMatch(get('plane').innerHTML,/#087d91/);
        }
        click('pairButton');
        await click('copyBrief');
        assert.ok(ui.copied().includes(zone.name));
        click('suggestSite');
        click('generateReport');
        assert.ok(get('reportDialog').open);
        assert.match(get('reportStatus').textContent,/本地规则/);
        const suggestion=simulateNewRehabSites(zone,real.sports,real.validRehab);
        const scenario=suggestion.recommendedPoint
          ? simulateNewRehabSites(zone,real.sports,real.validRehab,[suggestion.recommendedPoint]) : suggestion;
        const expected=buildLocalSpatialReport(zone,scenario,real);
        assert.ok(get('localReport').innerHTML.includes(zone.name));
        await click('copyReport');
        assert.equal(ui.copied(),'本地核算\n'+expected);
        get('reportDialog').close();
        await click('copyPrompt');
        assert.equal(ui.copied(),buildSpatialAiPrompt(zone,scenario,real));
        click('clearSites');
        assert.ok(get('simResult').hidden);
      }
    }
    assert.equal(calls,0);
    choose(z); click('suggestSite'); choose(zones[1]);
    assert.match(get('simZone').textContent,/1\/3/);
    click('offline');
    assert.equal(get('selected').textContent,zones[1].name);
    click('clearSites');
    ui.navigator.clipboard=undefined;
    await click('copyPrompt');
    assert.ok(get('manualCopy').open && get('manualText').selected);
    assert.equal(get('manualText').value,buildSpatialAiPrompt(zones[1],null,real));
    get('manualCopy').close();
    ui.navigator.clipboard={writeText(){throw new Error();}};
    await click('copyBrief');
    assert.match(get('manualText').value,/诊断与补位简报/);
  }
  const offline=renderPage(mockHtml,script,900,510,real);
  offline.window.openMockMap();
  offline.map().events.error();
  offline.map().events.complete();
  assert.equal(offline.get('offline').attributes['aria-pressed'],'true');
  assert.match(offline.get('notice').textContent,/加载失败/);

  // Treat markup-like labels and provider text as data.
  const odd=structuredClone(real);
  const oddRed=odd.analysis.zones.find(zone=>zone.level==='red_gap');
  oddRed.name='<名称 & "引号">';
  odd.audit.noiseReasons[0].name=oddRed.name;
  const labels=renderPage(mockHtml,script,900,510,odd);
  labels.get('generateReport').onclick();
  for (const id of ['localReport','reds','brief','noiseList','plane']) {
    assert.doesNotMatch(labels.get(id).innerHTML,/<名称/);
    assert.match(labels.get(id).innerHTML,/&lt;名称 &amp; &quot;引号&quot;&gt;/);
  }
  await verifyProvider(mockHtml,script,real,prompt,report);
  await verifyCrossFixtures(html,script);
}

async function verifyCrossFixtures(html,script) {
  const center={lng:121.5,lat:31.2}, kmLng=6371.0088*Math.PI/180*Math.cos(center.lat*Math.PI/180);
  const at=x=>({lng:center.lng+x/kmLng,lat:center.lat});
  for (const outsideCount of [4,3,2]) {
    const zone={id:'cross-'+outsideCount,name:'跨圈边界 '+outsideCount,center,radiusKm:.5,description:'半径 0.5 km'};
    const sports=Array.from({length:outsideCount},()=>at(.49)).concat(Array.from({length:6-outsideCount},()=>at(0)));
    const validRehab=[at(0),at(.05),at(-.05),at(.51)];
    const analysis=analyzeZones([zone],sports,validRehab);
    const data={dataSource:'synthetic_demo',fetchedAt:'fixture',sourceNote:'合成演示样本',zones:[zone],sports,validRehab,
      generalHospitals:[],noiseMassage:[],otherExcluded:[],analysis,
      audit:{sports:{raw:sports.length,invalid:0,duplicates:0,excluded:0,accepted:sports.length},
        rehab:{raw:validRehab.length,invalid:0,duplicates:0,unique:validRehab.length,accepted:validRehab.length,generalHospital:0,noise:0,otherExcluded:0},
        typeTagConflicts:[],manualReview:[],noiseReasons:[],noiseRatio:0}};
    const report=buildLocalSpatialReport(analysis.zones[0],null,data);
    assert.match(report,new RegExp('最近候选在圈外且直线距离不超过 1\\.8 km：'+outsideCount+'/6 个场馆'));
    assert.match(report,/未核实路网可达与接诊/);
    assert.doesNotMatch(report,/故判为已成圈对照区/);
    const ui=renderPage(html,script,900,510,data);
    assert.equal(ui.get('diagnosis').textContent.includes(outsideCount+'/6 个场馆'),true,
      'expected '+outsideCount+' outside nearests, got: '+ui.get('diagnosis').textContent);
  }
}

async function verifyProvider(html,script,real,prompt,report) {
  let response, request, timeout;
  const store=new Map([['formB.spatial.model.v1','expired']]);
  const ui=renderPage(html,script,900,510,real,{
    store, fetch:(url,options)=>{request={url,options};return response(options);},
    setTimeout:(fn,delay)=>{if(delay===30000)timeout=fn;return 1;}
  });
  const {get}=ui, click=id=>get(id).onclick();
  const configure=async (base='https://example.invalid/v1/')=>{
    get('modelDialog').showModal();
    get('baseUrl').value=base;
    get('modelName').value='fixture-model';
    get('modelKey').value='fixture-only';
    await get('modelForm').onsubmit({preventDefault(){}});
  };
  const success=content=>({ok:true,json:async()=>({choices:[{message:{content}}]})});
  assert.equal(store.size,0);
  for(const url of ['http://example.invalid','https://example.invalid/?x=y','https://user@example.invalid']) {
    await configure(url);
    assert.equal(store.size,0);
    assert.match(get('configStatus').textContent,/HTTPS/);
    get('modelDialog').close();
  }
  await configure();
  assert.equal(store.size,1);
  assert.doesNotMatch([...store.values()][0],/fixture|example/);
  assert.equal(get('modelKey').value,'');
  assert.equal(request,undefined);
  click('suggestSite');
  response=()=>success('<研报> & 引号');
  await click('generateReport');
  assert.equal(request.url,'https://example.invalid/v1/chat/completions');
  assert.equal(request.options.redirect,'error');
  assert.equal(request.options.credentials,'omit');
  assert.equal(request.options.cache,'no-store');
  assert.ok(request.options.headers.Authorization==='Bearer fixture-only');
  assert.deepEqual(JSON.parse(request.options.body),{model:'fixture-model',messages:[{role:'user',content:prompt}],stream:false});
  assert.equal(get('modelReport').textContent,'<研报> & 引号');
  assert.equal(get('modelReport').innerHTML,'');
  assert.equal(get('modelReport').hidden,false);
  get('reportDialog').close();
  for (const [fail,message] of [
    [()=>({ok:false,status:401}),/鉴权/],
    [()=>({ok:false,status:429}),/限流/],
    [()=>{throw new Error('fixture-only');},/网络/],
    [()=>success(' '),/完整研报/],
    [()=>success('fixture-only'),/完整研报/],
    [()=>({ok:true,json:()=>{throw new Error();}}),/完整研报/],
    [()=>{timeout();throw new Error();},/超时/]
  ]) {
    response=fail;
    await click('generateReport');
    assert.match(get('reportStatus').textContent,message);
    assert.match(get('reportStatus').textContent,/自动降级/);
    assert.doesNotMatch(get('reportStatus').textContent,/fixture/);
    assert.ok(get('modelReport').hidden);
    await click('copyReport');
    assert.equal(ui.copied(),'本地核算\n'+report);
    get('reportDialog').close();
  }
  let release, started;
  const launched=new Promise(resolve=>{started=resolve;});
  response=()=>new Promise(resolve=>{release=resolve;started();});
  const old=click('generateReport');
  await launched;
  const next=real.analysis.zones.find(zone=>zone.level==='green_balanced');
  get('locate').onchange({target:{value:next.id}});
  assert.ok(request.options.signal.aborted);
  click('forgetModel');
  click('generateReport');
  release(success('old result')); await old;
  assert.ok(get('modelReport').hidden);
  assert.ok(get('localReport').innerHTML.includes(next.name));
  assert.equal(store.size,0);
  await configure();
  renderPage(html,script,900,510,real,{store});
  assert.equal(store.size,0);
  await configure();
  ui.events.pagehide();
  assert.equal(store.size,0);
  ui.window.sessionStorage.setItem=()=>{throw new Error();};
  await configure();
  assert.match(get('configStatus').textContent,/本地模式/);
}

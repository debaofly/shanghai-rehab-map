import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { Script, createContext } from 'node:vm';
import { cleanDataset, classifyRehabPoi, classifySportsPoi } from '../src/cleaner.mjs';
import { analyzeZones, haversineKm, simulateNewRehabSites } from '../src/analyzer.mjs';
import { zones, buildDataset, encodeDataset } from '../src/project.mjs';
import { collectShanghai, keywords, pageSize, attachLiveRoutes } from '../src/amap.mjs';
import { renderPage } from './ui_fixture.mjs';
import { verifyReports } from './spatial_ui.mjs';
import { scanForSecrets } from './static_scan.mjs';
import { SPATIAL_AGENT_TOOLS, SPATIAL_MCP_TOOLS, executeSpatialTool, callSpatialMcpTool } from '../src/agent_tools.mjs';
const root = new URL('../', import.meta.url);
const demo=JSON.parse(readFileSync(new URL('web/data/demo_synthetic.json',root),'utf8'));
const html=readFileSync(new URL('web/index.html',root),'utf8');
const script=readFileSync(new URL('web/data/demo_synthetic.js',root),'utf8');
let passed=0,total=0;
const snapshotUrl=new URL('web/data/shanghai_real.json',root);
if(!existsSync(snapshotUrl)){
  console.log('未检测到本地真实快照 web/data/shanghai_real.json（已被 .gitignore 忽略），自动切换至合成样例离线验收');
  await import('./verify_synthetic.mjs');
  process.exit(process.exitCode??0);
}
const snapshot=JSON.parse(readFileSync(snapshotUrl,'utf8'));
const firstRed=snapshot.analysis.zones.find(z=>z.level==='red_gap');
const labels={red_gap:'优先补位红区',amber_watch:'待核查过渡区',green_balanced:'已成圈对照区'};
function test(name,fn){total++;return Promise.resolve().then(fn).then(()=>{passed++;console.log('PASS',String(passed).padStart(2,'0'),name);}).catch(e=>{console.error('FAIL',name,e.stack);process.exitCode=1;});}
await test('综合医院类型识别与明确专科优先',()=>{
  const hospital={name:'上海中医药大学附属曙光医院(东院)',type:'医疗保健服务;综合医院;三级甲等医院'};
  assert.equal(classifyRehabPoi(hospital),'general_hospital');
  const shuguang=cleanDataset([],[{...hospital,id:'shuguang-east',lng:121.55,lat:31.2}]);
  assert.equal(shuguang.generalHospitals.length,1);
  assert.equal(shuguang.validRehab.length,0);
  for(const name of [hospital.name+'康复医学科','市人民医院骨科'])
    assert.equal(classifyRehabPoi({...hospital,name}),'valid_rehab');
  assert.equal(classifyRehabPoi({...hospital,name:'宠物综合医院'}),'other_excluded');
});
await test('暂停营业、暂停开放、停业、已关闭、装修中场馆优先排除',()=>{
  const names=['暂停营业','暂停开放','停业','已关闭','装修 中','营业中'];
  const d=cleanDataset(names.map((s,i)=>({id:String(i),name:'篮球场（'+s+'）',lng:121.5,lat:31.2})),[]);
  assert.deepEqual(d.sports.map(p=>p.name),['篮球场（营业中）']);
  assert.deepEqual(d.audit.sportsExclusions.map(p=>p.reason),Array(5).fill('标注暂停营业或装修中'));
  assert.equal(classifyRehabPoi({name:'运动康复中心（已关闭）'}),'other_excluded');
  assert.equal(classifyRehabPoi({name:'康复医学科（暂停开放）'}),'other_excluded');
});
await test('清洗边界名称与父级 POI 去重',()=>{
  assert.equal(classifyRehabPoi({name:'MOVE SPACE运动康复中心'}),'valid_rehab');
  assert.equal(classifyRehabPoi({name:'运动康复（人民广场地铁站店）'}),'valid_rehab');
  assert.equal(classifyRehabPoi({name:'宠物运动康复中心',type:'休闲娱乐'}),'other_excluded');
  assert.equal(classifyRehabPoi({name:'运动康复器材专卖',type:'休闲娱乐'}),'other_excluded');
  assert.equal(classifySportsPoi({name:'羽毛球馆（世纪大道地铁站店）',type:'体育场馆'}),'valid_sports');
  const d=cleanDataset([
    {id:'child-a',parentId:'venue-parent',name:'综合体育中心一号场',lng:121.5,lat:31.2},
    {id:'child-b',parentId:'venue-parent',name:'综合体育中心二号场',lng:121.5001,lat:31.2001}
  ],[]);
  assert.equal(d.sports.length,1);
  assert.equal(d.audit.sports.duplicates,1);
});
await test('离散最大覆盖推荐点修复双峰质心反例',()=>{
  const origin={lng:121.5,lat:31.2}, kmLng=6371.0088*Math.PI/180*Math.cos(origin.lat*Math.PI/180);
  const at=x=>({lng:origin.lng+x/kmLng,lat:origin.lat});
  const zone={id:'bimodal',name:'双峰',center:origin,radiusKm:3.2};
  const venues=[...Array(6)].map(()=>at(-3.1)).concat([...Array(6)].map(()=>at(3.1)));
  const first=simulateNewRehabSites(zone,venues,[at(20)]);
  assert.equal(first.recommendationGain,6);
  const placed=simulateNewRehabSites(zone,venues,[at(20)],[first.recommendedPoint]);
  assert.equal(placed.newlyCovered3kmCount,6);
});
await test('绿区判定不掩盖超过五分之一的未覆盖场馆',()=>{
  const center={lng:121.5,lat:31.2}, kmLng=6371.0088*Math.PI/180*Math.cos(center.lat*Math.PI/180);
  const at=x=>({lng:center.lng+x/kmLng,lat:center.lat});
  const zone={id:'ratio',name:'比例边界',center,radiusKm:3.2};
  const venues=[...Array(6)].map(()=>at(0)).concat([...Array(5)].map(()=>at(3.1)));
  const rehab=[at(0),at(.05),at(-.05)];
  assert.equal(analyzeZones([zone],venues,rehab).zones[0].level,'amber_watch');
});
await test('圈内候选少但近距离可达不单独判红',()=>{
  const center={lng:121.5,lat:31.2}, kmLng=6371.0088*Math.PI/180*Math.cos(center.lat*Math.PI/180);
  const at=x=>({lng:center.lng+x/kmLng,lat:center.lat});
  const zone={id:'edge',name:'圈外近邻',center,radiusKm:2.2};
  const venues=Array.from({length:6},()=>at(2.0));
  const rehab=[at(2.24),at(2.25),at(2.26)];
  const report=analyzeZones([zone],venues,rehab).zones[0];
  assert.equal(report.rehabCount,0);
  assert.equal(report.uncovered3kmCount,0);
  assert.ok(report.medianNearestRehabKm<.3);
  assert.equal(report.level,'amber_watch');
});
await test('零新增覆盖不推荐点，既有地址重复试放不升色',()=>{
  const center={lng:121.5,lat:31.2}, kmLng=6371.0088*Math.PI/180*Math.cos(center.lat*Math.PI/180);
  const at=x=>({lng:center.lng+x/kmLng,lat:center.lat});
  const zone={id:'same-site',name:'同址场景',center,radiusKm:3};
  const venues=Array.from({length:6},()=>at(0));
  const existing=[at(0),at(.1)];
  const duplicate=simulateNewRehabSites(zone,venues,existing,[[existing[0].lng,existing[0].lat]]);
  assert.equal(duplicate.recommendedPoint,null);
  assert.equal(duplicate.recommendationGain,0);
  assert.equal(duplicate.duplicateExistingSiteCount,1);
  assert.equal(duplicate.pointCount,0);
  assert.equal(duplicate.after.rehabCount,2);
  assert.equal(duplicate.after.level,'amber_watch');
  assert.equal(duplicate.before.medianNearestRehabKm,duplicate.after.medianNearestRehabKm);
  assert.equal(duplicate.before.uncovered3kmCount,duplicate.after.uncovered3kmCount);
  const farExisting=[at(2.5),at(-2.5)];
  const distanceOnly=simulateNewRehabSites(zone,venues,farExisting);
  assert.equal(distanceOnly.before.uncovered3kmCount,0);
  assert.equal(distanceOnly.recommendedPoint,null);
  assert.equal(distanceOnly.recommendationGain,0);
});
await test('医院子科室与院级线索保留，附属停车 POI 排除',()=>{
  const base={lng:121.5,lat:31.2,parentId:'hospital'};
  const hospital={...base,id:'hospital-main',name:'上海市第六人民医院',type:'医疗保健服务;综合医院'};
  const department={...base,id:'hospital-rehab',name:'上海市第六人民医院康复医学科',type:'医疗保健服务;专科',lng:121.501};
  const parking={id:'hospital-parking',parentId:'hospital',name:'上海市第六人民医院停车场',type:'交通设施;停车场',lng:121.502,lat:31.2};
  for(const rows of [[hospital,department,parking],[department,parking,hospital]]) {
    const d=cleanDataset([],rows);
    assert.equal(d.generalHospitals.length,1);
    assert.equal(d.validRehab.length,1);
    assert.equal(d.otherExcluded.length,1);
    assert.match(d.otherExcluded[0].reason,/附属设施/);
  }
});
await test('专业词与足浴推拿冲突留待人工复核',()=>{
  const d=cleanDataset([],[
    {id:'foot',name:'运动康复足疗馆',type:'休闲娱乐',lng:121.5,lat:31.2},
    {id:'dept',name:'某医院康复医学科推拿门诊',type:'医疗保健服务;门诊',lng:121.51,lat:31.2}
  ]);
  assert.equal(d.validRehab.length,0);
  assert.equal(d.noiseMassage.length,0);
  assert.equal(d.audit.manualReview.length,2);
  assert.ok(d.audit.manualReview.every(p=>p.reason.includes('待人工复核')));
});
await test('综合医院独立分类并进入片区报告',()=>{const d=cleanDataset([{id:'s',name:'篮球场',lng:121.513,lat:31.307}],[{id:'h',name:'同济大学附属东方医院(南院)',lng:121.513,lat:31.307},{id:'r',name:'运动康复中心',type:'洗浴/休闲',lng:121.51,lat:31.2}]);assert.equal(d.generalHospitals.length,1);assert.equal(d.validRehab[0].typeTagConflict,true);const a=analyzeZones([zones[0]],d.sports,d.validRehab,d.noiseMassage,d.generalHospitals);assert.equal(a.zones[0].generalHospitalCount,1);});
await test('名称强规则纠偏洗浴大类并记录审计',()=>{assert.equal(classifyRehabPoi({name:'运动康复中心',type:'洗浴;休闲'}),'valid_rehab');const d=cleanDataset([],[{id:'x',name:'运动康复中心',type:'洗浴;休闲',lng:121.5,lat:31.2}]);assert.equal(d.audit.typeTagConflicts.length,1);});
await test('片区 around 检索参数与页数',async()=>{let calls=0,waits=[];const raw=await collectShanghai('stub',async(url)=>{calls++;assert.equal(url.pathname,'/v3/place/around');assert.equal(url.searchParams.get('offset'),String(pageSize));assert.equal(url.searchParams.get('radius'),String(Math.round(zones[0].radiusKm*1000)));assert.match(url.searchParams.get('location'),/,/);return {ok:true,json:async()=>({status:'1',count:'40',pois:Array.from({length:pageSize},(_,i)=>({id:'p'+calls+'-'+i,name:'篮球场',location:'121.5,31.2',type:'体育场馆'}))})};},ms=>{waits.push(ms);return Promise.resolve();},()=>{},[zones[0]]);assert.equal(raw.requests,24);assert.equal(calls,24);assert.ok(waits.every(x=>x===350));});
await test('方向解析包含驾车步行与超四公里跳过',async()=>{const d=buildDataset({dataSource:'synthetic_demo'},[{id:'s',name:'篮球场',lng:121.513,lat:31.307}],[{id:'r',name:'运动康复中心',lng:121.55,lat:31.307}]);let calls=0;await attachLiveRoutes(d.analysis,d.sports,d.validRehab,'stub',async url=>{calls++;return {ok:true,json:async()=>({status:'1',route:{paths:[{distance:url.pathname.endsWith('/walking')?'1000':'6000',duration:'601'}]}})};},async()=>{});const pair=d.analysis.zones.find(z=>z.farthestPair)?.farthestPair;if(pair)assert.equal(pair.route.source,'amap_direction');const far=analyzeZones([zones[0]],[{id:'s2',name:'篮球场',lng:zones[0].center.lng,lat:zones[0].center.lat}],[{id:'r2',name:'运动康复中心',lng:zones[0].center.lng+0.07,lat:zones[0].center.lat}],[]);let walk=0;await attachLiveRoutes(far,[{id:'s2',lng:zones[0].center.lng,lat:zones[0].center.lat}],[{id:'r2',lng:zones[0].center.lng+0.07,lat:zones[0].center.lat}],'stub',async url=>{if(url.pathname.endsWith('/walking'))walk++;return {ok:true,json:async()=>({status:'1',route:{paths:[{distance:'7000',duration:'700'}]}})};},async()=>{});assert.equal(walk,0);assert.match(far.zones[0].farthestPair.route.note,/超 4 km/);assert.ok(calls<=12);});
await test('所有片区均参与方向查询（模拟请求）',async()=>{
  const sports=zones.map(z=>z.center);
  const a=analyzeZones(zones,sports,sports);
  let calls=0;
  await attachLiveRoutes(a,sports,sports,'stub',async()=>{
    calls++;
    return {ok:true,json:async()=>({status:'1',route:{paths:[{distance:'100',duration:'60'}]}})};
  },async()=>{});
  assert.equal(calls,zones.length*2);
  assert.ok(a.zones.every(z=>z.farthestPair.route.walkingMin===1));
});
await test('演示数据带综合医院和合成路径标记',()=>{assert.ok(demo.generalHospitals.length);assert.ok(demo.analysis.zones.some(z=>z.farthestPair?.route?.source==='synthetic_demo'));assert.equal(encodeDataset(demo).js.trim(),readFileSync(new URL('web/data/demo_synthetic.js',root),'utf8').trim());});
await test('网页渲染路径耗时、医院线索和复制简报入口',()=>{const ui=renderPage(html,script);assert.ok(ui.get('routeDetail').textContent.includes('演示路径'));assert.ok(ui.get('hospitalDetail').textContent.includes('综合医院'));assert.ok(ui.get('brief').innerHTML.includes('公共体育部门'));assert.equal(typeof ui.get('copyBrief').onclick,'function');});
await test('演示分析字段完整且距离可复核',()=>{assert.ok(demo.analysis.zones.length);for(const z of demo.analysis.zones){assert.ok('generalHospitalCount' in z);if(z.farthestPair){const a=demo.sports[z.farthestPair.sportsIndex],b=demo.validRehab[z.farthestPair.rehabIndex];assert.equal(z.farthestPair.distanceKm,haversineKm(a.lat,a.lng,b.lat,b.lng));}}});
await test('模拟补位选址推演与推荐点重算',()=>{
  const source=readFileSync(new URL('src/analyzer.mjs',root),'utf8');
  const core=source.split('const rank=')[0].replaceAll('export function ','function ');
  const embedded=html.split('// BEGIN METRICS')[1].split('// END METRICS')[0];
  assert.equal(embedded.trim().replaceAll('\r',''),core.trim().replaceAll('\r',''));
  for(const hook of ['pickSite','suggestSite','clearSites','simResult','renderSimulation','一键试放建议点'])
    assert.ok(html.includes(hook),hook);
  const real=snapshot, {sports,validRehab,analysis}=real;
  const zone=firstRed;
  assert.ok(zone);
  const simulate=points=>simulateNewRehabSites(zone,sports,validRehab,points);
  const point=simulate().recommendedPoint;
  assert.ok(point && point.every(Number.isFinite));
  assert.deepEqual(simulate().recommendedPoint,point);
  const {before,after,improvedVenueCount,newlyCovered3kmCount}=simulate([point]);
  assert.equal(before.level,'red_gap');
  assert.ok(after.medianNearestRehabKm<=before.medianNearestRehabKm);
  assert.ok(after.maxNearestRehabKm<=before.maxNearestRehabKm);
  assert.ok(after.uncovered3kmCount<=before.uncovered3kmCount);
  assert.equal(newlyCovered3kmCount,before.uncovered3kmCount-after.uncovered3kmCount);
  assert.ok(improvedVenueCount>=newlyCovered3kmCount);
  assert.equal(after.rehabCount,before.rehabCount+Number(haversineKm(zone.center.lat,zone.center.lng,point[1],point[0])<=zone.radiusKm));
  const center=[zone.center.lng,zone.center.lat];
  const outside=[center[0]+0.05,center[1]];
  assert.equal(simulate([outside]).after.rehabCount,before.rehabCount);
  assert.throws(()=>simulate([point,point,point,point]),RangeError);
  for(const z of analysis.zones) {
    const first=simulateNewRehabSites(z,sports,validRehab);
    if (first.recommendedPoint) assert.ok(first.recommendedPoint.every(Number.isFinite));
    else assert.equal(first.recommendationGain,0,z.name);
    for(const k of Object.keys(first.before)) assert.equal(first.before[k],z[k],z.name+' '+k);
    const placements=[...(first.recommendedPoint?[[first.recommendedPoint]]:[]),[point,center],[point,center,outside]];
    for(const sites of placements) {
      const {after}=simulateNewRehabSites(z,sports,validRehab,sites);
      const independent=[];
      for(const [lng,lat] of sites) {
        const candidate={lng,lat};
        if(validRehab.some(p=>haversineKm(p.lat,p.lng,lat,lng)<.05) || independent.some(p=>haversineKm(p.lat,p.lng,lat,lng)<.05)) continue;
        independent.push(candidate);
      }
      const reference=analyzeZones([z],sports,validRehab.concat(independent)).zones[0];
      for(const k of Object.keys(after)) assert.equal(after[k],reference[k],z.name+' '+k);
    }
  }
  // Expose the SDK entry only in the VM so no credential form or network is needed.
  for(const width of [360,900]) {
    const ui=renderPage(html.replace('init(); details();','window.openMockMap=openMap; init(); details();'),script,width,510,real);
    const {get}=ui, plane=get('plane'), click=id=>get(id).onclick();
    get('locate').onchange({target:{value:zone.id}});
    click('suggestSite');
    assert.match(plane.innerHTML,/拟建 #1/);
    for (const [id,field] of [['simMedian','medianNearestRehabKm'],['simMax','maxNearestRehabKm']])
      assert.equal(get(id).textContent,before[field].toFixed(2)+' km → '+after[field].toFixed(2)+' km');
    assert.equal(get('simRate').textContent,Math.round(before.uncovered3kmRatio*100)+'% → '+Math.round(after.uncovered3kmRatio*100)+'%');
    assert.equal(get('simLevel').textContent,labels[before.level]+' → '+labels[after.level]);
    click('pickSite');
    const event={clientX:width/2,clientY:255,pointerId:1};
    plane.onpointerdown(event);
    plane.onpointermove({...event,clientX:event.clientX+10});
    plane.onpointerup(); plane.onclick(event);
    assert.doesNotMatch(plane.innerHTML,/拟建 #2/);
    plane.onpointerdown(event); plane.onpointerup();
    plane.onclick({...event,clientX:event.clientX+10});
    ui.window.openMockMap();
    const map=ui.map();
    map.events.complete();
    const markers=()=>map.items.filter(item=>item.options.content?.includes('拟建 #'));
    assert.equal(markers().length,2);
    markers()[1].options.position.forEach((v,i)=>assert.ok(Math.abs(v-center[i])<1e-9));
    const place=([lng,lat])=>map.events.click({lnglat:{getLng:()=>lng,getLat:()=>lat}});
    place(outside); place([121,31]);
    assert.equal(markers().length,3);
    assert.equal(get('pickSite').attributes['aria-pressed'],'false');
    assert.ok(get('pickSite').disabled);
    assert.deepEqual([...markers()[2].options.position],outside);
    click('offline');
    assert.match(plane.innerHTML,/拟建 #3/);
    click('online'); assert.equal(markers().length,3);
    click('clearSites'); assert.equal(markers().length,0);
    assert.ok(get('simResult').hidden);
    assert.equal(get('pickSite').disabled,false);
    click('offline'); assert.doesNotMatch(plane.innerHTML,/拟建 #/);
    click('pairButton');
    assert.match(plane.innerHTML,/直线 /);
    get('noiseMassage').checked=true;
    get('noiseMassage').onchange();
    assert.match(plane.innerHTML,/#d97706/);
  }
});
await test('AI 空间选址研报上下文与无 Key 降级闭环',async()=>{
  assert.ok(encodeDataset(snapshot).js.trim()===readFileSync(new URL('web/data/shanghai_real.js',root),'utf8').trim());
  await verifyReports(html,script,snapshot,demo);
});
await test('Spatial Agent Toolset（MCP/Function Calling 兼容）Schema 与执行闭环',()=>{
  const [list,analyze,simulate]=['list_priority_gaps','analyze_zone_gap','simulate_rehab_placement'];
  assert.deepEqual(SPATIAL_MCP_TOOLS.map(t=>t.name),[list,analyze,simulate]);
  assert.equal(SPATIAL_AGENT_TOOLS.length,3);
  for(const [i,t] of SPATIAL_AGENT_TOOLS.entries()) {
    const {name,description,inputSchema}=SPATIAL_MCP_TOOLS[i];
    assert.ok(description.length);
    assert.deepEqual(t,{type:'function',function:{name,description,parameters:inputSchema}});
    assert.equal(inputSchema.type,'object');
    assert.equal(inputSchema.additionalProperties,false);
    assert.deepEqual(inputSchema.required,[[],['zoneId'],['zoneId','points']][i]);
    for (const k of inputSchema.required) assert.ok(inputSchema.properties[k].type);
  }
  const schema=SPATIAL_MCP_TOOLS[2].inputSchema.properties.points;
  assert.equal(schema.maxItems,3);
  assert.equal(schema.items.minItems,2);
  assert.equal(schema.items.maxItems,2);
  assert.deepEqual(schema.items.prefixItems.map(p=>[p.minimum,p.maximum]),[[-180,180],[-90,90]]);
  const run=(name,args)=>executeSpatialTool(name,args,snapshot);
  const before=JSON.stringify(snapshot);
  assert.equal(run(list,{}).zones.length,snapshot.analysis.zones.length);
  assert.equal(run(list,{level:'green_balanced',limit:2}).zones.length,Math.min(2,snapshot.analysis.zones.filter(z=>z.level==='green_balanced').length));
  const [{id:zoneId}]=run(list,{level:'red_gap'}).zones;
  assert.equal(zoneId,firstRed.id);
  for (const z of snapshot.analysis.zones) {
    const args={zoneId:z.id};
    const baseline=run(analyze,JSON.stringify(args));
    assert.deepEqual(baseline.zone,z);
    const suggested=run(simulate,{...args,points:[]});
    const points=suggested.recommendedPoint ? [suggested.recommendedPoint] : [];
    const result=run(simulate,{...args,points});
    const reference=simulateNewRehabSites(z,snapshot.sports,snapshot.validRehab,points);
    for (const k of Object.keys(reference)) assert.deepEqual(result[k],reference[k]);
    const mcp=callSpatialMcpTool({name:simulate,arguments:{...args,points}},snapshot);
    assert.deepEqual(JSON.parse(mcp.content[0].text),result);
    assert.deepEqual(mcp.structuredContent,result);
    if (z.id===zoneId) {
      const gained=z.uncovered3kmCount-reference.after.uncovered3kmCount;
      assert.equal(result.newlyCovered3kmCount,gained);
      assert.equal(result.after.level,reference.after.level);
      assert.ok(result.report.includes('新增覆盖 '+gained+' 座'));
    }
  }
  for (const [name,args] of [['unknown',{}],[list,{limit:0}],[list,{limit:1.5}],[list,{level:'other'}],
    [analyze,{zoneId:'unknown'}],[analyze,{}],[analyze,{zoneId,extra:true}],[simulate,{zoneId}],
    ...[null,[[1,91]],[[181,0]],[[1,2],[1,2]],[[1]],[[1,'2']],[[1,2],[2,3],[3,4],[4,5]]].map(points=>[simulate,{zoneId,points}])]) {
    assert.throws(()=>run(name,args));
    assert.equal(callSpatialMcpTool({name,arguments:args},snapshot).isError,true);
  }
  assert.ok(before===JSON.stringify(snapshot));
});
await test('仓库零密钥泄露静态安全扫描',()=>scanForSecrets(root));
console.log((process.exitCode?'FAIL':'PASS')+' '+passed+'/'+total+' · Node.js 离线验收');

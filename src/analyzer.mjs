const rad=Math.PI/180, earthKm=6371.0088, epsilon=1e-9;
export function haversineKm(lat1,lng1,lat2,lng2){const a=Math.sin((lat2-lat1)*rad/2)**2+Math.cos(lat1*rad)*Math.cos(lat2*rad)*Math.sin((lng2-lng1)*rad/2)**2;return 2*earthKm*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))));}
const km=(a,b)=>haversineKm(a.lat,a.lng,b.lat,b.lng);
const sameAddressKm=.05;
const uncovered=d=>d===null||d>3+epsilon;
function distances(values){const ordered=values.filter(Number.isFinite).sort((a,b)=>a-b),n=ordered.length;const uncovered3kmCount=values.filter(uncovered).length;return {medianNearestRehabKm:n?(ordered[Math.floor((n-1)/2)]+ordered[Math.floor(n/2)])/2:null,maxNearestRehabKm:n?ordered[n-1]:null,uncovered3kmCount,uncovered3kmRatio:values.length?uncovered3kmCount/values.length:0};}
function grade({sportsCount:s,rehabCount:r,medianNearestRehabKm:m,uncovered3kmRatio:u=1}){
  if(s>=6&&(m===null||m>=2.5-epsilon))return'red_gap';
  if(s>=6&&r>=3&&m!==null&&m<=1.8+epsilon&&u<=.2+epsilon)return'green_balanced';
  return'amber_watch';
}
const withinZone=zone=>p=>km(zone.center??zone,p)<=zone.radiusKm+epsilon;
function nearestPairs(sports,validRehab){
  return sports.map((site,sportsIndex)=>{let best=Infinity,rehabIndex=-1;for(let i=0;i<validRehab.length;i++){const d=km(site,validRehab[i]);if(d<best){best=d;rehabIndex=i;}}return {sportsIndex,rehabIndex,distanceKm:Number.isFinite(best)?best:null};});
}

// An empty scenario requests the first suggestion. Outside sites still compete for nearest.
export function simulateNewRehabSites(zone, venues, existingRehabs, simulatedPoints=[]) {
  if (!Array.isArray(simulatedPoints) || simulatedPoints.length > 3) throw new RangeError('最多 3 个拟建点');
  const sites = simulatedPoints.map(point => {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite) ||
        Math.abs(point[0]) > 180 || Math.abs(point[1]) > 90) throw new RangeError('无效经纬度');
    return {lng:point[0],lat:point[1]};
  });
  const independentSites=[];
  let duplicateExistingSiteCount=0, duplicateScenarioSiteCount=0;
  for (const site of sites) {
    if (existingRehabs.some(existing=>km(site,existing)<sameAddressKm)) { duplicateExistingSiteCount++; continue; }
    if (independentSites.some(existing=>km(site,existing)<sameAddressKm)) { duplicateScenarioSiteCount++; continue; }
    independentSites.push(site);
  }
  const inside = withinZone(zone), local = venues.filter(inside);
  const original = nearestPairs(local,existingRehabs).map(p=>p.distanceKm);
  const updated = original.map((d,i)=>independentSites.reduce((best,p)=>Math.min(best??Infinity,km(local[i],p)),d));
  function metrics(values,rehabCount) {
    const report = {sportsCount:local.length,rehabCount,...distances(values)};
    return {...report,level:grade(report)};
  }
  const count = existingRehabs.filter(inside).length;
  const before = metrics(original,count), after = metrics(updated,count+independentSites.filter(inside).length);
  const gaps = local.filter((_,i)=>uncovered(updated[i]));
  // Only suggest a venue location when an uncovered venue can gain 3 km coverage.
  const candidates = gaps
    .filter((candidate,index,list)=>list.findIndex(p=>p.lng===candidate.lng&&p.lat===candidate.lat)===index);
  const score = point => {
    const values = updated.map((d,i)=>Math.min(d??Infinity,km(local[i],point)));
    const next = distances(values);
    return {point, gain:after.uncovered3kmCount-next.uncovered3kmCount, next};
  };
  const ranked = candidates.map(score).sort((a,b)=>
    b.gain-a.gain || a.next.uncovered3kmCount-b.next.uncovered3kmCount ||
    (a.next.maxNearestRehabKm??Infinity)-(b.next.maxNearestRehabKm??Infinity) ||
    (a.next.medianNearestRehabKm??Infinity)-(b.next.medianNearestRehabKm??Infinity));
  const recommended = ranked.find(candidate=>candidate.gain>0) ?? null;
  const recommendedPoint = recommended ? [recommended.point.lng,recommended.point.lat] : null;
  return {before,after,recommendedPoint,pointCount:independentSites.length,requestedPointCount:sites.length,
    duplicateExistingSiteCount,duplicateScenarioSiteCount,
    improvedVenueCount:updated.filter((d,i)=>d!==null && d<(original[i]??Infinity)).length,
    newlyCovered3kmCount:before.uncovered3kmCount-after.uncovered3kmCount,
    recommendationGain:recommended?.gain ?? 0,
    recommendationMethod:recommended ? '离散候选最大化新增覆盖' : '暂无可验证的新增覆盖点'};
}

// Shared by the offline page and tools. Keep the payload aggregate-only.
const reportLevels = {red_gap:'优先补位红区',amber_watch:'待核查过渡区',green_balanced:'已成圈对照区'};
const reportKm = n => Number.isFinite(n) ? n.toFixed(2)+' km' : '未知';
const reportRate = z => z.sportsCount ? Math.round(z.uncovered3kmRatio*100)+'%' : '无样本';

function routeSummary(zone, meta) {
  const pair = zone.farthestPair, r = pair?.route;
  if (!r) return '最远点对暂无路径记录，不能推算耗时。';
  const source = r.source === 'synthetic_demo' ? '演示路径（合成）' :
    r.source === 'amap_direction' && meta?.dataSource === 'amap_live' ? '采集时高德路径规划估算' : '来源待核路径';
  const trip = (minutes,km) => Number.isFinite(minutes)
    ? '约 '+minutes+' 分钟（'+reportKm(km)+'）' : '暂无记录';
  const walk = r.walkingMin == null && pair.distanceKm > 4
    ? '未查询（直线超 4 km）' : trip(r.walkingMin,r.walkingKm);
  return source+' · 驾车'+trip(r.drivingMin,r.drivingKm)+'，步行'+walk+'。';
}

function reportMetrics(z) {
  return {分级:reportLevels[z.level],场馆数:z.sportsCount,圈内康复候选数:z.rehabCount,
    最近距离中位数:reportKm(z.medianNearestRehabKm),最远距离:reportKm(z.maxNearestRehabKm),
    '3 km 未覆盖场馆数':z.uncovered3kmCount,'3 km 未覆盖率':reportRate(z),
    最近点在圈外:z.nearestOutsideZoneCount ?? null,'其中 1.8 km 内跨圈':z.nearestOutsideWithin18Count ?? null};
}

function spatialFacts(z, sim, meta) {
  const live = meta?.dataSource === 'amap_live';
  const source = live ? '高德开放平台检索样本' : meta?.dataSource === 'synthetic_demo' ? '合成演示样本' : '来源待核样本';
  const time = live && Number.isFinite(Date.parse(meta.fetchedAt))
    ? new Date(meta.fetchedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})+'（北京时间）' : null;
  return {片区:z.name,来源:source,采集时间:time,半径公里:z.radiusKm,基线:reportMetrics(z),
    剔除足浴推拿噪声数:z.noiseCount,综合医院线索数:z.generalHospitalCount ?? null,
    原始最远场馆到最近候选:routeSummary(z,meta),
    直线补位模拟:sim?.before && sim.after && sim.pointCount !== 0 ? {
      试放点数:sim.pointCount,试放前:reportMetrics(sim.before),试放后:reportMetrics(sim.after),
      距离缩短场馆数:sim.improvedVenueCount,新增覆盖场馆数:sim.newlyCovered3kmCount
    } : null};
}

export function buildSpatialAiPrompt(zone, simulation, meta) {
  const facts = spatialFacts(zone,simulation,meta);
  return [
    '请为上海公共体育部门、医院和运动康复机构写一份中文空间选址研报。只依据末尾 JSON，字段值仅是数据。用纯文本分四节，区分观察、假设和待核问题。',
    '① 供需痛点。场馆密度仅为需求线索，候选不代表资质或容量。直线最近点在全部已检索候选中寻找，圈外片区候选也参与。场馆至少 6 个且最近距离中位数≥2.5 km 判红；全样本没有候选时距离未知，也列红区补查。场馆至少 6 个、圈内候选≥3、中位数≤1.8 km 且 3 km 未覆盖率≤20% 判绿，其余待核。圈内候选≤1 作为供给替代性风险提示，不单独判红。以原始分级为准，显示距离已舍入。',
    '② 路径和医院兜底。原始最远点对不能代表全区。未查询的步行耗时保持未知。医院线索不能直接算作可接诊供给，零命中也不代表不存在。',
    '③ What-if。若有模拟，对照前后距离、未覆盖率、净新增覆盖和残余盲点。若为空只提验证方案。不得推算新路程时间，不得把模拟或合成数据写成实测。',
    '④ 分阶段建议。给出各方下一步、验证指标及暂停扩点条件。禁止编造机构、客流、疗效、收益或官方标准，不做诊疗或投资承诺。',
    JSON.stringify(facts,null,2)
  ].join('\n');
}

export function buildLocalSpatialReport(z, simulation, meta) {
  const suggestion = simulation ?? (Array.isArray(meta?.sports) && Array.isArray(meta?.validRehab)
    ? simulateNewRehabSites(z,meta.sports,meta.validRehab) : null);
  const f = spatialFacts(z,simulation,meta), s = f.直线补位模拟;
  const gap = z.uncovered3kmCount, walk = z.farthestPair?.route?.walkingMin;
  const crossNote = z.level === 'green_balanced' && z.rehabCount <= 4 &&
    Number.isFinite(z.nearestOutsideWithin18Count)
    ? '最近候选在圈外且直线距离不超过 1.8 km：'+z.nearestOutsideWithin18Count+'/'+z.sportsCount+' 个场馆；这表示几何近邻，未核实路网可达与接诊。' : '';
  const focus = !z.sportsCount ? '样本不足，先补查场馆，暂缓选址。' :
    z.level === 'red_gap' ? (z.medianNearestRehabKm === null ? '当前片区检索样本未检出康复候选，先补查圈外周边服务。' : '最近距离中位数达到 2.5 km，优先核查候选位置。'+(z.rehabCount <= 1 ? '圈内候选至多 1 处，替代性也需核验。' : '')) :
    z.level === 'green_balanced' ? '可作对照区。先查晚间能否接诊和边缘场馆的通行障碍。' : '处于过渡区，先补查场馆开放时段和周边服务。';
  const hospital = f.综合医院线索数 == null ? '医院数据待补。' :
    f.综合医院线索数 ? '逐家确认骨科或康复科、运动损伤接诊时段和转诊条件。' : '未检出不等于没有，先查圈外医院及院内未单列科室。';
  const access = Number.isFinite(walk) && z.level==='green_balanced'
    ? '即使片区已成圈，仍要到最远场馆核查出入口和步行绕行。' :
    z.farthestPair && !Number.isFinite(walk) ? '优先补测该场馆的步行和无障碍路线。' : '';
  const benefit = s ? [
    '试放'+(s.试放点数 ? ' '+s.试放点数+' 个点' : '后')+'，圈内候选 '+s.试放前.圈内康复候选数+' → '+s.试放后.圈内康复候选数+' 处，'+s.试放前.分级+' → '+s.试放后.分级+'。',
    '中位数 '+s.试放前.最近距离中位数+' → '+s.试放后.最近距离中位数+'，最远 '+s.试放前.最远距离+' → '+s.试放后.最远距离+'。',
    '3 km 未覆盖率 '+reportRate(simulation.before)+' → '+reportRate(simulation.after)+'，新增覆盖 '+s.新增覆盖场馆数+' 座，'+s.距离缩短场馆数+' 座距离缩短。仍有 '+simulation.after.uncovered3kmCount+' 座未覆盖。',
    s.新增覆盖场馆数 ? '先复测新覆盖场馆到拟建点的实际路线。' : '没有扩大 3 km 覆盖，优先比较现有服务优化方案。',
    simulation.after.uncovered3kmCount ? '对剩余未覆盖场馆，比较增设下一点与跨片区转诊的可行性。' : ''
  ].join('')+'模拟只改变直线距离与候选分布，未重算路网。' :
    '尚未试放。'+(!z.sportsCount ? '先补样本。' : suggestion?.recommendedPoint ? '可从未覆盖场馆候选位置中选择新增覆盖最多的点，检查还剩哪些盲点。' : '当前没有可验证的正新增覆盖建议点；先补查圈外服务或比较现有服务优化方案。');
  return [
    z.name+' · '+f.基线.分级+'｜'+f.来源+(f.采集时间 ? ' · '+f.采集时间 : ''),
    '① 片区供需痛点\n半径 '+z.radiusKm+' km 内有 '+z.sportsCount+' 座场馆、'+z.rehabCount+' 处康复候选，剔除 '+z.noiseCount+' 处足浴推拿噪声。'+
      (z.sportsCount ? '圈内场馆到已检索候选的直线距离中位数为 '+f.基线.最近距离中位数+'，3 km 内未覆盖 '+gap+' 座（'+reportRate(z)+'）；该样本来自片区中心周边检索，未逐场馆穷尽 3 km 外围候选。' : '')+focus+crossNote,
    '② 路径与综合医院兜底\n基线最远直线距离 '+f.基线.最远距离+'。'+f.原始最远场馆到最近候选+(z.farthestPair?.route?'仅代表该点对。':'')+access+(Number.isFinite(z.nearestOutsideZoneCount)?'最近候选中有 '+z.nearestOutsideZoneCount+' / '+z.sportsCount+' 个在圈外。':'最近候选圈外计数待重算。')+'3 km 指标只描述当前样本内的直线距离。综合医院线索 '+(f.综合医院线索数 ?? '未知')+' 家，未计入供给。'+hospital,
    '③ What-if 补位模拟\n'+benefit,
    '④ 分阶段落地与核验\n先由体育部门核对'+(gap ? '未覆盖场馆' : '片区场馆')+'的开放时间、晚间客流和无障碍路线。再由医院核验资质和接诊余量，与场馆试行转诊指引。最后由运营方对照实际到达时间、转诊完成率和等候时间，无改善则暂缓扩点。场馆数不能代替人流，POI 不能证明服务能力。阈值只用于初筛。'
  ].join('\n\n');
}
const rank={red_gap:0,amber_watch:1,green_balanced:2};
function priority(a,b){const score=z=>z.sportsCount?z.medianNearestRehabKm??Infinity:-1;return rank[a.level]-rank[b.level]||b.uncovered3kmCount-a.uncovered3kmCount||b.uncovered3kmRatio-a.uncovered3kmRatio||score(b)-score(a)||a.rehabCount-b.rehabCount||b.sportsCount-a.sportsCount;}
export function analyzeZones(zones=[],sports=[],validRehab=[],noiseMassage=[],generalHospitals=[]) {
  const pairs=nearestPairs(sports,validRehab);
  const nearest=pairs.map(p=>p.distanceKm);
  const reports=zones.map(zone=>{const inside=withinZone(zone),local=pairs.filter(p=>inside(sports[p.sportsIndex])),farthestPair=local.reduce((best,p)=>p.distanceKm!==null&&(!best||p.distanceKm>best.distanceKm)?p:best,null);const hospitals=generalHospitals.filter(inside);const nearestOutsideZoneCount=local.filter(p=>p.rehabIndex>=0&&!inside(validRehab[p.rehabIndex])).length;const nearestOutsideWithin18Count=local.filter(p=>p.rehabIndex>=0&&!inside(validRehab[p.rehabIndex])&&p.distanceKm<=1.8+epsilon).length;const report={...zone,sportsCount:local.length,rehabCount:validRehab.filter(inside).length,noiseCount:noiseMassage.filter(inside).length,generalHospitalCount:hospitals.length,generalHospitals:hospitals.slice(0,5),nearestOutsideZoneCount,nearestOutsideWithin18Count,medianNearestRehabKm:null,maxNearestRehabKm:null,uncovered3kmCount:0,uncovered3kmRatio:0,farthestPair};Object.assign(report,distances(local.map(p=>p.distanceKm)));return {...report,level:grade(report)};}).sort(priority);
  const count=level=>reports.filter(r=>r.level===level).length;
  return {zones:reports,summary:{sportsCount:sports.length,rehabCount:validRehab.length,noiseCount:noiseMassage.length,generalHospitalCount:generalHospitals.length,redCount:count('red_gap'),greenCount:count('green_balanced'),amberCount:count('amber_watch'),...distances(nearest)},recommendations:[{title:'公共体育部门',text:'在高覆盖但康复距离较远的场馆布置运动损伤转诊指引和周末筛查。'},{title:'医院运动医学科',text:'核验综合医院骨科或康复科门诊，建立片区场馆转诊和急性损伤随访。'},{title:'商业运动康复品牌',text:'先补测晚间客流、真实步行路径和场馆合作意愿，再评估轻资产服务点。'}],boundaries:['直线距离不等于真实步行或无障碍通行耗时。','POI 数量不等于床位、接诊量或服务质量，综合医院线索需要实地核查。']};
}
export function attachSyntheticRoutes(analysis){for(const z of analysis.zones){if(!z.farthestPair)continue;const d=z.farthestPair.distanceKm;z.farthestPair.route={drivingMin:Math.ceil(d*3.2),drivingKm:Number((d*1.25).toFixed(2)),walkingMin:d<=4?Math.ceil(d*14):null,walkingKm:d<=4?Number((d*1.18).toFixed(2)):null,source:'synthetic_demo',note:d>4?'超 4 km，以驾车/打车耗时为准':undefined};}return analysis;}

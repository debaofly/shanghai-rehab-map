function compact(value) {
  return String(value ?? '').normalize('NFKC').replace(/\s+/gu, '');
}
function normalize(poi) {
  const pair = typeof poi?.location === 'string' ? poi.location.split(',') : [];
  const lng = Number(poi?.lng ?? pair[0]);
  const lat = Number(poi?.lat ?? pair[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) return null;
  return {
    id:String(poi?.id ?? '').trim(),
    parentId:String(poi?.parentId ?? poi?.parent_id ?? poi?.parent?.id ?? '').trim(),
    name:String(poi?.name ?? '').trim(), type:String(poi?.type ?? '').trim(), lng, lat
  };
}
const sportsSite = /体育场|体育馆|体育中心|体育公园|运动公园|全民健身|公共健身|健身广场|健身步道|跑道|田径|游泳|网球|篮球|足球|羽毛球|乒乓球|排球|棒球|橄榄球|运动场/u;
const ancillary = /体育用品|运动用品|器材|服饰|商店|专卖|超市|便利店|餐厅|咖啡|酒吧|彩票|体育彩票|停车|充电|售票|票务|物业|管理中心|办公|服务台|出入口|酒店|宾馆/u;
const transportFacility = /地铁站|公交站|交通设施|出入口/u;
const unrelated = /宠物|动物医院|兽医|牙科|口腔|眼科|眼镜|药店|药房|大药房|医疗器械|康复器材|整形|医美|养老院|护理院/u;
const massage = /足浴|足疗|足道|足部保健|足按|洗脚|修脚|SPA(?!CE)|水疗|养生|盲人推拿|小儿推拿|推拿|按摩|洗浴|沐浴|桑拿|汗蒸|采耳|艾灸/u;
const namedMassageService = /足浴|足疗|足道|足部保健|足按|洗脚|修脚|盲人推拿|小儿推拿|推拿|按摩|采耳|艾灸/u;
const inactive = /暂停营业|暂停开放|暂停对外开放|停业|已关闭|关闭|装修中/u;
const healthFacility = /停车场|停车库|停车位|停车楼|门卫室|配电房|设备间/u;
const strongProfessional = /运动康复|运动医学|物理治疗|康复医院|康复医学/u;
const specialty = /运动医学|运动损伤|运动康复|康复医院|康复医学|物理治疗|骨科|骨伤|医院.{0,12}康复/u;
const specialtyType = /运动医学|运动损伤|运动康复|康复医院|康复医学|物理治疗|骨科|骨伤/u;
const generalHospital = /综合医院|人民医院|中心医院|附属医院|东方医院|中山医院|华山医院|瑞金医院|第六人民医院/u;
const generalExcluded = /足浴|推拿|按摩|宠物|口腔|牙科|眼科/u;
function sportsDecision(poi) {
  if (inactive.test(compact(poi.name))) return ['other_excluded','标注暂停营业或装修中'];
  const name = compact(poi.name), type = compact(poi.type), text = name + '|' + type;
  if (ancillary.test(text) || ((transportFacility.test(type) || /诊所|门诊|医院|药房/u.test(text)) && !sportsSite.test(name))) return ['other_excluded','非运动场地或附属设施'];
  if (sportsSite.test(text)) return ['valid_sports','识别为运动场地'];
  return ['other_excluded','缺少明确运动场地信号'];
}
function rehabDecision(poi) {
  const name = compact(poi.name), type = compact(poi.type), text = name + '|' + type;
  if (inactive.test(name)) return ['other_excluded','标注暂停营业或装修中'];
  if (/宠物|动物医院|兽医|康复器材|医疗器械|器材专卖|专卖/u.test(text)) return ['other_excluded','非目标医疗或附属设施'];
  if (healthFacility.test(name)) return ['other_excluded','医院或机构附属设施，不计为服务点'];
  const namedSpecialty = specialty.test(name) || specialtyType.test(type);
  if (namedSpecialty && (namedMassageService.test(name) || namedMassageService.test(type))) return ['other_excluded','专业名称与足浴推拿等词冲突，待人工复核'];
  const conflict = strongProfessional.test(name) && !massage.test(name) && /洗浴|休闲|娱乐/u.test(type);
  if (!specialty.test(name) && !specialtyType.test(type) && (generalHospital.test(name) || /综合医院/u.test(type)) && !generalExcluded.test(name)) return ['general_hospital','综合医院待核查线索',false];
  if (conflict) return ['valid_rehab','名称强规则校正平台大类交叉污染',true];
  if (unrelated.test(text)) return ['other_excluded','非目标医疗或附属设施'];
  if (massage.test(text)) return ['noise_massage','足浴推拿等非专业康复服务'];
  if (namedSpecialty || /^(骨科|康复医学科?)$/u.test(name)) return ['valid_rehab','运动损伤相关医疗专业线索',false];
  return ['other_excluded','缺少明确目标医疗专业信号'];
}
export function classifySportsPoi(poi) { return sportsDecision(poi)[0]; }
export function classifyRehabPoi(poi) { return rehabDecision(poi)[0]; }
function unique(rows, counts, visit, { dedupeParent = true } = {}) {
  const ids = new Set(), parents = new Set(), places = new Set();
  for (const raw of rows) {
    const p = normalize(raw);
    if (!p) { counts.invalid++; continue; }
    const key = [compact(p.name).toLowerCase(),p.lng.toFixed(6),p.lat.toFixed(6)].join('|');
    const repeated = (p.id && ids.has(p.id)) || (dedupeParent && p.parentId && parents.has(p.parentId)) || places.has(key);
    if (p.id) ids.add(p.id); places.add(key);
    if (p.parentId) parents.add(p.parentId);
    if (repeated) { counts.duplicates++; continue; }
    visit(p);
  }
}
export function cleanDataset(rawSports=[], rawRehab=[]) {
  const sports=[], validRehab=[], generalHospitals=[], noiseMassage=[], otherExcluded=[];
  const stats = rows => ({ raw:rows.length, duplicates:0, invalid:0 });
  const audit = { sports:{...stats(rawSports),excluded:0}, rehab:stats(rawRehab), noiseReasons:[], sportsExclusions:[], typeTagConflicts:[], manualReview:[] };
  unique(rawSports,audit.sports,p => { const [label,reason]=sportsDecision(p); if(label==='valid_sports') sports.push(p); else { audit.sports.excluded++; audit.sportsExclusions.push({id:p.id,name:p.name,reason}); } });
  // Keep same-parent hospitals and named departments as separate POI records. Only exact IDs or exact name/coordinate copies collapse.
  unique(rawRehab,audit.rehab,p => { const [label,reason,conflict]=rehabDecision(p); if(label==='valid_rehab') { validRehab.push({...p,...(conflict?{typeTagConflict:true}:{})}); if(conflict) audit.typeTagConflicts.push({id:p.id,name:p.name,type:p.type,typeTagConflict:true}); } else if(label==='general_hospital') generalHospitals.push(p); else if(label==='noise_massage') { noiseMassage.push({...p,reason}); audit.noiseReasons.push({id:p.id,name:p.name,reason}); } else { otherExcluded.push({...p,reason}); if(reason.includes('待人工复核')) audit.manualReview.push({id:p.id,name:p.name,type:p.type,reason}); } },{dedupeParent:false});
  audit.sports.accepted=sports.length;
  Object.assign(audit.rehab,{accepted:validRehab.length,generalHospital:generalHospitals.length,noise:noiseMassage.length,otherExcluded:otherExcluded.length,unique:validRehab.length+generalHospitals.length+noiseMassage.length+otherExcluded.length});
  audit.duplicates=audit.sports.duplicates+audit.rehab.duplicates;
  audit.noiseRatio=audit.rehab.unique?noiseMassage.length/audit.rehab.unique:0;
  return {sports,validRehab,generalHospitals,noiseMassage,otherExcluded,audit};
}

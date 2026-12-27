import { cleanDataset } from './cleaner.mjs';
import { analyzeZones, attachSyntheticRoutes } from './analyzer.mjs';
const sites=[
 ['yangpu','杨浦 · 五角场','江湾体育场与高校运动带',121.5130,31.3070,2.6],
 ['xuhui','徐汇 · 体育公园','徐家汇体育公园与周边社区',121.4385,31.1834,2.3],
 ['qiantan','浦东 · 前滩','前滩至三林滨江运动带',121.4905,31.1465,2.6],
 ['songjiang','松江 · 大学城','高校聚集区与公共球场',121.2210,31.0700,2.5],
 ['jingan','静安 · 南京西路','市中心成熟医疗服务片区',121.4550,31.2305,2.2],
 ['zhangjiang','浦东 · 张江','张江至唐镇园区运动带',121.6120,31.2070,3.0],
];
export const zones=sites.map(([id,name,description,lng,lat,radiusKm])=>({id,name,description,center:{lng,lat},radiusKm}));
export function buildDataset(metadata,rawSports,rawRehab){const cleaned=cleanDataset(rawSports,rawRehab);const analysis=analyzeZones(zones,cleaned.sports,cleaned.validRehab,cleaned.noiseMassage,cleaned.generalHospitals);if(metadata?.dataSource==='synthetic_demo')attachSyntheticRoutes(analysis);return {...metadata,zones,...cleaned,analysis};}
export function encodeDataset(data){const json=JSON.stringify(data,null,2)+'\n';const js='window.SHANGHAI_POI = '+JSON.stringify(data).replaceAll('<','\\u003c')+';\n';return {json,js};}

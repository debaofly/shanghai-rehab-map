import { buildLocalSpatialReport, buildSpatialAiPrompt, simulateNewRehabSites } from './analyzer.mjs';

const zoneId = {type:'string',minLength:1,description:'list_priority_gaps 返回的片区 id，如 zhangjiang'};
const coordinate = (limit) => ({type:'number',minimum:-limit,maximum:limit});
const points = {
  type:'array', maxItems:3, uniqueItems:true,
  description:'0 至 3 个 GCJ-02 [经度,纬度]。空数组只获取建议点，不自动试放。',
  items:{type:'array',minItems:2,maxItems:2,items:coordinate(180),prefixItems:[coordinate(180),coordinate(90)]}
};
const schema = (properties,required=[]) => ({type:'object',properties,required,additionalProperties:false});

// MCP tools/list and OpenAI Chat Completions use different envelopes.
export const SPATIAL_MCP_TOOLS = [
  {name:'list_priority_gaps',description:'按数据集优先级列出片区，红区在前。可按等级筛选。',
    inputSchema:schema({
      level:{type:'string',enum:['red_gap','amber_watch','green_balanced'],description:'省略时返回所有等级'},
      limit:{type:'integer',minimum:1,maximum:12,default:12,description:'最多返回的片区数'}
    })},
  {name:'analyze_zone_gap',description:'读取片区基线、路径与医院线索，返回本地研报和追问提示词。',
    inputSchema:schema({zoneId},['zoneId'])},
  {name:'simulate_rehab_placement',description:'只读试算康复补位，比较覆盖、距离和分级，返回下一建议点。不会查询新路网。',
    inputSchema:schema({zoneId,points},['zoneId','points'])}
];
export const SPATIAL_AGENT_TOOLS = SPATIAL_MCP_TOOLS.map(({name,description,inputSchema}) =>
  ({type:'function',function:{name,description,parameters:inputSchema}}));

export function executeSpatialTool(name, args, dataset) {
  const tool = SPATIAL_MCP_TOOLS.find(t=>t.name===name);
  if (!tool) throw new RangeError('未知空间工具');
  if (typeof args === 'string') args = JSON.parse(args);
  const {properties,required} = tool.inputSchema;
  if (!args || typeof args!=='object' || Array.isArray(args) ||
      Object.keys(args).some(k=>!Object.hasOwn(properties,k)) || required.some(k=>!Object.hasOwn(args,k)))
    throw new TypeError('请按工具 Schema 提供参数');
  const zones = dataset?.analysis?.zones;
  if (!Array.isArray(zones)) throw new TypeError('缺少片区分析数据');
  const meta = {dataSource:dataset.dataSource,fetchedAt:dataset.fetchedAt ?? null};
  if (name==='list_priority_gaps') {
    const {level,limit=12} = args;
    if (level!==undefined && !properties.level.enum.includes(level)) throw new RangeError('未知等级');
    if (!Number.isInteger(limit) || limit<1 || limit>12) throw new RangeError('limit 应为 1 至 12 的整数');
    return {...meta,zones:zones.filter(z=>!level || z.level===level).slice(0,limit).map(
      ({id,name,level,sportsCount,rehabCount,medianNearestRehabKm,uncovered3kmRatio}) =>
        ({id,name,level,sportsCount,rehabCount,medianNearestRehabKm,uncovered3kmRatio}))};
  }
  const z = zones.find(item=>item.id===args.zoneId);
  if (!z || typeof args.zoneId!=='string' || !args.zoneId) throw new RangeError('未知片区');
  let simulation = null;
  if (name==='simulate_rehab_placement') {
    if (!Array.isArray(args.points)) throw new TypeError('points 必须为数组');
    if (new Set(args.points.map(p=>JSON.stringify(p))).size!==args.points.length)
      throw new RangeError('拟建点不可重复');
    simulation = simulateNewRehabSites(z,dataset.sports,dataset.validRehab,args.points);
  }
  return {...meta,zoneId:z.id,zoneName:z.name,
    ...(simulation ?? {zone:structuredClone(z)}),
    report:buildLocalSpatialReport(z,simulation,meta),prompt:buildSpatialAiPrompt(z,simulation,meta)};
}

// Bind this adapter to the host's tools/call handler. No transport or credentials here.
export function callSpatialMcpTool({name,arguments:args={}}, dataset) {
  try {
    const result = executeSpatialTool(name,args,dataset);
    return {content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result};
  } catch {
    return {isError:true,content:[{type:'text',text:'空间分析失败，请检查工具名、片区、参数与数据集。'}]};
  }
}

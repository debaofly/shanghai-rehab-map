import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { cleanDataset, classifyRehabPoi, classifySportsPoi } from '../src/cleaner.mjs';
import {
  analyzeZones,
  buildLocalSpatialReport,
  buildSpatialAiPrompt,
  haversineKm,
  simulateNewRehabSites,
} from '../src/analyzer.mjs';
import { encodeDataset } from '../src/project.mjs';
import {
  SPATIAL_AGENT_TOOLS,
  SPATIAL_MCP_TOOLS,
  callSpatialMcpTool,
  executeSpatialTool,
} from '../src/agent_tools.mjs';
import { renderPage } from './ui_fixture.mjs';
import { scanForSecrets } from './static_scan.mjs';

const root = new URL('../', import.meta.url);
const demo = JSON.parse(readFileSync(new URL('web/data/demo_synthetic.json', root), 'utf8'));
const demoScript = readFileSync(new URL('web/data/demo_synthetic.js', root), 'utf8');
const html = readFileSync(new URL('web/index.html', root), 'utf8');
const labels = {
  red_gap: '优先补位红区',
  amber_watch: '待核查过渡区',
  green_balanced: '已成圈对照区',
};

let passed = 0;
let total = 0;

function test(name, fn) {
  total++;
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed++;
      console.log('PASS', String(passed).padStart(2, '0'), name);
    })
    .catch((e) => {
      console.error('FAIL', name, e.stack);
      process.exitCode = 1;
    });
}

await test('合成快照结构与 JS/JSON 同步校验', () => {
  assert.equal(demo.dataSource, 'synthetic_demo');
  assert.equal(demo.zones.length, 6);
  assert.equal(demo.analysis.zones.length, 6);
  assert.deepEqual(
    {
      sportsCount: demo.analysis.summary.sportsCount,
      rehabCount: demo.analysis.summary.rehabCount,
      noiseCount: demo.analysis.summary.noiseCount,
      generalHospitalCount: demo.analysis.summary.generalHospitalCount,
      redCount: demo.analysis.summary.redCount,
      amberCount: demo.analysis.summary.amberCount,
      greenCount: demo.analysis.summary.greenCount,
      uncovered3kmCount: demo.analysis.summary.uncovered3kmCount,
    },
    {
      sportsCount: 54,
      rehabCount: 14,
      noiseCount: 58,
      generalHospitalCount: 6,
      redCount: 2,
      amberCount: 2,
      greenCount: 2,
      uncovered3kmCount: 18,
    },
  );
  assert.equal(encodeDataset(demo).js.trim(), demoScript.trim());
});

await test('POI 清洗分类、去重与审计规则（纯合成用例）', () => {
  const hospital = {
    name: '合成综合医院(东院)',
    type: '医疗保健服务;综合医院;三级甲等医院',
  };
  assert.equal(classifyRehabPoi(hospital), 'general_hospital');
  assert.equal(classifyRehabPoi({ ...hospital, name: hospital.name + '康复医学科' }), 'valid_rehab');
  assert.equal(classifyRehabPoi({ ...hospital, name: '宠物综合医院' }), 'other_excluded');

  const statuses = ['暂停营业', '暂停开放', '停业', '已关闭', '装修 中', '营业中'];
  const activeCheck = cleanDataset(
    statuses.map((s, i) => ({ id: 'sp-' + i, name: '篮球场（' + s + '）', lng: 121.5, lat: 31.2 })),
    [],
  );
  assert.deepEqual(activeCheck.sports.map((p) => p.name), ['篮球场（营业中）']);
  assert.deepEqual(activeCheck.audit.sportsExclusions.map((p) => p.reason), Array(5).fill('标注暂停营业或装修中'));
  assert.equal(classifySportsPoi({ name: '羽毛球馆（地铁站店）', type: '体育场馆' }), 'valid_sports');

  const sportsDedupe = cleanDataset(
    [
      { id: 'c1', parentId: 'vp', name: '体育中心一号场', lng: 121.5, lat: 31.2 },
      { id: 'c2', parentId: 'vp', name: '体育中心二号场', lng: 121.5001, lat: 31.2001 },
    ],
    [],
  );
  assert.equal(sportsDedupe.sports.length, 1);
  assert.equal(sportsDedupe.audit.sports.duplicates, 1);

  const hospitalPool = cleanDataset(
    [],
    [
      { id: 'h-main', parentId: 'hp', name: '合成人民医院', type: '医疗保健服务;综合医院', lng: 121.5, lat: 31.2 },
      { id: 'h-dept', parentId: 'hp', name: '合成人民医院康复医学科', type: '医疗保健服务;专科', lng: 121.501, lat: 31.2 },
      { id: 'h-park', parentId: 'hp', name: '合成人民医院停车场', type: '交通设施;停车场', lng: 121.502, lat: 31.2 },
      { id: 'conflict', name: '运动康复中心', type: '洗浴;休闲', lng: 121.51, lat: 31.2 },
      { id: 'manual', name: '运动康复足疗馆', type: '休闲娱乐', lng: 121.52, lat: 31.2 },
    ],
  );
  assert.equal(hospitalPool.generalHospitals.length, 1);
  assert.equal(hospitalPool.validRehab.length, 2);
  assert.equal(hospitalPool.otherExcluded.length, 2);
  assert.equal(hospitalPool.audit.typeTagConflicts.length, 1);
  assert.equal(hospitalPool.audit.manualReview.length, 1);
});

await test('空间分级边界与离散补位反例', () => {
  const center = { lng: 121.5, lat: 31.2 };
  const kmLng = 6371.0088 * Math.PI / 180 * Math.cos(center.lat * Math.PI / 180);
  const at = (x) => ({ lng: center.lng + x / kmLng, lat: center.lat });

  // 双峰质心反例：离散推荐点应直接命中一侧高峰，新增覆盖 6 座。
  const bimodalZone = { id: 'bimodal', name: '双峰', center, radiusKm: 3.2 };
  const bimodalVenues = [...Array(6)].map(() => at(-3.1)).concat([...Array(6)].map(() => at(3.1)));
  const bimodal = simulateNewRehabSites(bimodalZone, bimodalVenues, [at(20)]);
  assert.equal(bimodal.recommendationGain, 6);
  const bimodalPlaced = simulateNewRehabSites(bimodalZone, bimodalVenues, [at(20)], [bimodal.recommendedPoint]);
  assert.equal(bimodalPlaced.newlyCovered3kmCount, 6);

  // 绿区 20% 未覆盖阈值：5/11 > 20% 降为待核查过渡区。
  const ratioZone = { id: 'ratio', name: '比例边界', center, radiusKm: 3.2 };
  const ratioVenues = [...Array(6)].map(() => at(0)).concat([...Array(5)].map(() => at(3.1)));
  assert.equal(analyzeZones([ratioZone], ratioVenues, [at(0), at(0.05), at(-0.05)]).zones[0].level, 'amber_watch');

  // 圈外近邻不单独判红。
  const edgeZone = { id: 'edge', name: '圈外近邻', center, radiusKm: 2.2 };
  const edgeReport = analyzeZones(
    [edgeZone],
    Array.from({ length: 6 }, () => at(2.0)),
    [at(2.24), at(2.25), at(2.26)],
  ).zones[0];
  assert.equal(edgeReport.rehabCount, 0);
  assert.equal(edgeReport.uncovered3kmCount, 0);
  assert.equal(edgeReport.level, 'amber_watch');

  // 同址重复试放不升色且有效新增点数为 0。
  const sameSiteZone = { id: 'same-site', name: '同址场景', center, radiusKm: 3 };
  const existing = [at(0), at(0.1)];
  const dup = simulateNewRehabSites(
    sameSiteZone,
    Array.from({ length: 6 }, () => at(0)),
    existing,
    [[existing[0].lng, existing[0].lat]],
  );
  assert.equal(dup.recommendedPoint, null);
  assert.equal(dup.duplicateExistingSiteCount, 1);
  assert.equal(dup.pointCount, 0);
  assert.equal(dup.after.rehabCount, 2);
  assert.equal(dup.after.level, 'amber_watch');
});

await test('合成全片区距离与路径独立复算', () => {
  const recomputed = analyzeZones(
    demo.zones,
    demo.sports,
    demo.validRehab,
    demo.noiseMassage,
    demo.generalHospitals,
  );
  for (const z of demo.analysis.zones) {
    const ref = recomputed.zones.find((item) => item.id === z.id);
    assert.ok(ref, z.id);
    for (const k of [
      'level',
      'sportsCount',
      'rehabCount',
      'noiseCount',
      'generalHospitalCount',
      'medianNearestRehabKm',
      'maxNearestRehabKm',
      'uncovered3kmCount',
      'uncovered3kmRatio',
    ]) {
      assert.equal(z[k], ref[k], z.id + '.' + k);
    }
    if (z.farthestPair) {
      const a = demo.sports[z.farthestPair.sportsIndex];
      const b = demo.validRehab[z.farthestPair.rehabIndex];
      assert.equal(z.farthestPair.distanceKm, haversineKm(a.lat, a.lng, b.lat, b.lng));
      assert.equal(z.farthestPair.route?.source, 'synthetic_demo');
    }
  }
});

await test('合成红区多点试放推演与入参校验', () => {
  const reds = demo.analysis.zones.filter((z) => z.level === 'red_gap');
  assert.equal(reds.length, 2);
  assert.deepEqual(reds.map((z) => z.id).sort(), ['songjiang', 'zhangjiang']);

  for (const zone of reds) {
    const first = simulateNewRehabSites(zone, demo.sports, demo.validRehab);
    assert.ok(first.recommendedPoint && first.recommendedPoint.every(Number.isFinite));
    assert.deepEqual(
      simulateNewRehabSites(zone, demo.sports, demo.validRehab).recommendedPoint,
      first.recommendedPoint,
    );
    const placed = simulateNewRehabSites(zone, demo.sports, demo.validRehab, [first.recommendedPoint]);
    assert.ok(placed.newlyCovered3kmCount > 0);
    assert.ok(placed.after.medianNearestRehabKm <= placed.before.medianNearestRehabKm);
    assert.ok(placed.after.maxNearestRehabKm <= placed.before.maxNearestRehabKm);
    assert.ok(placed.after.uncovered3kmCount < placed.before.uncovered3kmCount);

    const independent = analyzeZones(
      [zone],
      demo.sports,
      demo.validRehab.concat([{ lng: first.recommendedPoint[0], lat: first.recommendedPoint[1] }]),
    ).zones[0];
    for (const k of Object.keys(placed.after)) {
      assert.equal(placed.after[k], independent[k], zone.id + '.' + k);
    }

    const p = first.recommendedPoint;
    assert.throws(() => simulateNewRehabSites(zone, demo.sports, demo.validRehab, [p, p, p, p]), RangeError);
    assert.throws(() => simulateNewRehabSites(zone, demo.sports, demo.validRehab, [[181, 31]]), RangeError);
    assert.throws(() => simulateNewRehabSites(zone, demo.sports, demo.validRehab, [[121, -91]]), RangeError);
  }
});

await test('合成样例页面渲染、交互与 XSS 转义', () => {
  const red = demo.analysis.zones.find((z) => z.level === 'red_gap');
  const first = simulateNewRehabSites(red, demo.sports, demo.validRehab);
  const placed = simulateNewRehabSites(red, demo.sports, demo.validRehab, [first.recommendedPoint]);
  const mockHtml = html.replace('init(); details();', 'window.openMockMap=openMap; init(); details();');

  assert.match(html, /id="sourceLabel">合成演示数据/);
  for (const width of [360, 900]) {
    const ui = renderPage(mockHtml, demoScript, width, 510);
    const { get } = ui;
    const click = (id) => get(id).onclick();
    assert.equal(get('source').classList.values.has('live'), false);
    assert.doesNotMatch(get('sourceLabel').textContent, /高德开放平台检索样本/);
    assert.doesNotMatch(get('plane').innerHTML, /NaN|Infinity|undefined/);
    assert.ok(get('routeDetail').textContent.includes('演示路径'));
    assert.ok(get('hospitalDetail').textContent.includes('综合医院'));

    get('locate').onchange({ target: { value: red.id } });
    const diagBefore = get('diagnosis').textContent;
    get('noiseMassage').checked = true;
    get('noiseMassage').onchange();
    assert.equal(get('diagnosis').textContent, diagBefore);
    assert.match(get('plane').innerHTML, /#d97706/);

    get('generalHospitals').checked = true;
    get('generalHospitals').onchange();
    assert.equal(get('diagnosis').textContent, diagBefore);
    assert.match(get('plane').innerHTML, /#087d91/);

    click('suggestSite');
    assert.match(get('plane').innerHTML, /拟建 #1/);
    assert.equal(get('simMedian').textContent, placed.before.medianNearestRehabKm.toFixed(2) + ' km → ' + placed.after.medianNearestRehabKm.toFixed(2) + ' km');
    assert.equal(get('simMax').textContent, placed.before.maxNearestRehabKm.toFixed(2) + ' km → ' + placed.after.maxNearestRehabKm.toFixed(2) + ' km');
    assert.equal(get('simRate').textContent, Math.round(placed.before.uncovered3kmRatio * 100) + '% → ' + Math.round(placed.after.uncovered3kmRatio * 100) + '%');
    assert.equal(get('simLevel').textContent, labels[placed.before.level] + ' → ' + labels[placed.after.level]);

    click('clearSites');
    assert.ok(get('simResult').hidden);
    assert.doesNotMatch(get('plane').innerHTML, /拟建 #/);

    ui.window.openMockMap();
    ui.map().events.error();
    ui.map().events.complete();
    assert.equal(get('offline').attributes['aria-pressed'], 'true');
    assert.match(get('notice').textContent, /加载失败/);
  }

  const odd = structuredClone(demo);
  odd.analysis.zones.find((z) => z.level === 'red_gap').name = '<名称 & "引号">';
  odd.audit.noiseReasons[0].name = '<名称 & "引号">';
  const xss = renderPage(html, demoScript, 900, 510, odd);
  xss.get('generateReport').onclick();
  for (const id of ['localReport', 'reds', 'brief', 'noiseList', 'plane']) {
    assert.doesNotMatch(xss.get(id).innerHTML, /<名称/);
    assert.match(xss.get(id).innerHTML, /&lt;名称 &amp; &quot;引号&quot;&gt;/);
  }
});

await test('合成样例本地研报、Prompt 脱敏与外部模型降级', async () => {
  const red = demo.analysis.zones.find((z) => z.level === 'red_gap');
  const first = simulateNewRehabSites(red, demo.sports, demo.validRehab);
  const placed = simulateNewRehabSites(red, demo.sports, demo.validRehab, [first.recommendedPoint]);
  const prompt = buildSpatialAiPrompt(red, placed, demo);
  const report = buildLocalSpatialReport(red, placed, demo);

  assert.match(report, /合成演示样本/);
  assert.doesNotMatch(prompt, /高德开放平台实测样本|真实路径耗时|"lng"|"lat"|farthestPair/);
  assert.ok(report.includes('新增覆盖 ' + placed.newlyCovered3kmCount + ' 座'));

  let response;
  let timeout;
  const store = new Map();
  const ui = renderPage(html, demoScript, 900, 510, undefined, {
    store,
    fetch: () => response(),
    setTimeout: (fn, delay) => {
      if (delay === 30000) timeout = fn;
      return 1;
    },
  });
  const { get } = ui;
  const click = (id) => get(id).onclick();
  get('modelDialog').showModal();
  get('baseUrl').value = 'https://example.invalid/v1/';
  get('modelName').value = 'fixture-model';
  get('modelKey').value = 'fixture-only';
  await get('modelForm').onsubmit({ preventDefault() {} });
  assert.equal(store.size, 1);

  click('suggestSite');
  for (const [fail, message] of [
    [() => ({ ok: false, status: 401 }), /鉴权/],
    [() => ({ ok: false, status: 429 }), /限流/],
    [() => { throw new Error('fixture-only'); }, /网络/],
    [() => ({ ok: true, json: async () => ({ choices: [{ message: { content: ' ' } }] }) }), /完整研报/],
    [() => { timeout(); throw new Error(); }, /超时/],
  ]) {
    response = fail;
    await click('generateReport');
    assert.match(get('reportStatus').textContent, message);
    assert.match(get('reportStatus').textContent, /自动降级/);
    assert.doesNotMatch(get('reportStatus').textContent, /fixture/);
    assert.ok(get('modelReport').hidden);
    await click('copyReport');
    assert.equal(ui.copied(), '本地核算\n' + report);
    get('reportDialog').close();
  }
});

await test('Spatial Agent Toolset（MCP / Function Calling）合成样例闭环', () => {
  const [list, analyze, simulate] = ['list_priority_gaps', 'analyze_zone_gap', 'simulate_rehab_placement'];
  assert.deepEqual(SPATIAL_MCP_TOOLS.map((t) => t.name), [list, analyze, simulate]);
  assert.equal(SPATIAL_AGENT_TOOLS.length, 3);
  for (const [i, tool] of SPATIAL_AGENT_TOOLS.entries()) {
    const { name, description, inputSchema } = SPATIAL_MCP_TOOLS[i];
    assert.ok(description.length > 0);
    assert.deepEqual(tool, { type: 'function', function: { name, description, parameters: inputSchema } });
    assert.equal(inputSchema.additionalProperties, false);
  }

  const before = JSON.stringify(demo);
  const all = executeSpatialTool(list, {}, demo);
  assert.equal(all.dataSource, 'synthetic_demo');
  assert.equal(all.zones.length, 6);
  assert.equal(executeSpatialTool(list, { level: 'red_gap' }, demo).zones.length, 2);

  for (const z of demo.analysis.zones) {
    const base = executeSpatialTool(analyze, JSON.stringify({ zoneId: z.id }), demo);
    assert.deepEqual(base.zone, z);
    const sug = executeSpatialTool(simulate, { zoneId: z.id, points: [] }, demo);
    const pts = sug.recommendedPoint ? [sug.recommendedPoint] : [];
    const res = executeSpatialTool(simulate, { zoneId: z.id, points: pts }, demo);
    const ref = simulateNewRehabSites(z, demo.sports, demo.validRehab, pts);
    for (const k of Object.keys(ref)) assert.deepEqual(res[k], ref[k]);
    const mcp = callSpatialMcpTool({ name: simulate, arguments: { zoneId: z.id, points: pts } }, demo);
    assert.deepEqual(JSON.parse(mcp.content[0].text), res);
    assert.deepEqual(mcp.structuredContent, res);
  }

  for (const [name, args] of [
    ['unknown', {}],
    [list, { level: 'invalid' }],
    [analyze, { zoneId: 'missing' }],
    [simulate, { zoneId: 'zhangjiang', points: [[1, 2], [1, 2]] }],
    [simulate, { zoneId: 'zhangjiang', points: [[1, 91]] }],
  ]) {
    assert.throws(() => executeSpatialTool(name, args, demo));
    assert.equal(callSpatialMcpTool({ name, arguments: args }, demo).isError, true);
  }
  assert.equal(before, JSON.stringify(demo));
});

await test('零密钥静态安全扫描与开源文档存在性检查', () => {
  scanForSecrets(root);
  const licensePath = new URL('LICENSE', root);
  const changelogPath = new URL('CHANGELOG.md', root);
  assert.ok(existsSync(licensePath), '缺少根目录 LICENSE');
  assert.ok(existsSync(changelogPath), '缺少根目录 CHANGELOG.md');
  const licenseText = readFileSync(licensePath, 'utf8');
  const changelogText = readFileSync(changelogPath, 'utf8');
  assert.match(licenseText, /MIT License/);
  assert.match(changelogText, /\[1\.0\.0\]/);
  const hex32 = /(?<![a-f\d])[a-f\d]{32}(?![a-f\d])/i;
  const secretAssign = /\b(?:AMAP_(?:WEB|JS|REST)?_?KEY|AMAP_JS_SECURITY_CODE|securityJsCode|(?:\w+_)?API_?KEY|access_token|client_secret)["']?\s*[:=]\s*["'\x60]?[a-z\d_.-]{10,}/i;
  const tokenLike = /\bsk-[a-z\d_-]{16,}|\bBearer[ \t]+[a-z\d._-]{12,}/i;
  for (const [label, content] of [['LICENSE', licenseText], ['CHANGELOG.md', changelogText]]) {
    assert.doesNotMatch(content, hex32, label + ' 不应包含 32 位十六进制串');
    assert.doesNotMatch(content, secretAssign, label + ' 不应包含凭据赋值');
    assert.doesNotMatch(content, tokenLike, label + ' 不应包含令牌样串');
  }
});

await test('公开页合成数据边界与 OSS 治理文档校验', () => {
  const requiredDocs = [
    'CONTRIBUTING.md',
    'SECURITY.md',
    'MAINTAINERS.md',
    '.github/workflows/ci.yml',
    '.github/PULL_REQUEST_TEMPLATE.md',
    '.github/ISSUE_TEMPLATE/bug_report.md',
    '.github/ISSUE_TEMPLATE/feature_request.md',
    '.github/ISSUE_TEMPLATE/config.yml',
  ];
  const hex32 = /(?<![a-f\d])[a-f\d]{32}(?![a-f\d])/i;
  const secretAssign = /\b(?:AMAP_(?:WEB|JS|REST)?_?KEY|AMAP_JS_SECURITY_CODE|securityJsCode|(?:\w+_)?API_?KEY|access_token|client_secret)["']?\s*[:=]\s*["'\x60]?[a-z\d_.-]{10,}/i;
  const tokenLike = /\bsk-[a-z\d_-]{16,}|\bBearer[ \t]+[a-z\d._-]{12,}/i;
  for (const rel of requiredDocs) {
    const fileUrl = new URL(rel, root);
    assert.ok(existsSync(fileUrl), '缺少治理/CI 文件: ' + rel);
    const content = readFileSync(fileUrl, 'utf8');
    assert.ok(content.trim().length > 0, '文件为空: ' + rel);
    assert.doesNotMatch(content, hex32, rel + ' 不应包含 32 位十六进制串');
    assert.doesNotMatch(content, secretAssign, rel + ' 不应包含凭据赋值');
    assert.doesNotMatch(content, tokenLike, rel + ' 不应包含令牌样串');
  }

  const rootIndexUrl = new URL('index.html', root);
  if (existsSync(rootIndexUrl)) {
    assert.equal(existsSync(new URL('data/shanghai_real.json', root)), false, '公开根目录不应保留 data/shanghai_real.json');
    assert.equal(existsSync(new URL('data/shanghai_real.js', root)), false, '公开根目录不应保留 data/shanghai_real.js');
    const rootHtml = readFileSync(rootIndexUrl, 'utf8');
    const rootDemoScript = readFileSync(new URL('data/demo_synthetic.js', root), 'utf8');
    assert.doesNotMatch(rootHtml, /shanghai_real\.js/, '公开根目录 index.html 不应引用 shanghai_real.js');
    assert.match(rootHtml, /id="sourceLabel">合成演示数据/);
    const ui = renderPage(rootHtml, rootDemoScript, 900, 510);
    assert.equal(ui.get('source').classList.values.has('live'), false);
    assert.doesNotMatch(ui.get('sourceLabel').textContent, /高德开放平台检索样本/);
    assert.ok(ui.get('routeDetail').textContent.includes('演示路径'));
  }
});

console.log((process.exitCode ? 'FAIL' : 'PASS') + ' ' + passed + '/' + total + ' · Node.js 合成样例离线验收');

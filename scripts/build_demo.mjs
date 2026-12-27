import { writeFileSync } from 'node:fs';
import { zones, buildDataset, encodeDataset } from '../src/project.mjs';

// 每行依次为运动点数、噪声数、康复点相对于片区中心的东/北偏移（km）。
const layout = {
  zhangjiang: [12, 18, []],
  songjiang: [10, 14, [[2.28, 0.02]]],
  jingan: [7, 5, [[-1.2, 0.1], [0.1, 1.25], [1.35, -0.5], [-0.3, -1.15]]],
  xuhui: [9, 6, [[-1.3, 0.35], [0.6, 1.15], [1.24, -0.55], [-0.3, -1.4]]],
  yangpu: [9, 8, [[-0.8, 0.58], [1.32, -0.8]]],
  qiantan: [7, 7, [[-0.85, 0.5], [0.72, -0.4]]],
};
const venues = ['篮球场', '羽毛球馆', '足球场', '网球场', '体育公园', '公共健身广场',
  '田径跑道', '游泳馆', '体育馆', '乒乓球馆', '健身步道', '运动场'];
const care = ['运动康复诊所', '医院运动医学科', '康复医学中心', '物理治疗诊所'];
const hospitals = ['同济大学附属东方医院(南院)', '上海市中心医院', '第六人民医院'];
const noise = ['足浴', '盲人推拿', '足疗', '养生馆', 'SPA', '按摩店', '采耳', '艾灸美容', '小儿推拿', '洗浴'];
const sports = [], rehab = [];
function point(z, kind, i, name, x, y) {
  const { lat, lng } = z.center;
  return {
    id: 'demo-' + z.id + '-' + kind + '-' + i, name: '模拟 · ' + z.name.split(' · ')[1] + name + ' ' + (i + 1),
    lng: +(lng + x / (111.195 * Math.cos(lat * Math.PI / 180))).toFixed(6),
    lat: +(lat + y / 111.195).toFixed(6),
  };
}
for (const z of zones) {
  const [n, m, clinics] = layout[z.id];
  const taken = [...clinics];
  clinics.forEach(([x, y], i) => rehab.push(point(z, 'care', i, care[i], x, y)));
  rehab.push(point(z, 'hospital', 0, hospitals[z.id === 'zhangjiang' ? 0 : z.id === 'songjiang' ? 1 : 2], 0.35, -0.28));
  function place(count, kind, names, collection) {
    // 确定性排布，每次从候选网格中选与已放置点距离最远的位置。
    for (let i = 0; i < count; i++) {
      let best = -1, pos;
      for (let t = 1; t <= 480; t++) {
        const a = 2.39996323 * t + n;
        const r = z.radiusKm * 0.93 * Math.sqrt(t / 480);
        const x = r * Math.cos(a), y = r * Math.sin(a);
        if (kind === 'sport' && z.id === 'songjiang' && x > 0.18) continue;
        const d = Math.min(z.radiusKm - Math.hypot(x, y) + 0.46,
          ...taken.map(([u, v]) => Math.hypot(x - u, y - v)));
        if (d > best) { best = d; pos = [x, y]; }
      }
      taken.push(pos);
      collection.push(point(z, kind, i, names[i % names.length], ...pos));
    }
  }
  place(n, 'sport', venues, sports);
  place(m, 'noise', noise, rehab);
  sports.push(point(z, 'shop', 0, '体育用品店', 0.2, 0.1));
  rehab.push(point(z, 'other', 0, '口腔医院', -0.2, 0.1));
}
// 圈外的候选服务参与就近计算。加入两条重复记录，便于现场解释审计。
rehab.push(point(zones.find(z => z.id === 'zhangjiang'), 'care', 4, '骨科医院', -5.6, 0.6));
sports.push({ ...sports[0] });
rehab.push({ ...rehab[0], id: '' });
const data = buildDataset({
  dataSource: 'synthetic_demo',
  sourceNote: '合成演示数据（配置高德免费 Key 运行 node scripts/fetch_amap_poi.mjs 即可一键替换为上海真实高德 POI 数据）',
}, sports, rehab);
const { json, js } = encodeDataset(data);
writeFileSync(new URL('../web/data/demo_synthetic.json', import.meta.url), json);
writeFileSync(new URL('../web/data/demo_synthetic.js', import.meta.url), js);
console.table(data.analysis.zones.map(z => [z.name, z.level, z.sportsCount, z.rehabCount, z.noiseCount,
  z.medianNearestRehabKm.toFixed(2), z.uncovered3kmRatio]));

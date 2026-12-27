import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { parseWebKey, collectShanghai, attachLiveRoutes } from '../src/amap.mjs';
import { buildDataset, encodeDataset, zones } from '../src/project.mjs';

const file = path => new URL('../' + path, import.meta.url);

function readKey() {
  try {
    return parseWebKey(readFileSync(file('.env'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
}

function savePair({ json, js }) {
  const pending = new Set();
  try {
    for (const [ext, contents] of Object.entries({ json, js })) {
      const target = 'web/data/shanghai_real.' + ext;
      const temp = target + '.tmp';
      writeFileSync(file(temp), contents, { flag: 'wx', encoding: 'utf8' });
      pending.add(temp);
    }
    // 网页只读 JS，最后发布，避免页面读到半截脚本。
    for (const temp of pending) {
      renameSync(file(temp), file(temp.slice(0, -4)));
      pending.delete(temp);
    }
  } finally {
    for (const temp of pending) unlinkSync(file(temp));
  }
}

async function main() {
  const key = readKey();
  if (!key) {
    console.log([
      '尚未配置高德 Web 服务 Key，未发起请求。可直接双击 web/index.html 体验合成演示。',
      '1. 登录高德开放平台控制台，完成开发者注册并创建应用。',
      '2. 添加服务平台为「Web 服务」的 Key，确认有地点搜索权限和可用配额。',
      '3. 在项目根目录复制 .env.example 为 .env，填入 AMAP_WEB_KEY 后重新运行 node scripts/fetch_amap_poi.mjs。',
    ].join('\n'));
    return;
  }
  const raw = await collectShanghai(key, fetch, ms => new Promise(resolve => setTimeout(resolve, ms)),
    row => console.log(row.word + ' · ' + row.received + ' 条' + (row.possiblyTruncated ? '（达到页数上限）' : '')));
  const data = buildDataset({
    dataSource: 'amap_live', fetchedAt: new Date().toISOString(),
    sourceNote: '高德开放平台片区中心周边检索与方向规划 · 上海 ' + zones.length + ' 片区，非全量普查',
    queries: raw.queries, requests: raw.requests,
  }, raw.sports, raw.rehab);
  await attachLiveRoutes(data.analysis, data.sports, data.validRehab, key, fetch,
    ms => new Promise(resolve => setTimeout(resolve, ms)));
  if (!data.sports.length || (!data.validRehab.length && !data.noiseMassage.length && !data.generalHospitals.length)) {
    console.error('运动或服务样本为空，未生成新版本。请检查检索权限与返回结果。');
    process.exitCode = 1;
    return;
  }
  savePair(encodeDataset(data));
  console.log('已生成 web/data/shanghai_real.json 和 web/data/shanghai_real.js。请重新打开 web/index.html。');
  console.log('POI 检索请求 ' + raw.requests + ' 次。保留运动设施 ' + data.sports.length + '，康复候选 ' +
    data.validRehab.length + '，剔除足浴推拿 ' + data.noiseMassage.length + '。');
}

try {
  await main();
} catch (error) {
  // 不输出原始异常、响应正文或包含 Key 的 URL。
  console.error(error?.amapCode
    ? '高德服务返回错误码 ' + error.amapCode + '。请检查 Web 服务 Key、地点搜索权限、配额和访问限制。'
    : '更新未完成。请检查本地文件读写、临时文件、网络或高德服务状态，再重新运行。');
  process.exitCode = 1;
}

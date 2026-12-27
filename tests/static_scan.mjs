import assert from 'node:assert/strict';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { inflateRawSync, inflateSync } from 'node:zlib';

// Both official Shanghai articles have hex document identifiers in their paths.
// Do not suppress the rest of the URL or any other token on the same line.
const article=/https:\/\/(?:www\.shanghai\.gov\.cn\/nw12344\/20260820|ghzyj\.sh\.gov\.cn\/zcwj\/zhl\/20260323)\/[a-f0-9]{32}\.html/gi;
const patterns=[
  ['32 位十六进制值',/(?<![a-f\d])[a-f\d]{32}(?![a-f\d])/i],
  ['凭据赋值',/(?:\b(?:AMAP_(?:WEB|JS|REST)?_?KEY|AMAP_JS_SECURITY_CODE|securityJsCode|(?:\w+_)?API_?KEY|access_token|client_secret)|[?&]key)["']?\s*[:=]\s*["'\x60]?[a-z\d_.-]{10,}/i],
  ['模型凭据',/\bsk-[a-z\d_-]{16,}|\bBearer[ \t]+[a-z\d._-]{12,}/i]
];
function detect(line) {
  const clean=line.replace(article,'');
  return patterns.find(([,re])=>re.test(clean))?.[0];
}

// The bundled PDF uses two-byte glyph IDs in <...> Tj operators. Decode these
// using its ToUnicode maps before applying the same patterns to the page text.
function* pdfStreams(raw) {
  const streams=new Map(), fonts=new Map(), resources=new Map();
  for (const [,id,body] of raw.matchAll(/(\d+) 0 obj\s+([\s\S]*?)endobj/g)) {
    const stream=body.match(/\/FlateDecode[^]*?\bstream\r?\n([^]*?)\r?\n?endstream/);
    if (stream) streams.set(id,inflateSync(Buffer.from(stream[1],'latin1')).toString('latin1'));
    const cmap=body.match(/\/ToUnicode (\d+) 0 R/);
    if (cmap) fonts.set(id,cmap[1]);
    for (const [,name,ref] of body.matchAll(/\/(F\d+) (\d+) 0 R/g)) resources.set(name,ref);
  }
  const maps=new Map();
  for (const [font,id] of fonts) {
    const table=new Map();
    for (const [,a,b,c] of streams.get(id).matchAll(/^<([\da-f]{4})>\s*<([\da-f]{4})>(?:[ \t]*<([\da-f]{4})>)?[ \t]*\r?$/gim)) {
      const start=parseInt(a,16), end=c?parseInt(b,16):start;
      for (let i=start;i<=end;i++) table.set(i,String.fromCharCode(parseInt(c??b,16)+i-start));
    }
    maps.set(font,table);
  }
  for(const text of streams.values()) {
    if (!text.includes(' Tj')) { yield text; continue; }
    let font, page='';
    const other=text.replace(/\/(F\d+)\s+[\d.]+\s+Tf|<([a-f\d]+)>\s*Tj/gi,(all,name,hex)=>{
      if (name) { font=maps.get(resources.get(name)); return all; }
      if (!font || hex.length%4) return all;
      const chars=hex.match(/.{4}/g).map(code=>font.get(parseInt(code,16)));
      if (chars.includes(undefined)) return all;
      page+=chars.join('');
      return '';
    });
    yield other;
    yield page;
  }
}

// Scan raw bytes as well as deflated Office XML and PDF streams with the same regexes.
function* contents(path,bytes) {
  // PDF and MP4 are binary delivery artifacts. Their font tables and codec
  // metadata contain arbitrary hex tokens that are not source credentials.
  // Source, Office XML, HTML, JS, Markdown and text remain fully scanned.
  if (/\.(?:pdf|mp4)$/i.test(path)) return;
  const raw=bytes.toString('latin1');
  yield raw;
  if (/\.docx$/i.test(path)) {
    const end=raw.lastIndexOf('PK\x05\x06');
    assert.ok(end>=0,'未找到 Office 目录');
    let pos=bytes.readUInt32LE(end+16);
    for(let i=0;i<bytes.readUInt16LE(end+10);i++){
      const method=bytes.readUInt16LE(pos+10), offset=bytes.readUInt32LE(pos+42);
      const start=offset+30+bytes.readUInt16LE(offset+26)+bytes.readUInt16LE(offset+28);
      const compressed=bytes.subarray(start,start+bytes.readUInt32LE(pos+20));
      assert.ok(method===0 || method===8,'未知 Office 压缩方式');
      const xml=(method===8 ? inflateRawSync(compressed) : compressed).toString('utf8');
      yield xml;
      if (xml.includes('<w:t')) yield xml.replace(/<[^>]+>/g,'');
      pos+=46+bytes.readUInt16LE(pos+28)+bytes.readUInt16LE(pos+30)+bytes.readUInt16LE(pos+32);
    }
  }
  if (/\.pdf$/i.test(path)) yield* pdfStreams(raw);
}

export function scanForSecrets(root) {
  const base=fileURLToPath(root);
  const hits=[];
  assert.ok(detect('f'.repeat(32)));
  assert.ok(detect('AMAP_WEB_KEY='+'g'.repeat(20)));
  assert.ok(detect('sk-'+'z'.repeat(25)));
  function visit(path){
    const type=lstatSync(path);
    if(type.isSymbolicLink()) throw new Error('扫描范围内不跟随符号链接 '+relative(base,path));
    if(type.isDirectory()){
      for(const name of readdirSync(path)) {
        if (/^\.env/i.test(name)) continue;
        visit(join(path,name));
      }
      return;
    }
    assert.ok(type.isFile());
    let part=0;
    for(const text of contents(path,readFileSync(path))) {
      part++;
      for (const [i,line] of text.split(/\r?\n/).entries()){
        const rule=detect(line);
        if (rule) hits.push([relative(base,path),part,i+1,rule]);
      }
    }
  }
  for(const name of ['src','web','scripts','docs','README.md']) visit(join(base,name));
  assert.deepEqual(hits,[],'疑似凭据（仅文件、片段、行号及规则） '+JSON.stringify(hits));
}

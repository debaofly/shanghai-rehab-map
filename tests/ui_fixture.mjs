// 用轻量 DOM 和地图 SDK 替身执行内联代码。只验证事件与渲染指令，不宣称像素级或在线验收。
import { Script, createContext } from 'node:vm';
import { webcrypto } from 'node:crypto';

export function renderPage(html, script, width = 900, height = 510, override, options = {}) {
  class Element {
    constructor(id) {
      this.id = id;
      this.children = [];
      this.attributes = {};
      this.value = this.innerHTML = this.textContent = '';
      this.style = {};
      this.dataset = {};
      this.hidden = false;
      this.classList = {
        values: new Set(),
        add: value => this.classList.values.add(value),
        toggle: (value, yes) => yes ? this.classList.values.add(value) : this.classList.values.delete(value),
      };
      this.clientWidth = width;
      this.clientHeight = height;
      this.offsetWidth = 160;
      this.offsetHeight = 45;
    }
    getBoundingClientRect() { return { left:0, top:0 }; }
    setAttribute(k,v) { this.attributes[k] = String(v); }
    add(child) { this.children.push(child); }
    append(child) { this.children.push(child); }
    showModal() { this.open = true; }
    close() { this.open = false; this.onclose?.(); }
    reset() {
      if (this.id==='modelForm') for (const id of ['baseUrl','modelName','modelKey']) get(id).value='';
    }
    select() { this.selected = true; }
    remove() {}
    setPointerCapture() {}
  }
  const elements = new Map(Array.from(html.matchAll(/\sid="([^"]+)"/g), m => [m[1],new Element(m[1])]));
  const get = id => {
    if (!elements.has(id)) throw new Error('缺少 DOM 元素 ' + id);
    return elements.get(id);
  };
  const ranks = [];
  const document = {
    getElementById: get, head: new Element('head'), createElement: tag => new Element(tag),
    querySelectorAll: selector => {
      if (selector !== '.rank-line') return [];
      if (!ranks.length) for (const id of ['reds','greens']) {
        for (const match of get(id).innerHTML.matchAll(/data-id="([^"]+)"/g)) {
          const line = new Element('button');
          line.dataset.id = match[1]; ranks.push(line);
        }
      }
      return ranks;
    },
  };
  class Overlay {
    constructor(options) { this.options = options; this.events = {}; }
    on(event, handler) { this.events[event] = handler; }
    add(items) { this.items = items; }
    remove() { this.items = []; }
    close() {}
    open() {}
    setContent(content) { this.content = content; }
    addControl() {}
    setFitView(items) { this.fitted = items; }
    destroy() {}
  }
  let instance, copied;
  const events = {}, store = options.store ?? new Map();
  const navigator = {clipboard:{writeText:async text=>{copied=text;}}};
  const window = {
    addEventListener(name,fn) { events[name]=fn; },
    sessionStorage:{
      removeItem:k=>store.delete(k),setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)??null
    },
    AMap: {
      Map: class extends Overlay {
        constructor() { super(); instance = this; }
        setFitView(items,instant,[top,right,bottom,left]) {
          this.fitted = items;
          const circles=items.map(i=>i.options).filter(o=>o.center);
          if (!circles.length) return;
          const edge=(axis,km,sign)=>circles.map(o=>o.center[axis]*km+sign*o.radius/1000);
          const west=Math.min(...edge(0,95,-1)), east=Math.max(...edge(0,95,1));
          const south=Math.min(...edge(1,111,-1)), north=Math.max(...edge(1,111,1));
          const scale=Math.min((width-left-right)/(east-west),(height-top-bottom)/(north-south));
          this.lngLatToContainer=([lng,lat])=>({
            x:(width+left-right)/2+(lng*95-(west+east)/2)*scale,
            y:(height+top-bottom)/2+((north+south)/2-lat*111)*scale
          });
        }
      },
      Circle: class extends Overlay {}, Text: class extends Overlay {}, Marker: class extends Overlay {}, Polyline: class extends Overlay {},
      InfoWindow: Overlay, Scale: Overlay, Pixel: Overlay, plugin: (_, callback) => callback(),
    },
  };
  const context = createContext({
    window, document, navigator, ResizeObserver: class { observe() {} }, Option: class {},
    crypto:webcrypto, TextEncoder, TextDecoder, URL, AbortController,
    fetch:options.fetch ?? (()=>{throw new Error('离线测试禁止联网');}),
    requestAnimationFrame: callback => callback(), setTimeout: options.setTimeout ?? (() => 1), clearTimeout() {},
  });
  const execute = source => new Script(source).runInContext(context, { timeout: 5000 });
  execute(script);
  for (const [,body] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    if (override && window.demoFallback) {
      window.SHANGHAI_POI = structuredClone(override);
      window.demoFallback = structuredClone(override);
    }
    execute(body);
  }
  return { get, ranks, document, window, navigator, events, store, copied:()=>copied, map: () => instance };
}

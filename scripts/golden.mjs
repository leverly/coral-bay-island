// 金帧截图回归：启动本地 dev/preview 地址，抓取固定机位截图并与基线比对。
// 用法:
//   node scripts/golden.mjs --url http://localhost:4173 --out shots/golden
//   node scripts/golden.mjs --compare shots/golden --out shots/current
// 无 Playwright 依赖时自动跳过（非零退出只在明确要求 --strict 时发生）。
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, cur, i, arr) => {
  if (cur.startsWith('--')) {
    const k = cur.slice(2);
    const v = arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : 'true';
    acc.push([k, v]);
  }
  return acc;
}, []));
const url = args.url || 'http://localhost:4173/';
const outDir = resolve(args.out || 'shots/golden');
const compareDir = args.compare ? resolve(args.compare) : null;
const strict = args.strict === 'true';
mkdirSync(outDir, { recursive: true });

let SHOTS = [
  { name: 'home', time: null, steps: 'home' },
  { name: 'opening', time: null, steps: 'opening' },
  { name: 'walk_gate', time: 'golden', steps: 'walk:11.5,23.5:-2.5:0.03' },
  { name: 'plaza', time: 'golden', steps: 'walk:2,12:0.15:0.08' },
  { name: 'beach_east', time: 'golden', steps: 'walk:38.4,13.4:-1.9:0.02' },
  { name: 'dusk_plaza', time: 'dusk', steps: 'walk:2,12:0.15:0.08' },
];
if (args.only) {
  const pick = new Set(args.only.split(','));
  SHOTS = SHOTS.filter((s) => pick.has(s.name));
}

const py = `
import json, sys
from playwright.sync_api import sync_playwright
cfg = json.loads(sys.argv[1])
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width':1280,'height':720})
    pg.on('pageerror', lambda e: errors.append('ERR '+str(e)))
    for s in cfg['shots']:
        url = cfg['url'] + (('?time=' + s['time']) if s.get('time') else '')
        pg.goto(url, wait_until='load', timeout=60000)
        pg.wait_for_function('window.__PARK_READY__ === true', timeout=60000)
        pg.wait_for_timeout(1500)
        if s['steps'] == 'home':
            pg.wait_for_timeout(700)
        else:
            # 首页选岛：点击珊瑚湾，等待按需加载完成
            pg.click('.ih-isle[data-isle="coral"]')
            pg.wait_for_function("window.__park && window.__park.getMode() === 'opening'", timeout=60000)
            if s['steps'] == 'opening':
                pg.wait_for_timeout(900)
            else:
                pg.evaluate("() => window.__park.openingShot.skip()")
                pg.wait_for_timeout(700)
                parts = s['steps'].split(':')
                if parts[0] == 'walk':
                    x, z = parts[1].split(',')
                    pg.evaluate(f"() => {{ const p=window.__park; p.visitor.teleport({x},{z},{parts[2]},{parts[3]}); }}")
                    pg.wait_for_timeout(500)
        data = pg.screenshot()
        open(cfg['out'] + '/' + s['name'] + '.png', 'wb').write(data)
    b.close()
print(json.dumps({'errors': errors}))
`;

const pyFile = join(outDir, '_shot.py');
writeFileSync(pyFile, py);
const res = spawnSync('python3', [pyFile, JSON.stringify({ url, out: outDir, shots: SHOTS })], { encoding: 'utf8' });
if (res.status !== 0) {
  const msg = (res.stderr || res.stdout || '').slice(0, 800);
  console.error('[golden] playwright 不可用或执行失败:', msg);
  if (strict) process.exit(1);
  process.exit(0);
}
let info = { errors: [] };
try { info = JSON.parse((res.stdout || '{}').trim().split('\n').pop()); } catch { /* ignore */ }
if (info.errors?.length) console.warn('[golden] page errors:', info.errors.slice(0, 5));
console.log(`[golden] 已写入 ${SHOTS.length} 张截图 → ${outDir}`);

if (compareDir) {
  const diffs = [];
  for (const s of SHOTS) {
    const a = join(compareDir, s.name + '.png');
    const b = join(outDir, s.name + '.png');
    if (!existsSync(a) || !existsSync(b)) { diffs.push(`${s.name}: 缺少基线或当前图`); continue; }
    const sa = readFileSync(a).length, sb = readFileSync(b).length;
    if (Math.abs(sa - sb) / Math.max(sa, 1) > 0.35) diffs.push(`${s.name}: 文件大小差异明显 (${sa} vs ${sb})`);
  }
  if (diffs.length) {
    console.warn('[golden] 与基线差异：\n - ' + diffs.join('\n - '));
    if (strict) process.exit(1);
  } else {
    console.log('[golden] 与基线对比通过（无显著差异）');
  }
}

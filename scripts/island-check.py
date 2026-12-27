"""Run against a local Vite preview: python3 scripts/island-check.py URL /tmp/island-shots [--logic [--views]] [island ...]."""
from pathlib import Path
import base64
import json
import sys
from playwright.sync_api import sync_playwright

url, dest, *islands = sys.argv[1:]
views = '--views' in islands
if views:
    islands.remove('--views')
    if '--logic' not in islands:
        islands.append('--logic')
logic = '--logic' in islands
if logic:
    islands.remove('--logic')
out = Path(dest)
out.mkdir(parents=True, exist_ok=True)
errors = []
trips = json.loads((Path(__file__).resolve().parents[1] / 'tests/fieldTrips.json').read_text())

# Advance the real game loop without submitting hundreds of intermediate GPU frames.
# Between batches normal rendering is restored, including for all screenshots.
setup = """trips => {
  const p = window.__park, id = p.getCurrentIsland(), v = p.visitor;
  const island = p.worldManager.getIsland(id), origin = island?.root.position || new p.THREE.Vector3();
  const inter = island?.inter || p.interact.inter;
  const spawn = v.visitor.pos.clone();
  if (!v.canStand(spawn.x,spawn.z)) throw Error('invalid spawn');
  const G = p.game.G;
  G.points = 1500;
  if (!island) p.buyTicket();
  const key = (code, down=true) => window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
  const press = code => { key(code); key(code,false); };
  function advance(n) {
    const draw = p.post.render;
    p.post.render = () => {};
    try { p.stepFrames(n, 1/30); } finally { p.post.render = draw; }
    if (![...p.camera.position, ...p.camera.quaternion, p.camera.fov].every(Number.isFinite)) throw Error('NaN camera');
  }
  const keys = island ? island.data.projects.map(p=>p.key) : Object.keys(p.game.RIDE_COSTS);
  if(keys.length<6 || new Set(keys).size!==keys.length) throw Error('expected unique project set on '+id);
  const spots = {};
  // Flood-fill the player's walkable surface from spawn, not isolated spots inside walls.
  const q = [[0,0]], visited = new Set([0]);
  const services = ['hotel', 'energy-shop'];
  const todo = new Set([...keys, ...services]);
  for (let i=0; i<q.length && todo.size; i++) {
    const [ix,iz] = q[i], x = spawn.x + ix*0.35, z = spawn.z + iz*0.35;
    const here = inter.update({x:x-origin.x,z:z-origin.z});
    if (here && todo.delete(here.key)) spots[here.key] = [x,z];
    for(const [a,b] of [[ix+1,iz],[ix-1,iz],[ix,iz+1],[ix,iz-1]]) {
      const k=a*4096+b;
      if(visited.has(k)) continue;
      visited.add(k);
      if(v.canStand(spawn.x+a*0.35,spawn.z+b*0.35)) q.push([a,b]);
    }
  }
  function play(steps) {
    for(const [action, seconds] of steps) {
      if(action==='E') press('KeyE');
      const hold = action !== 'E' && action !== 'wait';
      if(hold) key('Key'+action);
      advance(Math.round(seconds*30));
      if(hold) key('Key'+action,false);
    }
  }
  window.check = {p, G, key, press, advance, origin, play, trips, spots, enter(name) {
    if(!spots[name]) throw Error('inaccessible '+name);
    const [x,z] = spots[name];
    v.teleport(x,z,0); advance(2);
    if(inter.getActive()?.key !== name) throw Error('wrong marker '+name);
    press('KeyE'); advance(39);
    if(p.getMode() !== name && p.getMode() !== 'experience') throw Error('failed entry '+name);
    if(p.getMode()==='experience' && G.world.projects[name]) throw Error('premature award '+name);
    const offset=p.camera.position.clone().sub(origin);
    if (offset.length()>125) throw Error('camera off island '+offset.toArray());
    // Capture an action frame, not just the static starting pose.
    const moment = {emerald_spring: 42, emerald_canopy: 147, emerald_crater: 65,
      cloudveil_lantern: 64, cloudveil_bell: 48,
      neon_tower: 154, dream_crystal: 24, neon_starport: 24};
    if (trips[name]) {
      const prev=G.points;
      press('KeyR'); advance(25);
      if(p.getMode()!=='walk' || G.points!==prev || G.world.projects[name]) throw Error('cancel failed '+name);
      press('KeyE'); advance(28);
      if (['emerald_rafting','emerald_rappel','emerald_paraglide','cloudveil_tea','cloudveil_skiff',
           'dream_whale','dream_balloon','neon_arena','neon_taxi'].includes(name)) {
        press('KeyE');
        for (let i = 0; i < 40 && p.getMode() === 'experience'; i++) advance(30);
        if (p.getMode() !== 'walk' || G.points !== prev || G.world.projects[name])
          throw Error('unearned reward or failed return '+name);
        if (!document.querySelector('.ride-gauge').hidden) throw Error('stale gauge '+name);
        advance(24); press('KeyE'); advance(28);
      }
      play(trips[name].start);
    }
    if (moment[name]) { press('KeyE'); advance(moment[name]); }
    if (['wheel','coaster','ship','pendulum','carousel'].includes(name)) advance(150);
    if (name==='jetski') { key('KeyW'); advance(85); key('KeyW', false); }
    if (island && p.getMode()===name) advance(20);
    return offset.toArray().map(n=>+n.toFixed(1));
  }};
  return {keys, services:services.filter(k => spots[k]), unreachable:[...todo], nodes:q.length};
}"""
finish = """name => {
  const {p, G, advance, key, press, origin} = check;
  if (p.getMode()==='experience') {
    const prev = G.points;
    if (check.trips[name]) {
      check.play(check.trips[name].finish);
    } else if(name==='dream_moon') {
      const pos=p.camera.position.clone().sub(origin);
      const lake=p.worldManager.getIsland('dream').data.root;
      let water;
      lake.traverse(o=>{if(o.material?.uniforms?.moons)water=o});
      const base=p.camera.rotation.clone().setFromQuaternion(p.camera.quaternion,'YXZ');
      let yaw=base.y, pitch=base.x;
      for(const moon of water.material.uniforms.moons.value){
        const d=water.position.clone().add(new p.THREE.Vector3(moon.x,0,moon.y)).sub(pos);
        const y=Math.atan2(-d.x,-d.z), x=Math.atan2(d.y, Math.hypot(d.x,d.z));
        const pan = (code, frames) => { key(code); advance(Math.round(frames)); key(code,false); };
        pan(y>yaw?'ArrowLeft':'ArrowRight', Math.abs(yaw-y)*30/1.26);
        pan(x>pitch?'ArrowUp':'ArrowDown', Math.abs(pitch-x)*30/0.936);
        yaw=y;pitch=x; advance(24);
      }
    } else if (name==='neon_holo') {
      advance(7);
      for(let i=0;i<3;i++){ press('KeyE'); advance(72); }
    } else {
      for(let i=0;i<(['neon_starport','dream_crystal'].includes(name)?3:1);i++){press('KeyE');advance(27);}
    }
    advance(390);
    const item = p.worldManager.getIsland(p.getCurrentIsland()).data.projects.find(point=>point.key===name);
    if(!G.world.projects[name] || G.points!==prev+item.reward) throw Error('not completed or incorrect reward '+name);
    const points=G.points;
    press('KeyE'); advance(name === 'neon_launch' ? 28 : 25); // 与首次校准的指针相位一致
    if(p.getMode()!=='experience') throw Error('cannot replay '+name);
    if(check.trips[name]) {
      check.play(check.trips[name].start);
      check.play(check.trips[name].finish);
      advance(300);
    } else { press('KeyR'); advance(24); }
    if(G.points!==points) throw Error('repeated award '+name);
  } else if (name.startsWith('cloudveil_')) {
    // 主题岛体验可能在入口序列结束时已回到步行，重新激活后仍按同一项目完成检查。
    const points = G.points;
    press('KeyE'); advance(8);
    if (p.getMode() === 'experience') {
      if (check.trips[name]) check.play(check.trips[name].finish);
      else { press('KeyE'); advance(240); }
      advance(390);
    }
    if (!G.world.projects[name] && p.getMode() === 'walk') throw Error('cloudveil project did not complete '+name);
    if (G.points < points) throw Error('cloudveil project lost points '+name);
  } else if (p.getCurrentIsland()==='coral') {
    if(name==='jetski') key('KeyW');
    for(let i=0;i<120 && p.getMode()===name;i++) advance(30);
    key('KeyW',false);
    if(!G.rides[name]) throw Error('not finished '+name);
    if(name==='jetski' && !(G.records[name].bestTime>0 && G.records[name].bestPlace>0)) throw Error('missing race result');
  } else {
    for(let round=1;round<=2;round++) {
      const r=p.extremeRides[name];
      for(let i=0;i<90 && !r.state.finishedShown;i++) advance(30);
      if(!r.state.finishedShown || G.world.records[name]?.runs!==round) throw Error('result '+round+' '+name);
      if (G.world.projects[name]) throw Error('unearned extreme reward '+name);
      document.querySelector(round===1?'[data-retry]':'[data-exit]').click();
    }
  }
  advance(25);
  if(p.getMode()!=='walk' || !p.visitor.canStand(p.visitor.visitor.pos.x,p.visitor.visitor.pos.z)) throw Error('unsafe return '+name);
  return G.points;
}"""
def check_direct_trip(page, source):
    # Start with the map open. Visit an unloaded island and then return to the cached one.
    ids = page.evaluate('__park.ISLANDS.map(i => i.id)')
    neighbor = ids[(ids.index(source) + 1) % len(ids)]
    for dest in (neighbor, source):
        page.click(f'.starmap [data-isle="{dest}"]')
        page.click('.starmap [data-go]')
        page.wait_for_function("__park.getMode() !== 'loading'", timeout=60000)
        assert page.evaluate('__park.getMode()') == 'opening', 'unexpected transit mode '+dest
        assert page.evaluate('__park.getCurrentIsland()') == dest
        page.keyboard.press('Enter')
        page.wait_for_function("__park.getMode() === 'walk'")
        page.evaluate("""dest => {
          const p = __park, v = p.visitor, pos = v.visitor.pos;
          const w = p.game.G.world;
          if (w.current !== dest || !w.visited[dest]) throw Error('visit missing '+dest);
          if (!v.canStand(pos.x, pos.z)) throw Error('unsafe arrival '+dest);
          for (const [id, mod] of Object.entries(p.worldManager.islands)) {
            if (mod.built && mod.root.visible !== (id === dest)) throw Error('visibility '+id);
          }
          if (p.world.sky.mesh.visible !== (dest === 'coral')) throw Error('wrong sky '+dest);
        }""", dest)
        page.click('.points-chip__map')
        page.wait_for_selector('.starmap.is-open')
        assert '引潮航路 1/5' in page.locator('.starmap__voyage').inner_text(), 'lost progress '+dest
    print('Direct trip', source, neighbor, source, flush=True)


# 在同一个模拟帧拍下操作场景。软件 WebGL 不必绘制每个中间帧。
def capture(page, name):
    data = page.evaluate("""() => {
        const p=__park;
        p.renderer.shadowMap.needsUpdate=true;
        window.drawCheck(0,0,p.atmosphere);
        if(p.renderer.getContext().getError()) throw Error('WebGL error');
        return p.renderer.domElement.toDataURL('image/jpeg',.93).split(',')[1];
    }""")
    (out / (name+'.jpg')).write_bytes(base64.b64decode(data))

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for island in islands or ['emerald', 'cloudveil', 'dream', 'neon', 'coral']:
        page = browser.new_page(viewport={'width': 960, 'height': 600})
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.on('console', lambda msg: errors.append(msg.text[:1000]) if msg.type == 'error' and 'favicon' not in msg.text else None)
        try:
            page.goto(url)
            page.wait_for_function('window.__PARK_READY__', timeout=60000)
            if logic:
                page.evaluate('() => { window.drawCheck=__park.post.render; __park.post.render = () => {}; __park.adaptive.enabled = false; }')
            page.click(f'[data-isle={island}]')
            page.wait_for_function("__park.getMode()==='opening'", timeout=60000)
            page.keyboard.press('Enter')
            page.wait_for_function("__park.getMode()==='walk'")
            page.wait_for_function('''() => {
              const p = __park, name = p.getCurrentIsland() === 'coral' ? 'terrain' : p.getCurrentIsland() + '-terrain';
              return p.scene.getObjectByName(name)?.material.normalMap?.name === 'sand-nr'
                && p.world.sky.uniforms.uCloudMix.value === 1;
            }''')
            perf = {}
            if not logic:
                page.wait_for_timeout(500)
                page.screenshot(path=out / f'{island}.jpg')
                perf = page.evaluate('''async()=>{
                  const p=__park, info=p.renderer.info, ts=[];
                  const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
                  for (let i=0;i<9;i++) ts.push(await tick());
                  info.autoReset=false; info.reset(); await tick(); info.autoReset=true;
                  const scanned = new Set();
                  p.scene.traverseVisible(o => {
                    if (o.material?.normalMap?.name?.endsWith('-nr')) scanned.add(o.material.normalMap.name);
                  });
                  return {scanned:[...scanned], frameMs: Math.round((ts[8]-ts[0])/8), calls:info.render.calls,
                    triangles:info.render.triangles, dpr:p.renderer.getPixelRatio()};
                }''')
            info = page.evaluate(setup, trips)
            print(island, info, perf, flush=True)
            if info['unreachable']:
                errors.append(str(info['unreachable']))
            page.keyboard.press('m')
            page.wait_for_selector('.starmap.is-open')
            if page.locator('.starmap__place').count() != len(info['keys']):
                errors.append('guide does not list all projects on '+island)
            assert '引潮航路 0/5' in page.locator('.starmap__voyage').inner_text()
            page.keyboard.press('m')
            for name in info['keys']:
                try:
                    if logic:
                        if views and name in ['cloudveil_skylantern','neon_orbit','neon_garden','neon_print','neon_arena','neon_taxi']:
                            page.evaluate('name=>check.enter(name)', name)
                            capture(page,name)
                            print(name,page.evaluate(finish,name),flush=True)
                            continue
                        # No unscripted animation ticks between timed inputs.
                        replay = 'name => [check.enter(name), (' + finish + ')(name)]'
                        print(name, *page.evaluate(replay, name), flush=True)
                        continue
                    pose = page.evaluate('name=>check.enter(name)', name)
                    page.wait_for_timeout(200)
                    page.screenshot(path=out / f'{name}.jpg')
                    print(name, pose, page.evaluate(finish, name), flush=True)
                except Exception as e:
                    errors.append(str(e))
                    print(name, str(e)[:500], flush=True)
                    page.keyboard.press('r')
            if island == 'neon' and logic:
                assert page.evaluate("__park.scene.getObjectByName('neon-manta').visible"), 'missing night show'
                if views:
                    page.evaluate('''() => {
                      const {p,origin}=check;
                      const ray=p.scene.getObjectByName('neon-manta');
                      const view=p.worldManager.getIsland('neon').data.firstClear('neon_orbit').finale();
                      const eye=new p.THREE.Vector3(),target=eye.clone();
                      view.update({eye,target,t:2,aspect:p.camera.aspect});
                      p.camera.position.copy(eye.add(origin));
                      p.camera.lookAt(target.add(origin));
                    }''')
                    capture(page,'neon-manta')
                    for camera, eye, look in [
                        ('promenade',[6.88,8.48,49.89],[0,8.1,55]),
                        ('street',[-12,3.05,12],[-21,3.67,21]),
                        ('platform',[0,8.66,53.4],[15,8.65,64]),
                    ]:
                        page.evaluate('''([eye,look]) => {
                          const {p,origin}=check;
                          p.camera.position.copy(origin).add(new p.THREE.Vector3(...eye));
                          p.camera.lookAt(origin.clone().add(new p.THREE.Vector3(...look)));
                        }''', [eye,look])
                        capture(page,'neon-'+camera)
            page.keyboard.press('m')
            page.wait_for_selector('.starmap.is-open')
            assert '引潮航路 1/5' in page.locator('.starmap__voyage').inner_text(), 'voyage mark '+island
            if logic:
                check_direct_trip(page, island)
        except Exception as e:
            errors.append(str(e))
        finally:
            page.close()
    browser.close()
if errors:
    raise SystemExit('\n'.join(errors[:20]))
print('All island checks passed')

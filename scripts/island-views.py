"""Capture Three.js views. Use --models for close-ups or --switch to check both quality settings."""
import base64
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

url, folder, *ids = sys.argv[1:]
switch = '--switch' in ids
if switch:
    ids.remove('--switch')
lighting = '--lighting' in ids
if lighting:
    ids.remove('--lighting')
quality = '--quality' in ids
if quality:
    ids.remove('--quality')
models = '--models' in ids
if models:
    ids.remove('--models')
opening_only = '--opening' in ids
if opening_only:
    ids.remove('--opening')
out = Path(folder)
out.mkdir(parents=True, exist_ok=True)
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for name in ids or ['coral', 'emerald', 'cloudveil', 'dream', 'neon']:
        page = browser.new_page(viewport={'width': 960, 'height': 540})
        def report(message):
            print(name, message, flush=True)
            errors.append(message)
        page.on('pageerror', lambda e: report(e.stack or str(e)))
        page.on('console', lambda m: report(m.text[:1000]) if
                (m.type == 'error' and 'favicon' not in m.text) or '使用基础模型' in m.text else None)
        page.goto(url)
        page.wait_for_function('window.__PARK_READY__', timeout=60000)
        # On software WebGL only submit the frames being captured.
        page.evaluate('''quality => {
          const p=__park;
          window.drawView=p.post.render;
          p.post.render=()=>{};
          p.adaptive.enabled=false;
          p.post.setGtaoEnabled(quality);
          if (!quality) p.atmosphere.sun.shadow.mapSize.set(1024,1024);
        }''', quality)
        page.click(f'[data-isle={name}]')
        page.wait_for_function("__park.getMode()==='opening'", timeout=60000)
        if lighting:
            # Exercise the real opening frame path as well as fixed-camera captures below.
            orbit_fog = page.evaluate('''() => {
              const p=__park;
              for (let i=0; i<50 && p.openingShot.progress < .45; i++) p.stepFrames(1, .1);
              return p.scene.fog.density;
            }''')
        page.keyboard.press('Enter')
        page.wait_for_function("__park.getMode()==='walk'")
        if lighting:
            ground_fog = page.evaluate('__park.scene.fog.density')
            if not 0 < orbit_fog <= ground_fog * .3:
                report(f'{name} 环绕和落地雾浓度异常 {orbit_fog} / {ground_fog}')
        page.wait_for_function('''() => {
            const p = __park, name = p.getCurrentIsland() === 'coral' ? 'terrain' : p.getCurrentIsland() + '-terrain';
            return p.scene.getObjectByName(name)?.material.normalMap?.name === 'sand-nr'
              && p.world.sky.uniforms.uCloudMix.value === 1;
        }''')
        if models:
            used = page.evaluate('''() => {
              const counts = {};
              __park.scene.traverse(o => {
                const name = o.userData.prefab || (o.isInstancedMesh && o.name.split('-')[0]);
                if (name) counts[name] = Math.max(counts[name] || 0, o.count || 1);
              });
              return counts;
            }''')
            print(name, used, flush=True)
            expected = {
                'coral': {'ShellArch', 'MarinaPost', 'PierLight'},
                'emerald': {'TrailLantern', 'Crag0', 'Crag1', 'Crag2'},
                'cloudveil': {'LotusPost', 'RiverSeal', 'LanternFrame'},
                'dream': {'RoseWindow', 'FlyingRib', 'AetherRock0', 'AetherRock1'},
                'neon': {'Crown', 'GuidePier', 'Reactor'},
            }
            missing = expected[name].difference(used)
            if missing:
                report(f'{name} 未发现模型 {sorted(missing)}')
        shots = [('first', 0), ('phone', 0)] if opening_only else [
            ('spawn', None), ('first', 0), ('aerial', 4.7), ('descent', 8.7),
            ('approach', 9.1), ('phone', 0), ('phone-aerial', 4.7)]
        if models:
            shots = [('spawn', None), ('first', 0), ('model', name), ('phone', 0)]
        if lighting and opening_only:
            shots = [('first', 0)]
        if quality and not lighting:
            shots += [('hotel', 'hotel'), ('kiosk', 'kiosk')]
            if name == 'coral':
                shots.append(('coaster','coaster'))
            if name == 'cloudveil':
                shots.append(('skiff','skiff'))
        for view, t in shots:
            if view == 'hotel':
                page.set_viewport_size({'width': 960, 'height': 540})
                page.wait_for_function('Math.abs(__park.camera.aspect - 960/540) < 0.01')
            if view == 'phone':
                page.set_viewport_size({'width': 390, 'height': 844})
                page.wait_for_function('Math.abs(__park.camera.aspect - 390/844) < 0.01')
            data = page.evaluate('''([t, models]) => {
              const p=__park, c=p.camera;
              if (t === 'coaster' || t === 'skiff') {
                const car = t === 'coaster';
                const o = car ? p.scene.getObjectByName('coaster').userData.meta.trains[0].cars[1]
                              : p.scene.getObjectByName('cloudveil-skiff');
                const vec = (...a) => o.localToWorld(new p.THREE.Vector3(...a));
                c.position.copy(car ? vec(1.03,2.36,3.72) : vec(3.88,2.22,-4.23));
                c.lookAt(car ? vec(.04,.96,0) : vec(0,.79,0));
                c.fov=car ? 39 : 44;
                c.updateProjectionMatrix();
              } else if (t === 'hotel' || t === 'kiosk') {
                const base = p.scene.getObjectByName('service-facilities-' + p.getCurrentIsland());
                const h = t === 'kiosk' && p.getCurrentIsland() === 'coral'
                  ? p.scene.getObjectByName('coral-smoothies')
                  : base.getObjectByName(t === 'hotel' ? 'facility-hotel' : 'facility-energy-station');
                const at = h.getWorldPosition(new p.THREE.Vector3());
                const hotel = t==='hotel';
                const offAxis = hotel && ['neon','emerald'].includes(p.getCurrentIsland());
                const bay = p.getCurrentIsland() === 'coral';
                const eye = bay ? (hotel ? [1.2,3.58,6.9] : [1.97,2.45,4.8]) : offAxis ? [-4.8,2.35,4.95] : [-.75, 1.78, hotel ? 6.65 : 4.95];
                c.position.copy(at).add(new p.THREE.Vector3(...eye).applyQuaternion(h.quaternion));
                c.lookAt(at.add(new p.THREE.Vector3(0, t === 'hotel' ? 2 : 1.54, 0)));
                c.fov=hotel ? 51 : 49;
                c.updateProjectionMatrix();
              } else if(typeof t === 'string') {
                const vec=(...v)=>new p.THREE.Vector3(...v);
                const terrain = p.scene.getObjectByName(t === 'coral' ? 'terrain' : t + '-terrain');
                const origin = terrain.getWorldPosition(vec());
                const [eye, aim, fov] = {
                  coral: [[3.45, 1.96, 2.93], [0, .82, .2], 35],
                  emerald: [[-9, 23, -37], [-4, 27, -52], 60],
                  cloudveil: [[-10, 2.1, 29.1], [0, 3.5, 26], 54],
                  dream: [[-6, 19, 10], [0, 22, -6], 51],
                  neon: [[7, 4.8, 8.8], [0, 1.51, -.55], 39],
                }[t];
                const vehicle = t === 'coral' ? p.race.racers[0].model :
                    t === 'neon' ? p.scene.getObjectByName('neon-express').children[0] : null;
                const local = a => vehicle ? vehicle.localToWorld(vec(...a)) : vec(...a).add(origin);
                c.position.copy(local(eye));
                c.lookAt(local(aim));
                c.fov=fov;
                c.updateProjectionMatrix();
              } else if(t!==null) {
                p.openingShot.seekSeconds(t,c);
                p.atmosphere.update(0,t,p.openingShot.aerialBlend);
              }
              // A manual camera cut skips the normal walk update. Refresh geometry detail at the new eye.
              p.scene.traverseVisible(o => o.userData.updateDetail?.(c));
              if (models) {
                p.renderer.info.autoReset=false;
                p.renderer.info.reset();
                p.renderer.shadowMap.needsUpdate=true;
              }
              window.drawView(0,0,p.atmosphere);
              const thumb=document.createElement('canvas');
              thumb.width=24; thumb.height=14;
              const ctx=thumb.getContext('2d');
              ctx.drawImage(p.renderer.domElement,0,0,24,14);
              const lum=ctx.getImageData(0,0,24,14).data.filter((_,i)=>i%4===1);
              if(Math.max(...lum)-Math.min(...lum)<18) throw new Error('画面缺少明暗变化 '+t);
              return p.renderer.domElement.toDataURL('image/jpeg',0.92).split(',')[1];
            }''', [t, models])
            if lighting and view=='first':
                stats = page.evaluate('''() => {
                  const {scene,atmosphere,post,renderer,THREE}=__park;
                  let casters=0, receivers=0, wrong=0, mapped=0;
                  scene.traverseVisible(o=>{
                    if(!o.isMesh) return;
                    casters+=Number(o.castShadow);
                    receivers+=Number(o.receiveShadow);
                    const m=o.material;
                    if(m?.isMeshStandardMaterial && m.map?.isTexture) {
                      mapped++;
                      if(m.map.colorSpace!==THREE.SRGBColorSpace) wrong++;
                    }
                  });
                  return {casters,receivers,mapped,wrong,ibl:!!scene.environment,
                    shadows:renderer.shadowMap.enabled && atmosphere.sun.shadow.map?.width,
                    scatter:post.grade.uniforms.uAir.value,
                    mirror:(__park.getCurrentIsland()==='coral'?__park.world.water.mesh:scene.getObjectByName('island-'+__park.getCurrentIsland())?.getObjectByName('theme-water'))?.material.uniforms.oceanAmount?.value,
                    size:[post.scatter.target.width,post.scatter.target.height], error:renderer.getContext().getError()};
                }''')
                print(name, stats, flush=True)
                if stats['error'] or not all(stats[k] for k in ['casters','receivers','ibl','shadows']) or (quality and not stats['scatter']):
                    report(f'{name} 光影检查失败 {stats}')
            if models:
                print(name, view, page.evaluate('() => __park.renderer.info.render'), flush=True)
            (out / f'{name}-{view}.jpg').write_bytes(base64.b64decode(data))
        print(name, errors, flush=True)
        if switch:
            for q in ('low', 'high'):
                page.evaluate('() => __park.settingsUI.open()')
                page.click(f'[data-quality] [data-q="{q}"]')
                stats = page.evaluate('''() => {
                    const {settingsUI,post,scene,renderer,camera,openingShot,atmosphere,adaptive}=__park;
                    settingsUI.close();
                    adaptive.enabled=false;
                    openingShot.seekSeconds(0,camera);
                    atmosphere.update(0,0,openingShot.aerialBlend);
                    scene.traverseVisible(o => o.userData.updateDetail?.(camera));
                    window.drawView(0,0,atmosphere);
                    const canvas = renderer.domElement;
                    const ctx = document.createElement('canvas').getContext('2d');
                    ctx.drawImage(canvas,0,0,24,14);
                    const lum=ctx.getImageData(0,0,24,14).data.filter((_,i)=>i%4===1);
                    return {fog:scene.fog.density, aerosol:atmosphere.params.aerosol,
                            air:post.grade.uniforms.uAir.value,bloom:post.bloom.enabled,
                            span:Math.max(...lum)-Math.min(...lum),error:renderer.getContext().getError(),
                            jpeg:canvas.toDataURL('image/jpeg',0.92).split(',')[1]};
                }''')
                (out / f'{name}-{q}.jpg').write_bytes(base64.b64decode(stats.pop('jpeg')))
                print(name, q, stats, flush=True)
                if (stats['error'] or stats['span'] < 18 or not 0 < stats['fog'] <= .0028
                        or not 0 <= stats['aerosol'] <= .0032
                        or stats['air'] != (q == 'high') or stats['bloom'] != (q == 'high')):
                    report(f'{name} 画质切换失败 {stats}')
        page.close()
    browser.close()
if errors:
    raise SystemExit('\n'.join(errors[:20]))

"""Capture Three.js views. Use URL DEST --models [island ...] for close-ups and per-frame counters."""
import base64
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

url, folder, *ids = sys.argv[1:]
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
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text[:1000]) if m.type == 'error' and 'favicon' not in m.text else None)
        page.goto(url)
        page.wait_for_function('window.__PARK_READY__', timeout=60000)
        # On software WebGL only submit the frames being captured.
        page.evaluate('''() => {
          const p=__park;
          window.drawView=p.post.render;
          p.post.render=()=>{};
          p.adaptive.enabled=false;
          p.post.setGtaoEnabled(false);
          p.atmosphere.sun.shadow.mapSize.set(1024,1024);
        }''')
        page.click(f'[data-isle={name}]')
        page.wait_for_function("__park.getMode()==='opening'", timeout=60000)
        page.keyboard.press('Enter')
        page.wait_for_function("__park.getMode()==='walk'")
        page.wait_for_function('''() => {
            const p = __park, name = p.getCurrentIsland() === 'coral' ? 'terrain' : p.getCurrentIsland() + '-terrain';
            return p.scene.getObjectByName(name)?.material.normalMap?.name === 'sand-nr'
              && p.world.sky.uniforms.uCloudMix.value === 1;
        }''')
        shots = [('first', 0), ('phone', 0)] if opening_only else [
            ('spawn', None), ('first', 0), ('aerial', 4.7), ('phone', 0)]
        if models:
            shots = [('spawn', None), ('first', 0), ('model', name), ('phone', 0)]
        for view, t in shots:
            if view == 'phone':
                page.set_viewport_size({'width': 390, 'height': 844})
                page.wait_for_function('Math.abs(__park.camera.aspect - 390/844) < 0.01')
            data = page.evaluate('''([t, models]) => {
              const p=__park, c=p.camera;
              if(typeof t === 'string') {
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
              } else if(t!==null) p.openingShot.seekSeconds(t,c);
              if (models) {
                p.renderer.info.autoReset=false;
                p.renderer.info.reset();
                p.renderer.shadowMap.needsUpdate=true;
              }
              window.drawView(0,0,p.atmosphere);
              return p.renderer.domElement.toDataURL('image/jpeg',0.92).split(',')[1];
            }''', [t, models])
            if models:
                print(name, view, page.evaluate('() => __park.renderer.info.render'), flush=True)
            (out / f'{name}-{view}.jpg').write_bytes(base64.b64decode(data))
        print(name, errors, flush=True)
        page.close()
    browser.close()
if errors:
    raise SystemExit('\n'.join(errors[:20]))

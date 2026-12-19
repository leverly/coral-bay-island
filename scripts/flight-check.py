"""Run with a local preview URL and an output folder. Input is sent through the play surface."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

url, folder = sys.argv[1:]
out = Path(folder)
out.mkdir(parents=True, exist_ok=True)
errors = []


def observe(page):
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.on('console', lambda m: errors.append(m.text[:1500]) if m.type == 'error' else None)
    page.set_default_timeout(50000)


def wait(page, rule, timeout=50000):
    page.wait_for_function(f'() => {{const s=window.__flight?.snapshot();return s && ({rule})}}', timeout=timeout)


def capture(page, name):
    page.screenshot(path=out / (name + '.jpg'), quality=93)
    s = page.evaluate('window.__flight.snapshot()')
    print(name, s['phase'], round(s['time'],1), s['kills'], s['progress'], s['player']['hp'], flush=True)


pilot = '''() => {
  const get = () => window.__flight.snapshot();
  const screen = document.querySelector('#scene');
  const press = code => {
    for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{code}));
  };
  function guide() {
    const s=get();
    if(s.phase!=='active' || s.modal) return;
    const distance=e=>Math.hypot(e.x-s.player.x,e.z-s.player.z);
    const targets=s.enemies.sort((a,b)=>(a.role==='fighter')-(b.role==='fighter')||distance(a)-distance(b));
    const aim=s.gates[s.progress]||targets[0];
    if(aim) screen.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,pointerType:'mouse',buttons:1,
      clientX:innerWidth*(.5+(aim.x-s.screen.x)/s.screen.width),
      clientY:innerHeight*(.5+(aim.z-s.screen.z)/s.screen.height)}));
    if(s.lock===1 && !s.player.missileCd)press('KeyE');
    requestAnimationFrame(guide);
  }
  guide();
}'''

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    page = browser.new_page(viewport={'width': 1080,'height': 648})
    observe(page)
    page.goto(url)
    page.wait_for_function('window.__PARK_READY__')
    page.click('[data-flight]')
    wait(page,'s.time>0.15 && s.player.vx>0 && s.ferries.length===3')
    page.keyboard.down('Shift')
    wait(page,'s.player.burning && s.player.boost<0.95')
    page.keyboard.up('Shift')
    page.keyboard.down('w')
    page.keyboard.press('Space')
    wait(page,'s.player.rollCd>0 && s.player.vz<0')
    page.keyboard.up('w')
    capture(page,'roll')
    page.keyboard.press('p')
    wait(page,'s.modal==="pause"')
    t=page.evaluate('__flight.snapshot().time')
    page.click('[data-action=motion]')
    assert page.evaluate('__flight.snapshot().time')==t
    page.click('[data-action=retry]')
    wait(page,'s.time<2 && s.player.hp===100')
    for i in range(5):
        wait(page,f's.sector==={i} && !s.modal')
        page.mouse.move(630,245)
        page.mouse.down()
        page.evaluate(pilot)
        wait(page,'s.time>1.65 || s.modal')
        capture(page, ['ferry','ash','gorge','wind','fortress'][i])
        wait(page,'s.modal',150000)
        page.mouse.up()
        capture(page,f'result-{i}')
        assert page.evaluate('__flight.snapshot().phase')=='won',page.evaluate('__flight.snapshot()')
        if i<4:page.click('[data-action=next]')
    page.click('.battle-overlay a')
    page.wait_for_function('window.__PARK_READY__')
    page.click('[data-isle=coral]')
    page.wait_for_function('window.__park.getMode() === "opening"')
    page.keyboard.press('Enter')
    page.wait_for_function('window.__park.getMode() === "walk"')
    page.close()
    phone=browser.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
    observe(phone)
    phone.goto(url+'?flight=1')
    wait(phone,'s.phase==="active"')
    cdp=phone.context.new_cdp_session(phone)
    def point(selector, i, dz=0):
        r=phone.locator(selector).bounding_box()
        return {'id':i,'x':r['x']+r['width']*.5,'y':r['y']+r['height']*(.5+dz)}
    stick=point('.battle-stick',1,-.32)
    fire=point('.battle-fire',2)
    for pts in [[stick],[stick,fire]]:
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':pts})
    wait(phone,'s.player.vz < -75 && s.shots>0')
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    phone.tap('[data-skill=roll]')
    wait(phone,'s.player.rollCd>0')
    capture(phone,'landscape')
    phone.set_viewport_size({'width':390,'height':844})
    phone.wait_for_timeout(350)
    capture(phone,'portrait')
    assert phone.evaluate('document.documentElement.scrollWidth<=innerWidth')
    browser.close()
assert not errors, errors[:5]
print('Five missions, touch controls and return to island passed')

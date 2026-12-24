// Exercise the classic scripts with a simulated clock and input events.
// Rendering, audio and browser layout need separate visual checks.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

for (const portrait of [false, true]) {
  test(portrait ? 'portrait round' : 'landscape round', () => {
    const elements = {};
    const canvas = {
      clientWidth: portrait ? 400 : 1200,
      getContext: () => ({ setTransform() {} }),
      setPointerCapture() {}
    };
    const browser = {
      document: {
        documentElement: {},
        getElementById: id => elements[id] ??= {
          style: {}, setAttribute() {}, click() { this.onclick(); }
        },
        querySelector: () => canvas,
        querySelectorAll: () => []
      },
      localStorage: { getItem() {}, setItem(key, value) { this.best = value; } },
      matchMedia: () => ({ matches: portrait }),
      requestAnimationFrame() {},
      createArt: () => () => {},
      performance: { now: () => 0 }
    };
    browser.window = browser;
    const context = vm.createContext(browser);
    const run = source => vm.runInContext(source, context);
    for (const file of ['data/model_data', 'src/simulator', 'src/ball_physics', 'src/throw_velocity', 'src/game']) {
      run(readFileSync(join(__dirname, '..', file + '.js'), 'utf8'));
    }
    const key = key => ({ key, target: {}, preventDefault() {} });
    const tick = count => run(`for(let i=0;i<${count} && mode==='playing';i++)step(1/120)`);
    function flick(dx, dy) {
      const event = { button: 0, pointerId: 1, clientX: 0, clientY: 0 };
      canvas.onpointerdown(event);
      const scale = (portrait ? 1/3 : 1) / 8;
      for (let i = 1; i <= 8; i++) {
        canvas.onpointermove({ ...event, clientX: dx*i*scale, clientY: -dy*i*scale });
        tick(2);
      }
      canvas.onpointerup(event);
      tick(130);
    }
    elements.start.click();
    for (const input of [' ', 's', 'd']) browser.onkeydown(key(input));
    assert.ok(run('ball.held'));
    tick(19);
    browser.onkeyup(key(' '));
    tick(120);
    assert.equal(run('score'), 100);
    flick(180, 70);
    assert.equal(run('score'), 300);
    flick(0, 0);
    assert.equal(run('combo'), 1);
    flick(180, 100);
    flick(180, 100);
    assert.ok(run('target.gold'));
    flick(180, 100);
    assert.equal(run('score'), 1200);
    assert.equal(run('level'), 2);
    assert.equal(browser.localStorage.best, 1200);
    browser.onkeydown(key('p'));
    assert.equal(run('mode'), 'paused');
    browser.onkeydown(key('Escape'));
    assert.equal(run('mode'), 'playing');
    elements.lang.click();
    elements.help.click();
    assert.equal(elements.title.textContent, '玩法说明');
    elements.resume.click();
    tick(11000);
    assert.equal(run('mode'), 'over');
    browser.onkeydown(key('r'));
    assert.ok(run('score===0 && time===90 && best===1200'));
    canvas.onwheel({ preventDefault() {}, deltaY: 1 });
    tick(30);
    assert.ok(run('angles.joint5>1.4'));
  });
}

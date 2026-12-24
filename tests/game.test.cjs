const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

for (const pointerType of ['mouse', 'touch']) {
  test(pointerType + ' grid drag picks up the ball and sets a flight record', () => {
    const read = path => readFileSync(join(__dirname, '..', path), 'utf8');
    const html = read('index.html');
    const elements = {};
    const noop = () => {};
    let ballY;
    const context = new Proxy({arc(x,y){ ballY=y; }}, {get: (obj, key) => obj[key] ?? noop});
    context.createLinearGradient = context.createRadialGradient = () => ({addColorStop: noop});
    function element() {
      return {
        children: [], dataset: {}, attributes: {}, events: {},
        classList: {toggle: noop},
        append(child) { this.children.push(child); },
        setAttribute(key, value) { this.attributes[key] = value; },
        getAttribute(key) { return this.attributes[key]; },
        addEventListener(type, fn) { this.events[type] = fn; },
        closest() { return this; }, contains: () => true, setPointerCapture: noop,
        getContext: () => context,
        getBoundingClientRect() {
          const left = (19 - this.dataset.j3) * 20, top = this.dataset.j2 * 20;
          return {left, top, right: left + 20, bottom: top + 20, width: 480, height: 304};
        }
      };
    }
    for (const [,id] of html.matchAll(/ id="([^"]+)"/g)) elements[id] = element();
    const {matrix, magnet, ballPeak, j5List} = elements;
    let time = 0;
    const frames = new Set();
    const tokens = new Map([...read('style.css').matchAll(/(--[\w-]+):([^;]+);/g)]
      .map(([,name,value]) => [name,value]));
    const scope = {
      getComputedStyle: () => ({getPropertyValue(name) {
        assert.ok(tokens.has(name), 'Missing canvas style ' + name);
        return tokens.get(name);
      }}),
      document: {
        events:{}, addEventListener(type,fn) { this.events[type]=fn; },
        getElementById: id => elements[id], createElement: element,
        elementFromPoint: (x,y) => matrix.children[Math.floor(y/20)].children[Math.floor(x/20)]
      },
      performance: {now: () => time},
      ResizeObserver: class { observe() {} },
      requestAnimationFrame(fn) { frames.add(fn); return fn; },
      cancelAnimationFrame(fn) { frames.delete(fn); }
    };
    scope.window = scope;
    vm.createContext(scope);
    for (const [,path] of html.matchAll(/script src="([^"]+)"/g))
      vm.runInContext(read(path), scope, {filename:path});
    for (const type of ['selectstart','contextmenu','copy']) {
      let prevented=false;
      scope.document.events[type]({preventDefault(){ prevented=true; }});
      assert.ok(prevented,type);
    }
    function tick(count) {
      for (let i=0; i<count; i++) {
        time += 16;
        const pending = [...frames];
        frames.clear();
        pending.forEach(fn => fn(time));
      }
    }
    function pointer(type, col) {
      matrix.events[type]({type, pointerType, pointerId:1, button:0, buttons:1,
        clientX:20*col+10, clientY:170, timeStamp:time, preventDefault:noop});
    }
    assert.equal(matrix.children.length, 20);
    assert.ok(matrix.children.every(row => row.children.length === 20));
    assert.equal(j5List.children.length, 20);
    assert.equal(magnet.dataset.state, 'idle');
    pointer('pointerdown', 1);
    assert.equal(magnet.dataset.state, 'active');
    tick(15);
    assert.equal(magnet.dataset.state, 'held');
    for (let col=2; col<=9; col++) {
      pointer('pointermove', col);
      tick(1);
    }
    assert.equal(ballPeak.textContent, '0');
    pointer('pointerup', 9);
    elements.controls.events.click({detail:1});
    assert.equal(magnet.dataset.state, 'idle');
    tick(20);
    assert.ok(Number(ballPeak.textContent) > 1200, ballPeak.textContent);
    assert.equal(elements.ballRecord.hidden, false);
    assert.equal(elements.ballRecord.dataset.medal, 'gold');
    assert.equal(elements.ballRecord.textContent, '新纪录 · ' + ballPeak.textContent + ' mm');
    assert.ok(Math.abs(ballY-304*0.54)<1e-6,'camera follows the released ball');
    const peak=Number(ballPeak.textContent);
    if (pointerType==='touch') {
      elements.controls.events.pointerdown({pointerType});
    } else {
      j5List.events.wheel({deltaX:0,deltaY:1,deltaMode:0,preventDefault:noop});
    }
    assert.ok(ballY<0,'controller input restores the arm immediately');
    tick(2);
    assert.ok(ballY<0,'the same flight does not restart tracking');
    assert.ok(Number(ballPeak.textContent)>=peak);
  });
}

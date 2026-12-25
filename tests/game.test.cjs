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
      Image: class { set src(path) { readFileSync(join(__dirname, "..", path)); } },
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
    const files=loadAssets(html,pointerType==='mouse' ? 'file:' : 'https:',123);
    let physics;
    for (const source of files.scripts) {
      const path=source.src.split('?')[0];
      if (path==='./src/game.js') {
        const create=scope.BallPhysics.createBallPhysics;
        scope.BallPhysics.createBallPhysics=options=>(physics=create(options));
      }
      vm.runInContext(read(path), scope, {filename:path});
    }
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
      const event={type,pointerType,pointerId:1,button:0,buttons:1,
        clientX:20*col+10,clientY:170,timeStamp:time,preventDefault:noop};
      scope.document.events[type]?.(event);
      elements.controls.events[type]?.(event);
      matrix.events[type](event);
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
    assert.equal(magnet.dataset.state, 'idle');
    tick(20);
    assert.ok(Number(ballPeak.textContent) > 1200, ballPeak.textContent);
    assert.equal(elements.ballRecord.hidden, false);
    assert.equal(elements.ballRecord.dataset.medal, 'gold');
    assert.equal(elements.ballRecord.textContent, '新纪录 · ' + ballPeak.textContent + ' mm');
    assert.ok(ballY>=304*0.32 && ballY<304*0.5,'rising ball leads the camera');
    const peak=Number(ballPeak.textContent);
    // Extend the throw before its first apex to test the one-second cap.
    physics.state.vz=35;
    for (const end of ['pointerup','pointercancel','lostpointercapture']) {
      pointer('pointerdown',9);
      assert.ok(ballY<0,'press restores the arm immediately');
      tick(2);
      assert.ok(ballY<0,'arm stays visible while pressed');
      pointer(end,9);
      assert.ok(ballY>0 && ballY<304,'release resumes this flight');
      tick(1);
    }
    assert.ok(Number(ballPeak.textContent)>peak);
    assert.equal(elements.ballRecord.textContent,'新纪录 · ' + ballPeak.textContent + ' mm');

    // Two independent controller contacts keep the arm visible until both end.
    elements.controls.events.pointerdown({pointerId:2});
    elements.controls.events.pointerdown({pointerId:3});
    scope.document.events.pointerup({pointerId:2});
    assert.ok(ballY<0);
    scope.document.events.pointerup({pointerId:3});
    assert.ok(ballY>0 && ballY<304);

    j5List.events.wheel({deltaX:0,deltaY:1,deltaMode:0,preventDefault:noop});
    assert.ok(ballY<0);
    tick(17);
    assert.ok(ballY>0 && ballY<304,'wheel preview ends automatically');

    const {restart,ballHeight,ballRecord}=elements;
    for (let i=0;i<240 && physics.state.vz>0;i++) {
      tick(1);
      assert.equal(restart.hidden,true);
    }
    assert.ok(physics.state.vz<0);
    tick(61);
    assert.equal(restart.hidden,true);
    tick(1);
    assert.equal(restart.hidden,false);
    const best=ballPeak.textContent;
    function touchEnd(target) {
      let prevented=false;
      scope.document.events.touchend({
        target,cancelable:true,touches:[],changedTouches:[{clientX:459,clientY:280}],
        preventDefault(){prevented=true;}
      });
      assert.ok(prevented);
    }
    if (pointerType==='touch') {
      elements.view.closest=()=>null;
      touchEnd(elements.view);
      tick(6);
      touchEnd(elements.view);
      assert.equal(restart.hidden,false);
      const hitTest=scope.document.elementFromPoint;
      scope.document.elementFromPoint=(x,y)=>x===459 && y===280 ? restart : hitTest(x,y);
    }
    const tap=()=>pointerType==='touch' ? touchEnd(restart) : restart.events.click();
    tap();
    tick(32);
    tap();
    assert.equal(restart.hidden,false);
    assert.ok(Number(ballHeight.textContent)>0);
    tick(8);
    tap();
    assert.equal(restart.hidden,true);
    assert.equal(ballRecord.hidden,true);
    assert.equal(ballHeight.textContent,'0');
    assert.equal(physics.state.x,0.3);
    assert.equal(physics.state.vz,0);
    assert.ok([...matrix.children.flatMap(row=>row.children),...j5List.children]
      .every(button=>button.getAttribute('aria-pressed')==='false'));
    tick(2);
    assert.equal(ballPeak.textContent,best);
    pointer('pointerdown',1);
    tick(15);
    assert.equal(magnet.dataset.state,'held');
    for (let col=2; col<=9; col++) {
      pointer('pointermove',col);
      tick(1);
    }
    tick(2);
    pointer('pointerup',9);
    // Ordinary throws land in under a second. Start just before the apex.
    physics.state.z=physics.state.radius+(pointerType==='touch' ? 3 : 4);
    physics.state.vz=0.1;
    tick(6);
    assert.equal(restart.hidden,true);
    tick(8);
    assert.equal(restart.hidden,false);
    tick(30);
    assert.ok(physics.state.vz<0);
    tap();
    tick(15);
    assert.ok(physics.state.vz>0);
    assert.equal(restart.hidden,false);
    tap();
    assert.equal(restart.hidden,true);
    assert.equal(ballHeight.textContent,'0');
    assert.equal(ballPeak.textContent,best);
  });
}


function loadAssets(html,protocol,time) {
  const template=html.match(/<template id="assets">([\s\S]*?)<\/template>/)[1];
  const content={
    querySelector:()=>({getAttribute:()=>template.match(/href="([^"]+)"/)[1]}),
    querySelectorAll:()=>Array.from(template.matchAll(/script src="([^"]+)"/g),
      ([,src])=>({getAttribute:()=>src}))
  };
  const scripts=[];
  let style;
  const document={
    getElementById:()=>({content}), createElement:()=>({}),
    head:{append:link=>{style=link;}},
    body:{hidden:true,append:script=>scripts.push(script)}
  };
  const loader=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  vm.runInNewContext(loader,{document,location:{protocol},Date:{now:()=>time}});
  assert.equal(scripts.length,0);
  style.onload();
  assert.ok(scripts.length>0 && scripts.every(script=>script.async===false));
  assert.equal(document.body.hidden,false);
  return {style,scripts};
}

test('refresh changes all asset URLs together and offline paths stay local',()=>{
  const html=readFileSync(join(__dirname,'..','index.html'),'utf8');
  for (const [protocol,time,suffix] of [['https:',123,'?v=123'],['https:',456,'?v=456'],['file:',789,'']]) {
    const {style,scripts}=loadAssets(html,protocol,time);
    assert.equal(style.href,'./style.css'+suffix);
    assert.equal(scripts.at(-1).src,'./src/game.js'+suffix);
    assert.ok(scripts.every(script=>script.src.endsWith('.js'+suffix)));
  }
});

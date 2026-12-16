import './axisDemo.css';

// Centered joystick axis, following the desktop tunedAxisValue and responseAt.
// The example's game baseline is linear with no inversion or deadzone.
type Point = [number, number];
const byId = <T extends Element = HTMLElement>(id: string) => document.getElementById(id)! as unknown as T;
const input = (id: string) => byId<HTMLInputElement>(id);
const chart = byId<SVGSVGElement>('axis-chart');
const X = (x: number) => 200 + 174 * x;
const Y = (y: number) => 156 - 134 * y;
const percent = (n: number) => Math.round(n * 100) + '%';
const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const initial = (): Point[] => [[.25,.25],[.5,.5],[.75,.75]];
let points = initial();
let mode = 'linear';
let inverted = false;
const sign = () => inverted ? -1 : 1;
const knots = (): Point[] => [[0, 0], ...points, [1, 1]];

function interpolate(x: number, all: Point[]) {
  const i = Math.max(1, all.findIndex(([a]) => a >= x));
  const [a,b] = all[i-1], [c,d] = all[i];
  return b + (d-b) * (x-a) / (c-a);
}

function meter(id: string, value: number) {
  const label = byId(id);
  label.textContent = percent(value);
  label.parentElement!.style.setProperty('--at', (value + 1) * 50 + '%');
}

function refresh(editing?: HTMLInputElement) {
  const raw = input('stick').valueAsNumber / 100;
  const dz = input('deadzone').valueAsNumber / 100;
  const sat = input('saturation').valueAsNumber / 100;
  const exp = input('exponent').valueAsNumber;
  const all = knots();
  const tune = (x: number) => Math.sign(x) * clamp((Math.abs(x) - dz) / (sat - dz));
  const action = (x: number) => {
    const v = Math.abs(x);
    const response = mode === 'custom' ? interpolate(v, all) : mode === 'exponent' ? v ** exp : v;
    return sign() * Math.sign(x) * response;
  };
  const combined = (x: number) => action(tune(x));
  const out = combined(raw);
  meter('raw', raw);
  meter('tuned', tune(raw));
  meter('game-output', raw);
  meter('result', out);
  document.querySelector('output[for="stick"]')!.textContent = percent(raw);
  byId('tip').textContent = raw === 0.06 && dz < 0.06 ? 'Try a 6% deadzone to cancel the simulated drift.'
    : Math.abs(raw) <= dz ? 'Centered. Move the stick beyond the deadzone to see it respond.'
    : Math.abs(raw) >= sat ? 'Full output. Move the stick back toward the center.'
    : 'Lower saturation to reach full output with less travel.';

  for (const [name, value] of Object.entries({deadzone:dz, saturation:sat, exponent:exp})) {
    const field = input(name + '-value');
    if (field !== editing) field.value = value.toFixed(2);
  }
  byId('custom').hidden = mode !== 'custom';
  byId('exponential').hidden = mode !== 'exponent';
  byId('feel').textContent = exp < 1 ? 'Quicker response near center' : exp === 1 ? 'Linear response' : 'Finer control near center';
  document.querySelectorAll<HTMLButtonElement>('.axis-buttons button').forEach(button => {
    const {direction, mode:option, preset} = button.dataset;
    const selected = direction ? direction === (inverted ? 'invert' : 'normal') : option ? option === mode : Number(preset) === exp;
    button.setAttribute('aria-pressed', String(selected));
  });

  // Include every exact breakpoint, even for a narrow deadzone or saturation interval.
  const samples = mode === 'exponent' ? Array.from({length:129},(_,i)=>i/128) : all.map(([x]) => x);
  const path = (xs: number[], fn: (x:number) => number) =>
    [...xs.slice(1).reverse().map(x=>-x), ...xs].map((x,i) =>
      (i ? 'L' : 'M') + X(x).toFixed(2) + ' ' + Y(fn(x)).toFixed(2)).join('');
  byId('action-line').setAttribute('d', path(samples, action));
  byId('response').setAttribute('d', dz || sat < 1 ? path([0,...samples.map(x=>dz+x*(sat-dz)),1], combined) : '');
  byId('zone').setAttribute('x', String(X(-dz)));
  byId('zone').setAttribute('width', String(348*dz));
  byId('saturated').setAttribute('d', 'M26 22H'+X(-sat)+'V290H26Z M374 22H'+X(sat)+'V290H374Z');
  byId('output-label').textContent = inverted ? 'Output (inverted)' : 'Output';
  const x = X(raw), y = Y(out);
  byId('guides').setAttribute('d','M26 '+y+'H'+x+'V290');
  byId('marker').setAttribute('cx',String(x));
  byId('marker').setAttribute('cy',String(y));
  const reading = byId('reading');
  reading.setAttribute('x','374');
  reading.setAttribute('y','14');
  reading.setAttribute('text-anchor','end');
  reading.textContent = percent(raw)+' → '+percent(out);
  byId('handles').style.display = mode === 'custom' ? '' : 'none';
  points.forEach(([a,b],i) => {
    const handle = byId('handles').children[i];
    handle.setAttribute('transform','translate('+X(a)+' '+Y(sign()*b)+')');
    const controls = byId('points').children[i].querySelectorAll('input');
    [a,b,b].forEach((v,j) => { if (controls[j] !== editing) controls[j].value = v.toFixed(2); });
  });
}

function changePoint(i: number, x: number, y: number, editing?: HTMLInputElement) {
  const round = (n: number) => Math.round(n*100)/100;
  points[i] = [clamp(round(x), round((points[i-1]?.[0] ?? 0)+.01), round((points[i+1]?.[0] ?? 1)-.01)), clamp(round(y))];
  refresh(editing);
}

function renderPoints() {
  const handles = byId('handles'), list = byId('points');
  handles.replaceChildren();
  list.replaceChildren();
  points.forEach((_,i) => {
    const row = document.createElement('div');
    row.className = 'axis-point';
    const label = 'Point '+(i+1);
    row.innerHTML = '<input type="number" min="0.01" max="0.99" step="0.01"/>→<input type="number" min="0" max="1" step="0.01"/><input type="range" min="0" max="1" step="0.01"/><button>×</button>';
    row.querySelectorAll('input').forEach((field,j) => {
      field.setAttribute('aria-label', label + [' input',' output',' output slider'][j]);
      field.oninput = () => {
        const v = field.valueAsNumber;
        if (Number.isFinite(v)) changePoint(i, j ? points[i][0] : v, j ? v : points[i][1], field);
      };
      field.onblur = () => refresh();
    });
    const remove = row.querySelector('button')!;
    remove.setAttribute('aria-label','Remove point '+(i+1));
    remove.disabled = points.length === 1;
    remove.onclick = () => { points.splice(i,1); renderPoints(); };
    list.append(row);
    const handle = document.createElementNS(chart.namespaceURI!, 'g') as SVGGElement;
    handle.innerHTML = '<circle r="12" fill="transparent" stroke="none"/><circle r="5"/>';
    handle.onpointerdown = e => { e.preventDefault(); handle.setPointerCapture(e.pointerId); };
    handle.onpointermove = e => {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      const pos = new DOMPoint(e.clientX,e.clientY).matrixTransform(chart.getScreenCTM()!.inverse());
      changePoint(i,(pos.x-200)/174,sign()*(156-pos.y)/134);
    };
    handles.append(handle);
  });
  byId<HTMLButtonElement>('add-point').disabled = points.length >= 99;
  refresh();
}

byId('add-point').onclick = () => {
  const all = knots();
  let at = 1;
  for(let i=2;i<all.length;i++) {
    if (all[i][0]-all[i-1][0] > all[at][0]-all[at-1][0]) at=i;
  }
  const x = Math.round(50*(all[at-1][0]+all[at][0]))/100;
  points.splice(at-1,0,[x,interpolate(x,all)]);
  renderPoints();
};

for(const v of [.5,1,1.5,2,2.5,3,4]) {
  const button = document.createElement('button');
  button.dataset.preset = button.textContent = String(v);
  button.onclick = () => { input('exponent').value = String(v); refresh(); };
  byId('presets').append(button);
}
document.querySelectorAll<HTMLButtonElement>('.sim [data-mode]').forEach(b => {
  b.onclick = () => { mode = b.dataset.mode!; refresh(); };
});
document.querySelectorAll<HTMLButtonElement>('.sim [data-direction]').forEach(b => {
  b.onclick = () => { inverted = b.dataset.direction === 'invert'; refresh(); };
});
input('stick').oninput = () => refresh();
for (const id of ['deadzone','saturation','exponent']) {
  const range = input(id), field = input(id+'-value');
  const sync = (editing?: HTMLInputElement) => {
    if (id === 'deadzone') range.value = String(Math.min(range.valueAsNumber,input('saturation').valueAsNumber-1));
    if (id === 'saturation') range.value = String(Math.max(range.valueAsNumber,input('deadzone').valueAsNumber+1));
    refresh(editing);
  };
  range.oninput = () => sync();
  field.oninput = () => {
    if (!Number.isFinite(field.valueAsNumber)) return;
    range.value = String(field.valueAsNumber * (id === 'exponent' ? 1 : 100));
    sync(field);
  };
  field.onblur = () => refresh();
}
byId('reset').onclick = () => {
  for (const field of document.querySelectorAll<HTMLInputElement>('.sim input[type=range]')) field.value = field.defaultValue;
  mode = 'linear';
  inverted = false;
  points = initial();
  renderPoints();
};
renderPoints();

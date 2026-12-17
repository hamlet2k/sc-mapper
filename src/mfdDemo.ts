// Browser-only sample bindings. The geometry and colors come from the desktop app.
import { layouts, themes } from './mfd-demo.json';

type Model = keyof typeof layouts;
type Key = { input:string; x:number; y:number; w:number; h:number; wire:string; ref?:string; half?:string; detent?:number };
const layout = document.querySelector<HTMLSelectElement>('#mfd-layout')!;
const input = document.querySelector<HTMLSelectElement>('#mfd-input')!;
const action = document.querySelector<HTMLSelectElement>('#mfd-action')!;
const panel = document.querySelector<HTMLElement>('.mfd-demo')!;
const caption = document.getElementById('mfd-caption')!;
const controls = document.getElementById('mfd-keys')!;
const choices = document.getElementById('mfd-themes')!;
const opacity = document.querySelector<HTMLInputElement>('#mfd-opacity')!;
const percent = document.querySelector<HTMLOutputElement>('output[for="mfd-opacity"]')!;
const hub = document.getElementById('mfd-hub')!;
const readout = document.getElementById('mfd-readout')!;
const dials = document.getElementById('mfd-dials')!;
const controlName = document.getElementById('mfd-control')!;

const buttons = [
  'Landing gear','VTOL','Doors','Power','Shields','Lights','Cruise','Decoy','Noise','Scan',
  'Ping','Weapons','Target','Radar','Missiles','Gimbal','Lock','Cycle','Brakes','Quantum',
  'Zoom in','Zoom out','Radar +','Radar −','Flare','Tractor','Speed +','Speed −','Boost',
  'Mining','Salvage','Next mode','Prev mode','Comms','Call ATC','Unlock','Dock','Camera',
  'Headlights','Coupled','NAV mode','Map','Day','Night',
];
const axes = ['Throttle','Zoom','Pitch','Yaw','Roll','Strafe'];
const overrides:Record<Model,Record<number,string>> = {
  apache:{22:'Map',30:'Call ATC',31:'Unlock',32:'Mining',33:'Salvage',34:'Flight'},
  carrier:{48:'Reset view',49:'Radar −',50:'Radar +'},
  cougar:{25:'Brighter',26:'Dimmer'},
  ddi:{21:'Off',22:'Night',23:'Day',24:'Dimmer',25:'Brighter',26:'Zoom out',27:'Zoom in'},
  ampcd:{21:'Night',22:'Day',23:'Radar −',24:'Radar +',25:'Dimmer',26:'Brighter',27:'Zoom out',28:'Zoom in'},
};
const samples = [...new Set([...buttons,...Object.values(overrides).flatMap(Object.values)])].sort();
const edits = new Map<string,string>();
const model = () => layout.value as Model;
const isButton = (c:Key) => c.input.startsWith('button');
const id = (c:Key) => model() + '/' + c.input;
function binding(c:Key) {
  const n = Number(c.input.slice(6));
  const initial = isButton(c) ? overrides[model()][n] ?? buttons[n-1] : c.input === 'x' ? 'Throttle' : 'Zoom';
  return edits.get(id(c)) ?? initial;
}
function nameOf(c:Key) {
  return isButton(c) ? 'Button ' + c.input.slice(6) : c.ref + ' axis';
}

function draw(parent: Element, tag: string, attrs: Record<string, string | number>, label?: string) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name,value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  if (label) el.textContent = label.toUpperCase();
  parent.append(el);
  return el;
}

// Fit each line to the physical key while keeping two-word actions legible.
function lines(parent:Element, label:string, width:number, height:number, size:number, y:number) {
  const parts = label.length * size * .62 > width && !/[+−]$/.test(label) ? label.split(' ') : [label];
  const font = Math.min(size, height / parts.length, width / (.62 * Math.max(...parts.map(p=>p.length))));
  parts.forEach((part,i)=>draw(parent,'text',{'font-size':font,y:y+(i-(parts.length-1)/2)*font+font*.32},part));
}

function render() {
  const cells:Key[] = layouts[model()];
  const selected = cells.find(c=>c.input===input.value)!;
  const label = binding(selected);
  panel.querySelector('svg')!.setAttribute('aria-label',layout.selectedOptions[0].text+' · '+nameOf(selected)+' · '+label);
  controlName.textContent = nameOf(selected).toUpperCase();
  hub.setAttribute('transform',model()==='carrier'?'translate(0 24)':'translate(0 0)');
  readout.replaceChildren();
  lines(draw(readout,'g',{transform:'translate(500 500)'}),label,264,94,42,0);
  controls.replaceChildren();
  for (const c of cells) {
    const {x,y,w,h,wire,ref,half} = c;
    const key = draw(controls,'g',{'data-input':c.input, class:c===selected?'selected':''});
    draw(key,'title',{},nameOf(c)+' · '+binding(c));
    draw(key,'path',{d:wire,fill:'none','pointer-events':'none'});
    const face = draw(key,'g',{transform:'translate('+x+' '+y+')'});
    if (!isButton(c)) {
      draw(face,'circle',{r:w/2});
    } else if (half) {
      draw(face,'path',{d:'M-'+w/2+' '+h/2+'v-'+(h-8)+'q0 -8 8 -8h'+(w-16)+'q8 0 8 8v'+(h-8)+'Z',
        transform:half==='upper'?'rotate(0)':'rotate(180)'});
    } else {
      draw(face,'rect',{x:-w/2,y:-h/2,width:w,height:h,rx:7});
    }
    if (c.detent !== undefined) {
      draw(face,'text',{x:-46,y:5,class:'key-ref'},ref);
      lines(draw(face,'g',{transform:'translate(24 0)'}),binding(c),90,34,19,0);
    } else {
      if (ref) draw(face,'text',{y:!isButton(c)?-21:15-h/2,class:'key-ref'},ref);
      lines(face,binding(c),w-10,h-(ref?23:8),ref?21:25,ref?8:0);
    }
    key.addEventListener('click',()=>{input.value=c.input;selectInput()});
  }
}

function selectInput() {
  const c:Key = layouts[model()].find(cell=>cell.input===input.value)!;
  action.replaceChildren(...(isButton(c)?samples:axes).map(label=>new Option(label,label)));
  action.value=binding(c);
  render();
}

function selectLayout() {
  const cells:Key[] = [...layouts[model()]];
  cells.sort((a,b)=>a.input.localeCompare(b.input,'en',{numeric:true}));
  input.replaceChildren(...cells.map(c=>new Option(nameOf(c)+(isButton(c)&&c.ref?' · '+c.ref:''),c.input)));
  dials.replaceChildren();
  function dial(cx:number,cy:number,r:number) {
    draw(dials,'circle',{cx,cy,r});
    draw(dials,'circle',{cx,cy,r:r*.78,'stroke-dasharray':'3 6',fill:'none'});
    draw(dials,'path',{d:'M'+cx+' '+(cy-r*.76)+'v'+r*.45});
  }
  switch(model()){
    case 'carrier': dial(500,214,27); break;
    case 'apache': dial(739,177,61); break;
    case 'ddi': dial(421,197,61); dial(300,849,27); dial(700,849,27); break;
  }
  selectInput();
}
layout.onchange=selectLayout;
input.onchange=selectInput;
action.onchange=()=>{
  edits.set(model()+'/'+input.value,action.value);
  render();
};
selectLayout();

const palettes = {standard:['Standard','#6ae8ff','#5bcce3','#ffca79'], ...themes};
for (const [id,[name,accent,trim,highlight]] of Object.entries(palettes)) {
  const button=document.createElement('button');
  button.type='button';
  button.textContent=name;
  button.style.setProperty('--swatch',trim);
  button.setAttribute('aria-pressed','false');
  button.onclick=()=>{
    choices.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
    button.setAttribute('aria-pressed','true');
    panel.dataset.theme=id;
    panel.style.setProperty('--accent',accent);
    panel.style.setProperty('--trim',trim);
    panel.style.setProperty('--highlight',highlight);
    caption.textContent=id==='cnou'?'CNOU':name.toUpperCase();
  };
  choices.append(button);
  if (id==='standard') button.click();
}

function updateOpacity() {
  panel.style.setProperty('--mfd-opacity', String(opacity.valueAsNumber / 100));
  percent.value=opacity.value+'%';
}
opacity.addEventListener('input',updateOpacity);
updateOpacity();

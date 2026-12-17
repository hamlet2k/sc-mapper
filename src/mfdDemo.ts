// Static sample of the desktop Cougar geometry and palette table. No game access.
import { keys, themes } from './mfd-demo.json';

const panel = document.querySelector<HTMLElement>('.mfd-demo')!;
const caption = document.getElementById('mfd-caption')!;
const controls = document.getElementById('mfd-keys')!;
const choices = document.getElementById('mfd-themes')!;
const opacity = document.querySelector<HTMLInputElement>('#mfd-opacity')!;
const percent = document.querySelector<HTMLOutputElement>('output[for="mfd-opacity"]')!;

function draw(parent: Element, tag: string, attrs: Record<string, string | number>, label?: string) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name,value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  if (label) el.textContent = label.toUpperCase();
  parent.append(el);
  return el;
}

for (const {x,y,w,h,wire,label,ref,half} of keys) {
  const key = draw(controls, 'g', {});
  draw(key, 'path', {d:wire, fill:'none'});
  const face = draw(key, 'g', {transform:'translate('+x+' '+y+')'});
  if (half) {
    const edge = w/2;
    draw(face, 'path', {
      d:'M-'+edge+' '+h/2+'v-'+(h-8)+'q0 -8 8 -8h'+(w-16)+'q8 0 8 8v'+(h-8)+'Z',
      transform:half==='upper'?'rotate(0)':'rotate(180)',
    });
  } else {
    draw(face, 'rect', {x:-w/2,y:-h/2,width:w,height:h,rx:7});
  }
  if (ref) draw(face, 'text', {y:-18,class:'ref'},ref);
  const lines=label.length>9 ? label.split(' ') : [label];
  lines.forEach((line,i)=>draw(face,'text',{y:(ref?18:8)+(i-(lines.length-1)/2)*24},line));
}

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

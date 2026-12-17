import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const b=await chromium.launch({executablePath:process.env.SC_CHROME_PATH});
try{
 const page=await b.newPage({reducedMotion:'reduce'});page.setDefaultTimeout(7000);
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const url=process.argv[2]||'http://127.0.0.1:4191/';
 await page.goto(url);
 const photos=page.locator('#mfd .mfd-gallery img');
 assert.deepEqual(await photos.evaluateAll(imgs=>imgs.map(img=>img.getAttribute('src'))),
   ['apache','carrier','cougar','ddi'].map(id=>'/showcase/mfd-'+id+'.png'));
 assert.equal(await page.locator('#mfd-layout option').count(),5);
 for (const href of ['https://github.com/hamlet2k/star-controls','https://ko-fi.com/hamlet2k']) {
   const link = page.locator('header a[href="'+href+'"]');
   assert.ok(await link.getAttribute('aria-label'));
   assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
 }
 for(const width of [1360,390,320,406,486,621,801,820,1024]){
   await page.setViewportSize({width,height:800});
   assert.equal(await page.locator('header .nav-links svg:visible').count(),2);
   assert.ok(await page.locator('header .nav-download').isVisible());
   assert.ok(await page.locator('header nav').evaluate(n=>n.scrollWidth<=n.clientWidth+1), 'header fit '+width);
   await page.setViewportSize({width,height:800});
   await page.evaluate(()=>Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode()})));
   const rows=await photos.evaluateAll(imgs=>imgs.map(img=>Math.round(img.getBoundingClientRect().top)));
   assert.equal(new Set(rows).size,width<=800?2:1);
   if(width===1360||width===390) await page.locator('.mfd-gallery').screenshot({path:'.tmp/mfd-gallery-'+width+'.png',style:'header{visibility:hidden}'});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   await page.evaluate(()=>window.scrollTo(0,0));
   if(width===1360||width===390)await page.screenshot({path:'.tmp/showcase-'+width+'.png'});
   if(width===1360||width===390)await page.locator('#mfd').screenshot({path:'.tmp/mfd-'+width+'.png',style:'header{visibility:hidden}'});
   console.log(width,'fits');
 }
 await page.locator('#hidhide').screenshot({path:'.tmp/hidhide.png',style:'header{visibility:hidden}'});
 assert.match(await page.locator('#hidhide').innerText(),/JS1–JS8/);
 assert.equal(await page.locator('a[href="#hidhide"]').count(),1);
 await page.locator('#tour').scrollIntoViewIfNeeded();
 await page.locator('#tour').screenshot({path:'.tmp/demo.png'});
 await page.locator('#opacity').fill('43');assert.equal(await page.locator('.panel').evaluate(e=>getComputedStyle(e).opacity),'0.43');
 const themes=page.locator('#mfd-themes button');
 assert.equal(await themes.count(),19);
 const paths=()=>page.locator('#mfd-keys > g > path').evaluateAll(list=>list.map(el=>el.getAttribute('d')));
 const layout=page.locator('#mfd-layout');
 const input=page.locator('#mfd-input');
 const action=page.locator('#mfd-action');
 const selected=page.locator('#mfd-keys .selected');
 const text=el=>el.locator('text').allTextContents();
 await page.setViewportSize({width:1360,height:900});
 for(const [id,count] of Object.entries({apache:36,carrier:47,cougar:28,ddi:27,ampcd:29})){
   await layout.selectOption(id);
   assert.equal((await paths()).length,count);
   assert.equal(await input.locator('option').count(),count);
   assert.equal(await action.inputValue(),'Landing gear');
   assert.deepEqual(await text(selected),['LANDING','GEAR']);
   assert.equal(await page.locator('#mfd-keys > g').evaluateAll(keys=>keys.every(k=>{
     const face=k.querySelector('g');
     const box=face.firstElementChild.getBBox();
     return [...face.querySelectorAll('text')].every(t=>{
       const b=t.getBBox();
       return b.x>=box.x && b.y>=box.y && b.x+b.width<=box.x+box.width && b.y+b.height<=box.y+box.height;
     });
   })),true,id+' labels fit');
   await page.locator('#mfd').screenshot({path:'.tmp/mfd-'+id+'.png',style:'header{visibility:hidden}'});
   const before=await paths();
   await page.locator('#mfd-keys [data-input="button2"] rect').click();
   assert.equal(await input.inputValue(),'button2');
   await action.selectOption('Headlights');
   assert.equal(await selected.getAttribute('data-input'),'button2');
   assert.deepEqual(await text(selected),['HEADLIGHTS']);
   assert.deepEqual(await text(page.locator('#mfd-readout')),['HEADLIGHTS']);
   assert.deepEqual(await paths(),before);
   await input.selectOption('button1');
   assert.equal(await action.inputValue(),'Landing gear');
 }
 await layout.selectOption('carrier');
 await input.selectOption('button2');
 assert.equal(await action.inputValue(),'Headlights');
 await layout.selectOption('apache');
 await input.selectOption('x');
 await action.selectOption('Pitch');
 assert.equal(await selected.getAttribute('data-input'),'x');
 await input.selectOption('button1');
 const geometry=await paths();
 const colors=new Set();
 await page.locator('#mfd-opacity').fill('35');
 for(const theme of await themes.all()){
   await theme.click();
   assert.equal(await theme.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#mfd-themes [aria-pressed="true"]').count(),1);
   assert.deepEqual(await paths(),geometry);
   colors.add(await page.locator('#mfd-keys > g:not(.selected)').first().evaluate(el=>getComputedStyle(el).stroke));
   assert.equal(await page.locator('#mfd-opacity').inputValue(),'35');
 }
 assert.equal(colors.size,19);
 const lastTheme=await page.locator('.mfd-demo').getAttribute('data-theme');
 await layout.selectOption('carrier');
 assert.equal(await page.locator('.mfd-demo').getAttribute('data-theme'),lastTheme);
 assert.equal(await page.locator('#mfd-opacity').inputValue(),'35');
 await themes.filter({hasText:'Drake'}).click();
 assert.equal(await page.locator('#mfd-caption').textContent(),'DRAKE');
 await page.locator('#mfd').screenshot({path:'.tmp/mfd-drake.png',style:'header{visibility:hidden}'});
 for(const value of [0,35,100,0]) {
   await page.locator('#mfd-opacity').fill(String(value));
   assert.equal(await page.locator('.mfd-demo .backdrop').evaluate(el=>getComputedStyle(el).opacity),String(value/100));
   assert.equal(await page.locator('#mfd-keys text').first().evaluate(el=>getComputedStyle(el).fillOpacity),'1');
   assert.equal(await page.locator('.mfd-demo').getAttribute('data-theme'),'drake');
   assert.equal(await page.locator('output[for="mfd-opacity"]').innerText(),value+'%');
   assert.equal(await page.locator('#opacity').inputValue(),'43');
 }
 await page.locator('#compact').click();assert.ok(await page.locator('.launcher').isVisible());
 await page.locator('.launcher').click();assert.ok(await page.locator('.panel').isVisible());
 await page.locator('#deadzone').fill('6');assert.equal(await page.locator('#result').innerText(),'0%');
 await page.locator('#stick').fill('-53');assert.equal(await page.locator('#result').innerText(),'-50%');
 const check = async (id,value) => assert.equal(await page.locator('#'+id).innerText(),value,id);
 await page.locator('#saturation').fill('80');
 await page.locator('#stick').fill('43');
 await check('tuned','50%');
 await check('game-output','43%');
 await page.locator('[data-mode=exponent]').click();
 await page.locator('[data-preset="2"]').click();
 await check('result','25%');
 await page.locator('#exponent-value').fill('3');
 await check('result','13%');
 await page.locator('#exponent').fill('1');
 await check('result','50%');
 await page.locator('[data-direction=invert]').click();
 await check('result','-50%');
 await page.locator('[data-mode=custom]').click();
 await page.getByLabel('Point 2 output slider').fill('0.33');
 await check('result','-33%');
 await page.getByLabel('Point 2 output',{exact:true}).fill('0.60');
 await check('result','-60%');
 await page.locator('#add-point').click();
 assert.equal(await page.locator('.axis-point').count(),4);
 await page.getByLabel('Remove point 1',{exact:true}).click();
 await page.locator('#axis-chart').scrollIntoViewIfNeeded();
 const point = await page.locator('#handles g').nth(1).boundingBox();
 await page.mouse.move(point.x+point.width/2,point.y+point.height/2);
 await page.mouse.down();
 await page.mouse.move(point.x+point.width/2,point.y+point.height/2-35,{steps:8});
 assert.ok(parseFloat(await page.getByLabel('Point 2 output',{exact:true}).inputValue())<0.5);
 await page.mouse.up();
 await page.locator('#stick').fill('-100');
 await check('result','100%');
 await page.locator('#stick').fill('43');
 for(const width of [1360,390,320,820,1024]) {
   await page.setViewportSize({width,height:900});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   if(width===1360||width===390) await page.locator('.sim').screenshot({path:'.tmp/axis-'+width+'.png',style:'header{visibility:hidden}'});
 }
 await page.locator('#curves').screenshot({path:'.tmp/curvedemo.png'});
 await page.locator('#reset').click();assert.equal(await page.locator('#result').innerText(),'6%');
 for(const detail of await page.locator('details').all()){await detail.locator('summary').click();assert.ok(await detail.locator('p').isVisible())}
 const sample=await page.request.get(new URL('/showcase/reference.png',url).href);
 assert.equal(sample.headers()['content-type'],'image/png');
 assert.equal(await page.locator('a[href$="Star-Controls-setup.exe"]').count(),3);
 assert.deepEqual(errors,[]);console.log('Overlay, curve, FAQ, sample sheet and installer links passed');
}finally{await b.close()}

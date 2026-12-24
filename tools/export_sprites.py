import asyncio, base64, json, os
from playwright.async_api import async_playwright
OUT='./export'
PICKS = [
 # name, category, x0, y0
 ('house_stable','buildings',9.5,25.5),('house_wood_a','buildings',15,25),('house_plaster_a','buildings',20,24.6),('house_shop','buildings',24.6,25.6),
 ('house_plaster_b','buildings',10,19),('house_plaster_c','buildings',16.4,18.6),('house_wood_b','buildings',22,19.6),('barn','buildings',9.6,11.6),
 ('great_hall','buildings',36,10.5),('inn','buildings',35,25.4),('teahouse','buildings',51,24.8),('pavilion_hall','buildings',42,35.4),('longhouse','buildings',36.4,36),
 ('residence','buildings',10.5,48.4),('cottage_a','buildings',22,48.4),('cottage_b','buildings',26.6,49),('cottage_c','buildings',36,48.6),('cottage_d','buildings',41.4,51),('shed','buildings',9.6,36.5),('courtyard_gate','buildings',44,46.4),
 ('gate_tower_y','walls',28,55),('gate_tower_x','walls',55,28),('corner_tower','walls',55,55),('wall_x','walls',12,56),('wall_y','walls',56,12),('wall_x_buttress','walls',14.2,58),('wall_y_buttress','walls',58,14.2),
 ('low_wall_x','walls',9,47),('low_wall_y','walls',20,48),('fence_x','walls',20,10.96),('fence_y','walls',18.96,12),
 ('umbrella','props',13.75,37.75),('stall','props',21.5,40.5),('lantern','props',29.3,29.3),('lantern_rack','props',43.5,29.6),('crate','props',15.5,39.3),('barrel','props',19.4,27.7),('stone_lion','props',40.75,20.35),('well','props',20.4,20.6),('cart','props',11,23.6),('dock','props',14,3.6),('ladder','props',12.25,58.02),
 ('tree_willow','trees',11.3,7.3),('tree_palm','trees',35.4,11.2),('tree_round','trees',12.8,16.8),('tree_dark','trees',18.3,16.4),('tree_blossom','trees',10.3,53.3),('tree_fruit','trees',21.3,23.4),
]
JS = r"""
(picks) => {
  const res = [];
  const trim = (c) => { const g=c.getContext('2d'), w=c.width, h=c.height, d=g.getImageData(0,0,w,h).data; let x0=w,y0=h,x1=-1,y1=-1; for(let y=0;y<h;y++)for(let x=0;x<w;x++) if(d[(y*w+x)*4+3]){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; } if(x1<0) return null; const o=document.createElement('canvas'); o.width=x1-x0+1; o.height=y1-y0+1; o.getContext('2d').drawImage(c,-x0,-y0); return {c:o,x0,y0}; };
  const emit = (name, cat, canvas, bx, by, o, extra) => { const t=trim(canvas); if(!t) return; const p=P(o.x0,o.y0); res.push(Object.assign({name, category:cat, png:t.c.toDataURL('image/png'), w:t.c.width, h:t.c.height, ax:bx+t.x0-p[0], ay:by+t.y0-p[1], fw:+(o.x1-o.x0).toFixed(2), fh:+(o.y1-o.y0).toFixed(2)}, extra||{})); };
  for (const [name,cat,x,y] of picks) { let best=null,bd=1e9; for(const o of order){ if(o.live||!o.spr) continue; const d=Math.abs(o.x0-x)+Math.abs(o.y0-y); if(d<bd){bd=d;best=o;} } emit(name,cat,best.spr,best.bb[0],best.bb[1],best,{match:+bd.toFixed(2)}); }
  // bush
  { const o=order.find(o=>o.sway===.03); emit('bush','trees',o.spr,o.bb[0],o.bb[1],o); }
  // live vector objects: one clean frame each, palettised
  const live = (name, o, prep) => { if(prep) prep(); const c=document.createElement('canvas'); c.width=o.bb[2]-o.bb[0]; c.height=o.bb[3]-o.bb[1]; const g=c.getContext('2d'); g.lineJoin='round'; g.translate(-o.bb[0],-o.bb[1]); o.draw(g,0); quantize(g,c.width,c.height,LUTQ,0,0,0); emit(name,'siege',c,o.bb[0],o.bb[1],o); };
  const lives=order.filter(o=>o.live);
  live('battering_ram_y', lives.find(o=>!o.dyn&&Math.abs(o.x0-30.9)<.2&&Math.abs(o.y0-59.5)<.2));
  live('battering_ram_x', lives.find(o=>!o.dyn&&Math.abs(o.x0-59.5)<.2&&Math.abs(o.y0-30.9)<.2));
  live('catapult_y', lives.find(o=>Math.abs(o.x0-19.2)<.2&&Math.abs(o.y0-60.9)<.2));
  live('catapult_x', lives.find(o=>Math.abs(o.x0-60.9)<.2&&Math.abs(o.y0-19.2)<.2));
  for (const [nm,ax] of [['siege_tower_y','y'],['siege_tower_x','x']]) { const tw=towers.find(t=>t.ax===ax); const o=tw.o; live(nm,o,()=>{ tw.alpha=1; tw.burn=0; tw.bridge=0; tw.a=61; tw.men=null; if(ax==='y'){o.y0=61;o.y1=62.6;}else{o.x0=61;o.x1=62.6;} }); }
  { const o=lives.find(o=>o.zt===4&&Math.abs(o.x0-9.42)<.2); if(o) live('flag_red',o); }
  // boats
  for (const [nm,b] of [['boat_sampan',{x:20,y:3,v:0,ph:0}],['boat_junk',{x:20,y:3,v:0,ph:0,big:true}]]) { const c=document.createElement('canvas'); c.width=400;c.height=300; const g=c.getContext('2d'); const p=P(20,3); g.translate(200-p[0],220-p[1]); const v=b.v; drawBoat(g,b,Math.PI/3.4*0); quantize(g,400,300,LUTQ,0,0,0); emit(nm,'boats',c,p[0]-200,p[1]-220,{x0:20,y0:3,x1:20,y1:3}); }
  return res;
}
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':800,'height':600})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8765/prototype/index.html')
        await pg.wait_for_function('typeof ready!=="undefined" && ready', timeout=60000)
        await pg.evaluate('animate=false')
        res = await pg.evaluate(JS, [list(x) for x in PICKS])
        man={}
        for r in res:
            d=f"{OUT}/{r['category']}"; os.makedirs(d,exist_ok=True)
            open(f"{d}/{r['name']}.png",'wb').write(base64.b64decode(r['png'].split(',')[1]))
            man[r['name']]={'file':f"{r['category']}/{r['name']}.png",'category':r['category'],'w':r['w'],'h':r['h'],'ax':round(r['ax']),'ay':round(r['ay']),'fw':r['fw'],'fh':r['fh']}
            if r.get('match',0)>0.6: print('WEAK MATCH',r['name'],r['match'])
        json.dump(man,open(f'{OUT}/sprites.json','w'),indent=1)
        print(len(man),'sprites',errs)
        await b.close()
asyncio.run(main())

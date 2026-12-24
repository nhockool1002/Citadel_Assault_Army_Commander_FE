# Dress the CC0 greyscale mannequins (nb3-pixel-character-craft, mannequins/ = CC0) in period costumes by code.
import sys, json
from PIL import Image
SRC = sys.argv[1]
L, D, M, O = (216,220,227), (94,98,107), (156,160,166), (18,18,22)
OUT = (38,26,40)
def hx(c): c=c.lstrip('#'); return tuple(int(c[i:i+2],16) for i in (0,2,4))
def load(arch): return Image.open(f'{SRC}/mannequins/{arch}/iso8/walk.png').convert('RGBA')

def dress(src, cell, row, fr, spec):
    px = src.load(); W = cell
    g = [[None]*W for _ in range(W)]
    for y in range(W):
        for x in range(W):
            p = px[fr*cell+x, row*cell+y]
            if p[3]: g[y][x] = p[:3]
    out = [[None]*W for _ in range(W)]
    # head = flood fill of M from topmost M pixel
    top = next(((x,y) for y in range(W) for x in range(W) if g[y][x]==M), None)
    head=set(); st=[top]
    while st:
        x,y=st.pop()
        if (x,y) in head or not (0<=x<W and 0<=y<W) or g[y][x]!=M: continue
        head.add((x,y)); st += [(x+1,y),(x-1,y),(x,y+1),(x,y-1)]
    hx0=min(x for x,y in head); hx1=max(x for x,y in head); hy0=min(y for x,y in head); hy1=max(y for x,y in head)
    cx=(hx0+hx1)//2; hw=hx1-hx0+1; hh=hy1-hy0+1
    eyes={(x,y) for y in range(hy0+2,hy1) for x in range(hx0+1,hx1) if g[y][x]==O and (x-1,y) in head or g[y][x]==O and (x+1,y) in head and (x,y-1) in head}
    eyes={(x,y) for (x,y) in eyes if hy0+3<=y<=hy1-2 and hx0+1<x<hx1-1}
    pel=[(x,y) for y in range(hy1+1,W) for x in range(W) if g[y][x]==M]
    hip = max(y for x,y in pel)+1 if pel else hy1+12
    feet = max(y for y in range(W) for x in range(W) if g[y][x])
    face = {0:0,1:1,2:1,3:1,4:0,5:-1,6:-1,7:-1}[row]; back = row in (3,4,5)
    k=spec['kind']; skin=hx(spec.get('skin','#eab98c')); skd=hx('#c98a66'); hair=hx(spec.get('hair','#1a1420')); hairl=hx(spec.get('hairl','#3b2a3a'))
    c1,c1d=hx(spec['c1']),hx(spec['c1d']); c2,c2d=hx(spec.get('c2','#5a3d2c')),hx(spec.get('c2d','#3d2a26')); c3=hx(spec.get('c3','#3b2a3a'))
    long = k in ('scholar','lady','monk','merchant','elder')
    for y in range(W):
        for x in range(W):
            p=g[y][x]
            if p is None: continue
            if (x,y) in head:
                ry=y-hy0; rx=x-hx0; col=skin
                if k=='monk': col = skd if ry<2 else skin
                else:
                    cover = ry < hh*0.38
                    if back: cover = True
                    elif face==0: cover = cover or ((rx<2 or rx>=hw-2) and ry<hh*0.7)
                    else:
                        depth = 4 if row in (1,7) else 6
                        bx = rx if face>0 else hw-1-rx
                        cover = cover or bx<depth
                    if back and row!=4 and not k in('guard',):
                        bx = hw-1-rx if face>0 else rx
                        if bx<2 and hh*0.45<ry<hh*0.85: cover=False
                    if cover: col = hairl if (ry in (1,2) and abs(x-cx)<4 and not back) else hair
                out[y][x]=col
            elif (x,y) in eyes: out[y][x]=hx('#2a1c2c')
            elif p==O: out[y][x]=OUT
            elif y<hip:
                if p==M: out[y][x]=c3
                else: out[y][x]=c1 if p==L else c1d
            else:
                out[y][x]=c2 if p==L else c2d
    # shoes
    for x in range(W):
        ys=[y for y in range(hip,W) if out[y][x] in (c2,c2d)]
        for y in ys[-2:]:
            if y>=feet-3: out[y][x]=hx('#2a1c2c')
    if k in ('guard','enemy'):   # lamellar armour bands on the torso
        for y in range(hy1+2,hip):
            for x in range(W):
                if out[y][x] in (c1,c1d) and (y-hy1)%3==0: out[y][x]=hx(spec['band'])
    if long:
        flare_k = 1.6 if k=='lady' else 1.0
        bottom = feet-2
        prev=None
        for y in range(hip, bottom+1):
            xs=[x for x in range(W) if g[y][x] is not None and abs(x-cx)<=9]
            if not xs: continue
            fl=int((y-hip)*flare_k/5)
            a,b=min(xs)-fl,max(xs)+fl
            if prev:  # keep the hem from shrinking too fast between rows
                a=min(a,prev[0]+1); b=max(b,prev[1]-1)
            prev=(a,b)
            for x in range(a,b+1):
                if x in(a,b) or y==bottom: out[y][x]=OUT
                else:
                    t=(x-a)/max(1,b-a)
                    out[y][x]= c1d if t>0.68 else c1
            if 'trim' in spec and y==bottom-1:
                for x in range(a+1,b): out[y][x]=hx(spec['trim'])
    def put(x,y,c):
        if 0<=x<W and 0<=y<W: out[y][x]=hx(c) if isinstance(c,str) else c
    def rect(x0,y0,x1,y1,c):
        for y in range(y0,y1+1):
            for x in range(x0,x1+1): put(x,y,c)
    sc = cell/48
    if k in ('peasant','porter'):
        hgt=max(4,round(7*sc)); half=round(11*sc)
        for i in range(hgt):
            w=round(1+(half-1)*i/(hgt-1)); y=hy0-3+i
            for x in range(cx-w,cx+w+2):
                edge = x in (cx-w,cx+w+1) or i==hgt-1
                put(x,y, OUT if edge else ('#be8f52' if x>cx+w*0.35 else '#e3c078'))
        put(cx,hy0-4,OUT); put(cx+1,hy0-4,OUT)
    if k=='scholar':
        rect(cx-4,hy0-3,cx+5,hy0+1,'#1a1420'); rect(cx-2,hy0-5,cx+3,hy0-3,'#1a1420'); rect(cx-1,hy0-4,cx+1,hy0-2,'#3b2a3a')
        if row in (0,4): rect(cx-9,hy0,cx+10,hy0,'#1a1420')
        elif row in (2,6): rect(cx-2,hy0,cx+3,hy0,'#1a1420')
        else: rect(cx-7,hy0,cx+8,hy0,'#1a1420')
    if k=='lady':
        for dy in range(-5,0):
            w=3 if dy in(-4,-3,-2) else 2
            rect(cx-w+1,hy0+dy,cx+w,hy0+dy,hair)
        put(cx,hy0-4,hairl); put(cx+3,hy0-3,'#dc5a34'); put(cx+4,hy0-4,'#ffd96a')
        if back: rect(cx-4,hy1,cx+5,hy1+7,hair); rect(cx-4,hy1+8,cx+5,hy1+8,OUT)
        elif face==0: rect(hx0,hy1-3,hx0+1,hy1+4,hair); rect(hx1-1,hy1-3,hx1,hy1+4,hair)
        else:
            bx=hx0 if face>0 else hx1-2
            rect(bx,hy1-3,bx+2,hy1+6,hair)
    if k=='merchant':
        for (x,y) in head:
            if y-hy0<hh*0.42: out[y][x]=hx(spec['hat'])
        rect(hx0,hy0+int(hh*0.42),hx1,hy0+int(hh*0.42),'#3d2a26'); rect(cx,hy0-2,cx+1,hy0-1,'#c9a03a')
    if k=='elder':
        rect(cx-1,hy0-3,cx+2,hy0-1,hair)
        if not back:
            bxc = cx + (3*face)
            for i in range(5): rect(bxc-(2-i//2),hy1-1+i,bxc+(2-i//2)+1,hy1-1+i,'#f4efe2')
    if k=='child':
        rect(hx0,hy0-2,hx0+2,hy0,hair); rect(hx1-2,hy0-2,hx1,hy0,hair); put(hx0+1,hy0-2,'#dc5a34'); put(hx1-1,hy0-2,'#dc5a34')
    if k in ('guard','enemy'):
        helm=hx(spec['helm']); helml=hx(spec['helml'])
        for (x,y) in head:
            ry=y-hy0; rx=x-hx0
            if out[y][x]==hair or out[y][x]==hairl or ry<hh*0.5: out[y][x]= helml if (ry<3 and abs(x-cx)<3) else helm
        rect(hx0-1,hy0+int(hh*0.5),hx1+1,hy0+int(hh*0.5),OUT)
        rect(cx,hy0-4,cx+1,hy0-1,spec['plume']); put(cx,hy0-5,OUT); put(cx+1,hy0-5,OUT)
    if k=='porter':
        py=hy1+2; sw=[0,1,1,0,0,-1,-1,0][fr]
        if row in (2,6): ends=[(cx-5,-2),(cx+6,3)]
        elif row in (1,5): ends=[(cx-11,-3),(cx+12,3)]
        elif row in (3,7): ends=[(cx-11,3),(cx+12,-3)]
        else: ends=[(cx-13,0),(cx+14,0)]
        (xa,da),(xb,db)=ends
        n=xb-xa
        for i in range(n+1):
            x=xa+i; y=py+round(da+(db-da)*i/n)
            if out[y][x] is None or abs(x-cx)>5: put(x,y,'#7a5433'); 
        for (xe,de),col in zip(ends,('#8fb552','#f08a2c')):
            bx=xe+sw; by=py+de+7
            put(xe,py+de+1,OUT); put(xe,py+de+2,OUT); put(bx,py+de+3,OUT); put(bx,py+de+4,OUT);put(bx,py+de+5,OUT)
            rect(bx-3,by,bx+3,by+3,'#be8f52'); rect(bx-3,by+4,bx+3,by+4,OUT); rect(bx-2,by-1,bx+2,by-1,col)
            for yy in range(by,by+4): put(bx-4,yy,OUT); put(bx+4,yy,OUT)
    return out

SPECS=[]
def add(kind,arch='cozy_48',**kw): SPECS.append(dict(kind=kind,arch=arch,**kw))
for c1,c1d,c3 in [('#4a6494','#2f3f66','#f4efe2'),('#f4efe2','#d9d6cc','#2f3f66'),('#3f7a70','#24333a','#c9a03a'),('#7a4f86','#4a2f5a','#f4efe2')]: add('scholar',c1=c1,c1d=c1d,c3=c3)
for c1,c1d,c3,tr in [('#d68494','#a8566a','#f4efe2','#f2b8bc'),('#7fb8a4','#3f7a70','#f4efe2','#f4efe2'),('#ffd96a','#f7b23e','#b8352a','#f08a2c'),('#7a4f86','#4a2f5a','#f2b8bc','#d68494'),('#f4efe2','#d9d6cc','#b8352a','#dc5a34')]: add('lady',c1=c1,c1d=c1d,c3=c3,trim=tr)
for c1,c1d in [('#9c6f3e','#7a5433'),('#66793a','#4a6238'),('#86767a','#645866')]: add('peasant',c1=c1,c1d=c1d,c3='#3d2a26')
for c1,c1d in [('#9f7d55','#7d5f42'),('#4a6238','#34493a')]: add('porter',c1=c1,c1d=c1d,c3='#3d2a26')
for c1,c1d,hat in [('#7a4f86','#4a2f5a','#8c2426'),('#8c2426','#5c1a22','#1f2740'),('#3f7a70','#24333a','#5c1a22')]: add('merchant',c1=c1,c1d=c1d,c3='#c9a03a',hat=hat,trim='#c9a03a')
for c1,c1d in [('#f08a2c','#be8f52'),('#b8352a','#8c2426')]: add('monk',c1=c1,c1d=c1d,c3='#7a5433')
for c1,c1d in [('#f7b23e','#f08a2c'),('#dc5a34','#b8352a'),('#7fb8a4','#3f7a70')]: add('child',arch='chibi_32',c1=c1,c1d=c1d,c2='#2f3f66',c2d='#1f2740',c3='#f4efe2')
for c1,c1d in [('#a8958c','#86767a'),('#645866','#4a3f4f')]: add('elder',c1=c1,c1d=c1d,c3='#3b2a3a',hair='#d9d6cc',hairl='#f4efe2')
add('guard',c1='#b8352a',c1d='#8c2426',band='#5c1a22',c2='#5a3d2c',c2d='#3d2a26',c3='#c9a03a',helm='#645866',helml='#a8958c',plume='#dc5a34')
add('enemy',c1='#2f3f66',c1d='#1f2740',band='#1a1420',c2='#3b2a3a',c2d='#2a1c2c',c3='#4a6494',helm='#2a1c2c',helml='#4a3f4f',plume='#f4efe2')
add('enemy',c1='#8c2426',c1d='#5c1a22',band='#c9a03a',c2='#3b2a3a',c2d='#2a1c2c',c3='#c9a03a',helm='#c9a03a',helml='#ffd96a',plume='#dc5a34')

COLS=7; ROWS=(len(SPECS)+COLS-1)//COLS
atlas=Image.new('RGBA',(COLS*384,ROWS*384),(0,0,0,0)); ap=atlas.load()
srcs={a:load(a) for a in {s['arch'] for s in SPECS}}
index={}
for i,s in enumerate(SPECS):
    cell=48 if s['arch']=='cozy_48' else 32
    ox,oy=(i%COLS)*384,(i//COLS)*384
    offx,offy=(0,0) if cell==48 else (8,13)
    for row in range(8):
        for fr in range(8):
            o=dress(srcs[s['arch']],cell,row,fr,s)
            for y in range(cell):
                for x in range(cell):
                    if o[y][x] is not None:
                        X,Y=ox+fr*48+x+offx, oy+row*48+y+offy
                        if 0<=X-ox-fr*48<48 and 0<=Y-oy-row*48<48: ap[X,Y]=o[y][x]+(255,)
    index.setdefault(s['kind'],[]).append(i)
atlas.save('chars.png')
palettes=[{'c1':s['c1'],'c1d':s['c1d'],'c2':s.get('c2','#5a3d2c'),'c2d':s.get('c2d','#3d2a26'),'hair':s.get('hair','#1a1420'),'hairl':s.get('hairl','#3b2a3a')} for s in SPECS]
json.dump({'cols':COLS,'index':index,'palettes':palettes},open('chars.json','w'))
print(atlas.size,index)
# preview: frame 1 of dirs S, SE, E, NE, N for each variant
pv=Image.new('RGBA',(len(SPECS)*50,5*50),(102,121,58,255))
for i,s in enumerate(SPECS):
    for j,row in enumerate((0,1,2,3,4)):
        pv.alpha_composite(atlas.crop(((i%COLS)*384+48,(i//COLS)*384+row*48,(i%COLS)*384+96,(i//COLS)*384+row*48+48)),(i*50+1,j*50+1))
pv=pv.resize((pv.width*2,pv.height*2),Image.NEAREST); pv.save('chars_preview.png')

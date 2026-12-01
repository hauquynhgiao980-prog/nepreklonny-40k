"""Потоки воздуха в коридоре блока после удара: прозрачный тайл-петля. Воздух тянет на восток, к гермодвери, и в щели двери камеры IV.
Каждая частица идёт по своей линии тока; петля замыкается сдвигом фазы, шва нет."""
import cv2, numpy as np, subprocess, sys, math
rng=np.random.default_rng(7)
X0,Y0,X1,Y1=424,1690,6936,2362            # тайл на карте: пол коридора от западной стены до щели гермодвери
S=0.5; W,H=int((X1-X0)*S),int((Y1-Y0)*S)  # 3256×336
FPS,T=30,8.0; NF=int(FPS*T)
FL0,FL1=1712,2338                         # кромки пола с запасом
SINK=[((6930.0,2028.0),1.0,150.0),((6395.0,1694.0),0.55,105.0)]   # сток: точка, сила, полуширина щели
U0=520.0                                  # px/с вдали от стоков

def vel(p):
    d=np.array([1.0,0.0]); boost=0.0
    for (s,w,_) in SINK:
        r=np.array(s)-p; dist=max(np.hypot(*r),1.0); f=w/(1.0+(dist/650.0)**2)
        d+= r/dist*f*3.2; boost=max(boost,f)
    n=np.hypot(*d); return d/n*U0*(1.0+2.4*boost)

def path(p0,life,dt=1/60):
    pts=[np.array(p0,float)]; t=0.0
    while t<life:
        p=pts[-1]; v=vel(p); q=p+v*dt
        q[1]=min(max(q[1],FL0),FL1)
        pts.append(q); t+=dt
        if any(np.hypot(*(np.array(s)-q))<38 for (s,_,_) in SINK) or q[0]>X1-6: break
    return np.array(pts), (len(pts)-1)*dt

P=[]
def spawn(kind,n):
    for _ in range(n):
        # гуще к востоку: там тянет сильнее
        x=X0+ (X1-X0-200)*rng.random()**0.72; y=rng.uniform(FL0+8,FL1-8)
        life=rng.uniform(1.1,3.2) if kind!='wisp' else rng.uniform(2.4,4.5)
        pts,dur=path((x,y),life)
        if dur<0.35: continue
        P.append(dict(kind=kind,pts=pts,dur=dur,ph=rng.uniform(0,T),a=rng.uniform(0.35,1.0),w=rng.uniform(0.8,1.9),blur=rng.uniform(0.045,0.10)))
spawn('streak',300); spawn('wisp',46); spawn('bit',26)

def at(pr,tau):
    i=tau*60.0; k=int(i); pts=pr['pts']
    if k>=len(pts)-1: return pts[-1]
    return pts[k]+(pts[k+1]-pts[k])*(i-k)
def env(tau,dur): return min(1.0,tau/0.25,(dur-tau)/0.3)

def frame(fi):
    t=fi/FPS
    a=np.zeros((H,W),np.float32); soft=np.zeros((H//4,W//4),np.float32); dark=np.zeros((H,W),np.float32)
    for pr in P:
        tau=(t-pr['ph'])%T
        if tau>=pr['dur']: continue
        e=max(0.0,env(tau,pr['dur']))*pr['a']
        p1=at(pr,tau); p0=at(pr,max(0.0,tau-pr['blur']*(2.2 if pr['kind']=='wisp' else 1.0)))
        q0=((p0[0]-X0)*S,(p0[1]-Y0)*S); q1=((p1[0]-X0)*S,(p1[1]-Y0)*S)
        if pr['kind']=='streak':
            cv2.line(a,(int(q0[0]*16),int(q0[1]*16)),(int(q1[0]*16),int(q1[1]*16)),float(0.62*e),max(1,int(round(pr['w']))),cv2.LINE_AA,4)
        elif pr['kind']=='wisp':
            cv2.line(soft,(int(q0[0]*4),int(q0[1]*4)),(int(q1[0]*4),int(q1[1]*4)),float(0.5*e),int(3+pr['w']*2),cv2.LINE_AA,4)
        else:
            ang=tau*9+pr['ph']; c=(q1[0],q1[1]); r=1.6+pr['w']
            b=(c[0]+math.cos(ang)*r,c[1]+math.sin(ang)*r); cc=(c[0]-math.cos(ang)*r,c[1]-math.sin(ang)*r)
            cv2.line(dark,(int(b[0]*16),int(b[1]*16)),(int(cc[0]*16),int(cc[1]*16)),float(0.85*e),2,cv2.LINE_AA,4)
    a=cv2.GaussianBlur(a,(0,0),0.9)
    soft=cv2.GaussianBlur(soft,(0,0),3.2); soft=cv2.resize(soft,(W,H),interpolation=cv2.INTER_CUBIC)*0.42
    light=np.clip(a+soft,0,1)
    al=np.clip(light+dark*(1-light),0,1)
    # цвет: светлый холодный у струй, тёмный у сора; прямой (не предумноженный) альфа-канал
    rgb=np.empty((H,W,3),np.float32); k=np.where(al>1e-4,light/np.maximum(al,1e-4),1.0)[...,None]
    rgb[:]=np.array([222,232,240],np.float32)*k+np.array([40,36,34],np.float32)*(1-k)
    return np.dstack([rgb,al[...,None]*255]).astype(np.uint8)   # RGBA

if __name__=='__main__':
    out=sys.argv[1]
    ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
        '-c:v','libvpx-vp9','-pix_fmt','yuva420p','-b:v','0','-crf','32','-row-mt','1','-auto-alt-ref','0','-an',out+'.tmp.webm'],stdin=subprocess.PIPE)
    keep={}
    for fi in range(NF):
        f=frame(fi); ff.stdin.write(f.tobytes())
        if fi in (0,60,NF-1): keep[fi]=f
    ff.stdin.close(); ff.wait()
    import os; os.replace(out+'.tmp.webm',out)
    np.save('keep.npy',keep,allow_pickle=True)
    print('частиц',len(P),'кадров',NF,'размер',W,H, 'покрытие альфы в кадре 60: %.3f'%(keep[60][...,3]>20).mean())

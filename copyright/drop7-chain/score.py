import os, numpy as np
rng=np.random.RandomState(712)
sr=48000
beat=.54
L=round(128*beat*sr)
dry,room,echo=[np.zeros((2,L)) for _ in range(3)]
sin,exp,pi=np.sin,np.exp,np.pi
def add(bus,a,t,pan):
    i=round(t*sr)%L
    n=min(len(a),L-i)
    for k,g in enumerate([np.sqrt(1-pan),np.sqrt(1+pan)]):
        bus[k,i:i+n]+=a[:n]*g
        if n<len(a):bus[k,:len(a)-n]+=a[n:]*g
def mix(a,at,level,pan=0,send=.1,delay=0):
    a=a*level*rng.uniform(.945,1.055)
    a[-250:]*=np.linspace(1,0,250)
    start=at*beat + (.015 if (at*2)%2==1 else 0)
    add(dry,a,start,pan)
    if send:add(room,a,start,pan*-.6) if send==1 else add(room,a*send,start,pan*-.6)
    if delay:add(echo,a*delay,start,pan)
def tone(at,n,dur,vol,kind,pan=0):
    f=440*2**((n-69)/12)
    l=dur*beat
    t=np.arange(int((l+(.19 if kind=='bass' else 1.12))*sr))/sr
    x=t*(2*pi*f)
    rel=lambda r:exp(-np.maximum(t-l,0)*r)
    if kind=='bell':
        phase=x+.07*sin(2*pi*4.8*t)*np.minimum(1,t*3)
        a=sin(phase+.42*exp(-13*t)*sin(x*2.003))+.36*sin(2.001*x)*exp(-7*t)+.18*sin(3.987*x)*exp(-18*t)+.07*sin(6.036*x)*exp(-29*t)
        env=(1-exp(-370*t))*(.62*exp(-4.3*t)+.38*exp(-1.5*t))*rel(7)
        mix(a*env,at,vol,pan,.27,.25)
    if kind=='keys':
        a=sin(x+.9*exp(-8*t)*sin(x*2))+.28*sin(.9983*x)+.22*sin(2.001*x)*exp(-3*t)
        env=(1-exp(-125*t))*(.72*exp(-3.3*t)+.28*exp(-.9*t))*rel(11)
        mix(a*env,at,vol,pan,.22)
    if kind=='pad':
        a=sin(.998*x+.3)+sin(1.002*x)+.32*sin(x*2+.6)
        mix(a*(1-exp(-4.5*t))*rel(4.6),at,vol,pan,.44)
    if kind=='bass':
        x=x+.55*(1-exp(-43*t))
        a=np.tanh(1.35*sin(x)+.47*sin(2*x)*exp(-1.65*t)+.28*sin(3*x)*exp(-4*t)+.08*sin(x*5)*exp(-12*t))
        mix(a*(1-exp(-210*t))*exp(-1.6*t)*rel(32),at,vol,0,.026)
    if kind=='plink':
        a=sin(x+.24*sin(x*3.00)*exp(-12*t))+.22*sin(x*2.005)
        mix(a*(1-exp(-540*t))*exp(-10*t)*rel(11),at,vol,pan,.35,.37)
def drum(at,kind,vol,pan=0):
    t=np.arange(int(.34*sr))/sr
    noise=rng.randn(len(t))
    if kind=='kick':
        x=2*pi*(53*t+3.1*(1-exp(-34*t)))
        a=sin(x+.11*sin(x))*exp(-15*t)+.036*noise*exp(-135*t)
        mix(a*(1-exp(-720*t)),at,vol,0,.03)
    if kind=='hat':
        s=np.diff(noise,prepend=0)
        mix((s+.4*np.roll(s,1))*exp(-42*t)*(1-exp(-980*t)),at,vol,pan,.12)
    if kind=='snap':
        s=noise-np.roll(noise,3)
        body=sin(2*pi*(302*t+.27*(1-exp(-120*t))))*exp(-61*t)
        a=.53*body+.32*s*(exp(-44*t)+.8*exp(-64*np.abs(t-.012))+.52*exp(-90*np.abs(t-.022)))
        mix(a*(1-exp(-950*t)),at,vol,pan,.36)
# Root, upper voices and passing bass. 16 half-beat slots per two bars.
ch={
'C':(36,[52,55,59,62],43),'G/B':(35,[50,55,57,62],38),'Am':(33,[48,55,59,64],40),'Em':(40,[50,55,59,64],47),
'F':(41,[52,55,57,60],36),'Dm':(38,[53,57,60,64],45),'G':(31,[53,57,59,64],38),'G4':(31,[53,55,57,60],38),
'F#':(42,[52,57,60,64],45),'E7':(40,[50,56,59,64],35),'Bb':(34,[50,53,57,60],41),'C/E':(40,[48,55,57,62],43)}
harmony='C G/B Am Em F C/E Dm G C G/B Am Em F F# G4 G F Em Dm Am Bb F E7 Am F Em Dm G C Am Dm G'.split()
# Each phrase breathes over the bar line. Beat, pitch, held beats.
A=[[(0,64,.55),(.75,67,.23),(1,69,.65),(2,67,.33),(2.5,62,.88)],
   [(.5,59,.42),(1,62,.5),(1.75,64,.32),(2.5,67,1)],
   [(0,72,.72),(1,71,.34),(1.5,69,.95),(3,64,.45),(3.5,62,.33)],
   [(0,59,1.28),(2.5,55,.31),(3,59,.5)],
   [(.5,60,.47),(1,64,.36),(1.5,67,.43),(2.25,69,.28),(2.5,67,.87)],
   [(0,64,1.11),(1.5,62,.37),(2,60,.82)],
   [(0,57,.58),(.75,60,.2),(1,64,.65),(2,62,.51),(3,57,.4)],
   [(.5,59,.4),(1,62,.55),(2,67,.73),(3.5,62,.28)]]
B=[[(0,69,1.21),(1.5,72,.41),(2,76,.73),(3,74,.36)],[(0,71,1.53),(2.5,67,.6)],[(0,65,.82),(1,64,.47),(1.5,62,1.2),(3,57,.46)],
    [(.5,60,.45),(1,64,1.33)],[(0,65,.47),(.75,69,.22),(1,72,1.15),(2.5,69,.57),(3.5,65,.32)],
    [(0,64,1.31),(2,60,.64),(3,57,.47)],[(0,59,.35),(.5,64,.4),(1,68,.4),(1.5,71,1.04),(3,68,.36)],
    [(0,69,1.57),(2.5,64,.39),(3,67,.47)]]
mel=A+A[:2]+[[(0,72,.68),(1,76,.5),(1.5,74,.5),(2.25,72,.24),(2.5,69,.9)],[(0,67,1.25),(2,64,.47),(2.5,62,.77)]]+A[4:5]+[[(0,64,.77),(1.5,60,.55),(2.5,57,.75)],[(0,55,.48),(.75,57,.22),(1,60,.5),(2,62,1.12)],[(.5,59,.29),(1,62,1.32)]]+B+[A[4],A[5],A[6],A[7],A[0],[(.5,64,.42),(1,67,.61),(2,72,.94),(3.5,69,.28)],[(0,65,.71),(1,64,.49),(1.5,62,.69),(2.5,57,.67)],[(0,59,.43),(.75,62,.23),(1,67,.92),(3,62,.23),(3.5,64,.22)]]
for bar,sym in enumerate(harmony):
    b=bar*4
    root,notes,fifth=ch[sym]
    bridge=16<=bar<20
    for ix,n in enumerate(notes):
        if bar%8 in (2,3,6,7) or 12<=bar<25:
            tone(b-.06,n,3.8,.025 if bridge else .017,'pad',[-.62,.50,-.45,.65][ix])
    for offset,v,d in ([(0,.069,2.4),(3,.044,.48)] if bridge else [(0,.063,1.1),(1.5,.047,.45),(2.75,.041,.72)] if bar%2==0 else [(.5,.060,.74),(2,.048,.8),(3.5,.032,.32)]):
        for j,n in enumerate(notes):
            tone(b+offset+.019*j,n,d,v,'keys',[-.32,.19,-.12,.36][j])
    for i,(off,n,d) in enumerate(mel[bar]):
        tone(b+off,n,d,(.164 if i==0 else .144)*(.88 if n>70 else 1),'bell',.09*sin(bar*1.25))
    if (7<=bar<16 or bar>=20) and bar!=31:
        for i,j in enumerate(([0,2,1,3] if bar%2 else [1,3,2,0])):
            tone(b+i+.5,notes[j]+12,.27,.042 if i<3 else .06,'plink',.45 if i%2 else -.45)
    elif bar%2:
        for i,j in enumerate([1,3,2]): tone(b+2.5+.5*i,notes[j]+12,.26,.055,'plink',-.4)
    if root<33: root+=12
    if fifth<35:fifth+=12
    seq=[(0,root,1.38),(2,fifth,.68),(3,root+12,.56)] if bar%2 else [(0,root,1.08),(1.5,root+12,.34),(2.5,fifth,.65),(3.5,root+12,.28)]
    if bridge:seq=[(0,root,2.2),(3,fifth,.72)]
    if bar in [15,31]:seq=[(0,root,1.18),(1.5,fifth,.45),(2,root,.83)]
    for off,n,d in seq:tone(b+off,n,d,.239 if off==0 else .188,'bass')
    if not bridge:
        for off in ([0,2.5] if bar%2==0 else [0,1.5,2.75]):
            drum(b+off,'kick',.31 if off==0 else .235)
        for off in [1,3]:
            if bar in (15,31) and off==3:continue
            drum(b+off+.018,'snap',.094 if bar>3 else .066,.11)
    for i in range(8):
        if (bridge or bar<4) and i%2==0:continue
        if bar in [15,31] and i>=6:continue
        drum(b+i*.5,'hat',(.027 if i%2 else .012)*(.61 if bridge else 1),.29 if i%2 else -.22)
    if bar%4==3 and bar not in [15,31]:
        for i in range(3):drum(b+3.25+.25*i,'hat',.017+i*.006,-.4+i*.4)
# Wrap delay and stereo reflections through beat one for a continuous loop.
for j in range(1,5):
    dry+=np.roll(echo[::-1] if j%2 else echo,round(.75*beat*j*sr),axis=1)*(.51**(j-1))
for k in range(2):
    for delay in [.031,.047,.073,.109,.133,.178,.227,.294,.384,.462,.538,.669,.810,.973]:
        dry[k]+=np.roll(room[k],round(sr*(delay+rng.uniform(-.005,.005))))*.35*exp(-delay*2.1)*rng.choice([-1,1])
# Soft saturation
dry=np.tanh(dry*1.2)
dry*=.85/abs(dry).max()
print('Length',L/sr,'RMS',np.mean(dry**2)**.5,'boundary',dry[:,0]-dry[:,-1])
dry.T.astype('<f4').tofile(os.environ['D']+'/mix.raw')

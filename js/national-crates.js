// Presentation data only. The game defines the earned-box rewards separately.
// Same rigid meshes for the inspection bench and offline art.
const CrateExhibits = (() => {
  const pi=Math.PI, half=pi/2, cream='#f2e8ce', iron='#414647';
  const issued=Object.freeze({
    'national-ussr':   {name:'Ящик СССР',country:'СССР',series:'01',mark:'CCCP',accent:'#b49a62',kind:'Армейская укладка',detail:'Сосновые планки, стальные стяжки и красная звезда.'},
    'national-germany':{name:'Ящик Германии',country:'Германия',series:'02',mark:'DE',accent:'#9ba9b3',kind:'Инструментальный кофр',detail:'Рёбра жёсткости, скошенные углы и утопленная ручка.'},
    'national-france': {name:'Ящик Франции',country:'Франция',series:'03',mark:'FR',accent:'#d1a565',kind:'Дорожный сундук',detail:'Сводчатая синяя крышка, латунные дуги и трёхцветная кокарда.'},
    'national-sweden': {name:'Ящик Швеции',country:'Швеция',series:'04',mark:'SE',accent:'#e4c26d',kind:'Северная укладка',detail:'Ясеневые полозья, синяя эмаль и жёлтый скандинавский крест.'},
    'national-usa':    {name:'Ящик США',country:'США',series:'05',mark:'USA',accent:'#cbb48a',kind:'Авиационный кофр',detail:'Песочные панели, алюминиевые уголки и белая звезда с полосами.'},
    'national-japan':  {name:'Ящик Японии',country:'Япония',series:'06',mark:'JP',accent:'#d68c79',kind:'Лаковый сундук',detail:'Тёмно-красный лак, верёвочные ручки и диск солнца на светлой вставке.'},
    'national-hungary':{name:'Ящик Венгрии',country:'Венгрия',series:'07',mark:'HU',accent:'#b99264',kind:'Столярный сундук',detail:'Дубовые доски, зелёные стойки и щит в цветах Венгрии. Внутри — съёмный лоток.'},
    'national-uk':{name:'Ящик Британии',country:'Британия',series:'08',mark:'UK',accent:'#b88e65',kind:'Кофр картографа',detail:'Под крышкой с британским флагом — свёрнутые карты и кожаная папка.'}
  });
  const catalog=Object.freeze({...issued,
    insignia:{name:'Футляр «Личное дело»',series:'01',mark:'FP',accent:'#b7b187',kind:'Полевой футляр',detail:'Эмалевые значки и открытки в переплётном футляре.'},
    golden:{name:'Золотой ящик',series:'Au',mark:'AU',accent:'#e6b957',kind:'Золотой ящик',detail:'Гранёный золотой корпус, солнечная печать и бордовый бархат под крышкой.'}
  });
  Object.values(catalog).forEach(Object.freeze);
  function outline(w,d,c) {
    return c ? [[-w+c,-d],[w-c,-d],[w,-d+c],[w,d-c],[w-c,d],[-w+c,d],[-w,d-c],[-w,-d+c]] : [[-w,-d],[w,-d],[w,d],[-w,d]];
  }
  // w,d are half extents. Slabs and rings are different: the body has an actual interior.
  function slab(k,col,w,d,y,h,c=0,z=0,bevel=.008) {
    k.shape(col,outline(w,d,c).map(([x,v])=>[x,-v]),h,0,y,z,-half,bevel);
  }
  function ring(k,col,w,d,y,h,c=0,th=.045,z=0) {
    const path=outline(w,d,c);
    path.forEach(([x,v],i)=>{const [X,V]=path[(i+1)%path.length];
      k.box(col,(x+X)/2,y,z+(v+V)/2,Math.hypot(x-X,v-V)+.012,h,th,0,-Math.atan2(V-v,X-x));
    });
  }
  function sides(k,col,w,d,y,h,th=.045){ring(k,col,w-th/2,d-th/2,y,h,0,th);}
  function star(k,col,x,y,z,r,depth=.012) {
    k.shape(col,Array.from({length:10},(_,i)=>{const a=half+pi*i/5,r1=i%2?r*.405:r;return [r1*Math.cos(a),r1*Math.sin(a)];}),depth,x,y,z,-half,.002);
  }
  function lineXY(k,col,x,y,z,X,Y,width,depth) {
    k.box(col,(x+X)/2,(y+Y)/2,z,Math.hypot(X-x,Y-y)+.002,width,depth,0,0,Math.atan2(Y-y,X-x));
  }
  // Raised sans lettering: geometry rather than an OS font or an external texture.
  const glyphs={
    C:['41 32 12 03 07 18 38 47'],P:['08 02 32 43 45 36 06'],D:['08 02 32 43 47 38 08'],
    E:['42 02 08 48','05 35'],F:['08 02 42','05 35'],R:['08 02 32 43 45 36 06','25 48'],
    S:['42 12 03 04 15 35 46 47 38 08'],U:['02 07 18 38 47 42'],A:['08 04 22 44 48','06 46'],
    J:['02 42','32 37 28 18 07'],H:['02 08','42 48','05 45'],K:['02 08','42 05 48']
  };
  function lettering(k,word,y,z,col,height) {
    const unit=height/6, left=-(word.length*5.7-1.7)*unit/2;
    [...word].forEach((ch,j)=>glyphs[ch].forEach(stroke=>{
      const pts=stroke.split(' ').map(p=>[left+(j*5.7+Number(p[0]))*unit,y+(5-Number(p[1]))*unit]);
      for(let i=1;i<pts.length;i++)lineXY(k,col,...pts[i-1],z,...pts[i],unit*.83,.005);
    }));
  }
  function tag(k,mark,y,z,edge,face,ink) {
    const w=mark.length*.135+.30;
    k.box(edge,0,y,z,w+.04,.258,.026); k.box(face,0,y,z+.016,w,.227,.012);
    lettering(k,mark,y,z+.028,ink,.148);
    for(const s of [-1,1])k.cyl(edge,s*(w/2-.034),y,z+.028,.013,.014,half);
  }
  function sideGrips(k,w,y,span,col,rubber=false) {
    for(const s of [-1,1]){
      const x=s*(w+.02), outer=s*(w+.114);
      for(const z of [-span,span]){k.box(col,x,y,z,.045,.16,.092);k.rod(col,[x,y+.016,z],[outer,y-.039,z],.024);}
      k.rod(col,[outer,y-.039,-span],[outer,y-.039,span],.030);
      if(rubber)k.rod('#333b3b',[outer,y-.039,-span*.76],[outer,y-.039,span*.76],.043);
    }
  }
  function clasps(b,l,w,d,h,xs,col) {
    for(const x of xs){
      b.box(col,x,h-.155,d+.018,.135,.165,.054); b.box('#343c3d',x,h-.14,d+.050,.068,.078,.018);
      // Mount on the lid edge; only the tongue overhangs the seam when the lid is raised.
      l.box(col,x,.038,2*d+.007,.131,.068,.072);
      l.box(col,x,-.036,2*d+.039,.092,.19,.042); l.box('#b8b5a3',x,-.090,2*d+.065,.108,.026,.026);
    }
    for(const x of [-w*.57,w*.57]){
      b.box(col,x,h-.080,-d-.012,.22,.14,.055); l.box(col,x,.064,-.014,.22,.108,.055);
      b.rod(col,[x-.14,h,-d],[x+.14,h,-d],.043);
    }
  }
  function feet(k,w,d,col) {for(const x of [-w,w])for(const z of [-d,d])k.box(col,x,.066,z,.30,.132,.23);}
  function floor(k,col,w,d,y,cut=0){slab(k,col,w,d,y,.066,cut);}
  function partitions(k,col,w,d,y,h,xs,zs) {
    for(const x of xs)k.box(col,x,y+h/2,0,.034,h,d*2);
    for(const z of zs)k.box(col,0,y+h/2,z,w*2,h,.034);
  }
  function plankCase({b,l,t,w,d,h},woods,skid,inside,rows) {
    const wood=woods[0];floor(b,skid,w,d,.145);const bottom=.205,step=(h-bottom)/rows;
    for(let i=0;i<rows;i++)sides(b,woods[i%woods.length],w,d,bottom+(i+.5)*step,step-.012,.057);
    floor(t,inside,w-.064,d-.064,.214);
    for(const x of [-w+.055,w-.055])for(const z of [-d+.055,d-.055])b.box(skid,x,(bottom+h)/2,z,.095,h-bottom,.095);
    // Tongue and groove lid; all boards stay on the rear hinge, including their fittings.
    slab(l,skid,w+.014,d+.013,0,.071,.025,d);
    for(let i=0;i<5;i++)l.box(woods[(i+1)%woods.length],0,.108,(i+.5)*2*d/5,w*2+.035,.072,2*d/5-.008);
    ring(l,wood,w-.07,d-.06,-.014,.034,.0,.045,d);
  }
  function soviet(r){
    const {b,l,m,n,t,w,d,h}=r, greens=['#59663e','#64734a','#535e3a','#657048'], pine='#988054', dark='#414c32';
    plankCase(r,greens,dark,pine,4);
    // Tapered grain marks and narrow growth rings cut into the paint on the front boards.
    for(const [x,y,len] of [[-.49,.39,.30],[.18,.32,.23],[.57,.57,.13],[-.61,.85,.25],[.23,1.09,.39],[-.26,1.16,.19]]){
      b.shape('#52603e',[[-len,0],[0,.008],[len,.002],[0,-.004]],.003,x,y,d,0,0);
    }
    for(const x of [-.81,.81]){
      b.box(dark,x,.076,0,.23,.152,2*d+.032);
      for(const s of [-1,1]){
        m.box(iron,x,.70,s*(d+.016),.083,.92,.034);
        for(const y of [.29,.56,.90,1.09])m.cyl('#aaa488',x,y,s*(d+.036),.021,.018,half);
      }
      n.box(iron,x,.166,d,.094,.052,2*d+.018);
    }
    for(const s of [-1,1]){ // timber diagonal braces near the ends, leaving the marking clear
      for(const face of [-1,1])lineXY(b,dark,s*.52,.32,face*(d+.027),s*.99,1.02,.103,.052);
    }
    n.cyl('#3a4630',0,.165,d,.335,.034);star(n,'#d1b580',0,.187,d,.291);star(n,'#ac4034',0,.202,d,.251);
    sideGrips(m,w,.76,.20,'#827251');clasps(m,n,w,d,h,[-.81,.81],iron);
    tag(m,r.mark,.708,d+.025,'#a6a381','#424c35',cream);
    partitions(t,'#736343',w-.076,d-.076,.28,.40,[-.36],[]);
    // Slatted removable tray at one end with a finger notch between the two rails.
    for(let i=0;i<5;i++)t.box('#ba9f69',-.75,.57,(i-2)*.195,.59,.035,.176);
  }
  function german(r){
    const {b,l,m,n,t,w,d,h}=r, blue='#52636a', steel='#a7b2ae', dark='#303e43',c=.16;
    feet(b,w-.24,d-.16,dark);floor(b,blue,w,d,.125,c);
    ring(b,blue,w-.036,d-.036,(.19+h)/2,h-.19,c,.075);ring(m,dark,w+.008,d+.008,.245,.102,c,.045);
    ring(m,steel,w+.008,d+.008,h-.065,.063,c,.042);floor(t,'#566260',w-.08,d-.08,.206,c);
    for(const side of [-1,1]){
      for(const x of [-.89,-.68,-.47,.47,.68,.89])b.box('#697b81',x,.64,side*d,.074,.55,.072);
      for(const z of [-.31,0,.31])b.box('#667980',side*w,.59,z,.064,.43,.087);
    }
    slab(l,dark,w+.026,d+.024,.0,.055,c,d);slab(l,'#79898b',w+.019,d+.018,.057,.12,c,d);
    slab(l,blue,w-.129,d-.099,.179,.062,c*.8,d);
    // Recessed folding grip, on a darker inset between two pressed skid ribs.
    for(const x of [-.73,.73])n.box(steel,x,.266,d,.064,.056,2*d-.37);
    // The underside has its own pressed liner; it is visible when looking into the case.
    slab(l,'#647579',w-.12,d-.12,-.025,.024,c*.72,d);
    for(const z of [-.25,0,.25])l.box('#43565a',0,-.032,d+z,1.29,.024,.058);
    n.box(dark,0,.247,d,.66,.018,.25);for(const x of [-.23,.23])n.box(steel,x,.275,d,.044,.06,.13);
    n.rod(steel,[-.25,.299,d+.045],[.25,.299,d+.045],.030);
    for(const [i,col] of ['#242b2c','#a94436','#d7ae4d'].entries())n.box(col,-.40,.251,d+.37+(i-1)*.046,.49,.012,.044);
    sideGrips(m,w,.71,.18,steel,true);clasps(m,n,w,d,h,[-.68,.68],steel);tag(m,r.mark,.65,d+.047,steel,dark,cream);
    partitions(t,'#8f9e98',w-.10,d-.10,.276,.38,[.28],[-.11]);
    for(const z of [-.29,.26])t.box('#343f40',-.35,.288,z,.89,.043,.18);
  }
  // Section in (z,y), extruded along local X: a curved trunk lid and actual curved bands.
  function arch(k,col,x,width,d,height,base,thick){
    const edge=Array.from({length:11},(_,i)=>{const a=pi*i/10;return [d*(1-Math.cos(a)),base+height*Math.sin(a)];});
    const section=[...edge,...edge.slice().reverse().map(([z,y])=>[z,thick == null ? .004 : y-thick])];
    k.shape(col,section.map(([z,y])=>[-z,y]),width,x,0,0,0,.004,half);
  }
  function french(r){
    const {b,l,m,n,t,w,d,h}=r,navy='#385263',leather='#995e38',gold='#ccaa62';
    feet(b,w-.21,d-.14,'#493a31');floor(b,navy,w,d,.115,.073);sides(b,navy,w,d,(.18+h)/2,h-.18,.078);
    for(const y of [.23,h-.047])ring(m,leather,w+.003,d+.003,y,.087,.052);
    floor(t,'#c2ae8b',w-.083,d-.084,.19);partitions(t,'#a89173',w-.09,d-.09,.255,.29,[.34],[]);
    arch(l,'#577889',-w,w*2,d,.238,.115,null);
    for(const x of [-.78,.78]){
      arch(n,gold,x-.060,.12,d+.004,.244,.126,.021);
      for(const s of [-1,1]){
        m.box(leather,x,(h+.22)/2,s*(d+.02),.121,h-.22,.045);
        for(const y of [.35,.58,.84])m.cyl(gold,x,y,s*(d+.046),.018,.012,half);
      }
    }
    // Enamel cockade on the flatter crown, not a texture pasted across the opening seam.
    for(const [i,[rad,col]] of [[.243,'#a64c41'],[.160,'#efe4cc'],[.084,'#3a6385']].entries())n.cyl(col,0,.352+i*.014,d,rad,.021);
    for(const s of [-1,1])for(const p of [-1,1])m.box(gold,s*(w-.082),.30,p*d,.16,.21,.048);
    sideGrips(m,w,.65,.225,leather);clasps(m,n,w,d,h,[-.78,.78],gold);tag(m,r.mark,.64,d+.035,gold,'#293f50',cream);
    l.box('#c5aa84',0,-.012,d,w*1.79,.023,d*1.73);
    // Map pocket, with a stitched flap and a single brass snap (all attached to the lid).
    l.box('#80543b',0,-.035,d+.045,1.24,.024,.49);
    l.shape('#a97750',[[-.62,0],[.62,0],[.62,.08],[.075,.255],[-.075,.255],[-.62,.08]],.018,0,-.048,d-.20,half,.006);
    n.cyl(gold,0,-.071,d+.005,.023,.012);
    for(const x of [-.58,.58])for(const dz of [.07,.14,.21])l.box('#c4a484',x,-.051,d+dz,.009,.006,.034);
  }
  function swedish(r){
    const {b,l,m,n,t,w,d,h}=r, blue='#346888',yellow='#e7b840',ash='#c09b65',steel='#748a91';
    plankCase(r,[blue,'#457895','#376a87'],'#2d5061','#c6b38e',3);
    // Two upturned runners support the box, not four feet painted to look like skis.
    for(const s of [-1,1]){
      const pts=[[-w-.16,.24],[-w-.06,.217],[-w+.03,.131],[w-.03,.131],[w+.06,.217],[w+.16,.24],[w+.11,.132],[w-.08,.025],[-w+.08,.025],[-w-.11,.132]];
      b.shape(ash,pts,.127,0,0,s*(d-.145)-.0635,0,.009);
      for(const x of [-.75,.75])b.box('#5d5d49',x,.155,s*(d-.145),.20,.077,.165);
      for(const x of [-.87,.87]){m.box(steel,x,(.22+h)/2,s*(d+.014),.083,h-.22,.04);}
    }
    // Continuous Nordic cross in the closed lid's plane, offset toward the hoist.
    l.box(yellow,-.354,.155,d,.223,.014,2*d+.034);l.box(yellow,0,.156,d,w*2+.043,.018,.201);
    for(const x of [-.66,.66])n.box(ash,x,-.031,d,.082,.055,2*d-.20);
    sideGrips(m,w,.60,.19,steel);clasps(m,n,w,d,h,[-.87,.87],steel);tag(m,r.mark,.61,d+.023,yellow,'#294f64',cream);
    partitions(t,'#919e96',w-.078,d-.078,.279,.32,[.02],[]);
  }
  function american(r){
    const {b,l,m,n,t,w,d,h}=r,sand='#af9369',silver='#b7b7a9',navy='#334e5d', c=.084;
    feet(b,w-.14,d-.14,'#414546');floor(b,sand,w,d,.118,c);ring(b,sand,w-.035,d-.035,(.18+h)/2,h-.18,c,.074);
    ring(m,silver,w+.009,d+.009,.226,.083,c,.044);ring(m,'#585f5c',w+.009,d+.009,h-.046,.063,c,.044);
    for(const x of [-w+.072,w-.072])for(const z of [-d+.076,d-.076]){
      m.box(silver,x,.316,z,.183,.26,.179);m.box('#626965',x,.175,z,.194,.067,.185);
    }
    slab(l,navy,w+.017,d+.015,0,.053,c,d);slab(l,'#c2a77b',w+.017,d+.015,.053,.104,c,d);
    for(const x of [-.84,.84]){
      n.box(navy,x,.167,d,.117,.020,2*d+.03);
      for(const side of [-1,1])m.box(navy,x,(h+.24)/2,side*(d+.013),.117,h-.24,.034);
    }
    // Aircraft-style star and bars in relief, with contrast under the inset star.
    n.box(navy,0,.174,d,1.30,.024,.232);n.box(cream,0,.188,d,1.21,.015,.132);
    n.cyl(navy,0,.201,d,.274,.033);star(n,cream,0,.221,d,.225);
    sideGrips(m,w,.56,.25,silver,true);clasps(m,n,w,d,h,[-.84,.84],silver);tag(m,r.mark,.56,d+.026,navy,'#e2cfaa','#344958');
    floor(t,'#54615b',w-.083,d-.083,.196,c);partitions(t,'#424c47',w-.10,d-.10,.26,.26,[-.50,.56],[]);
    for(const z of [-.32,-.10,.12,.34])t.box('#71786c',.02,.277,z,.90,.034,.094);
    l.box('#525c57',0,-.010,d,2*w-.20,.022,2*d-.21);
    for(const x of [-.78,-.52,-.26,0,.26,.52,.78])l.box('#626a60',x,-.031,d,.128,.026,2*d-.45);
  }
  function japanese(r){
    const {b,l,m,n,t,w,d,h}=r,red='#803b39',ebony='#383b37',cedar='#c79e6e',gold='#bd9860';
    for(const x of [-.64,.64])b.box(ebony,x,.062,0,.22,.124,d*1.84);
    floor(b,ebony,w+.02,d+.02,.119,.06);sides(b,red,w,d,(.18+h)/2,h-.18,.064);
    for(const y of [.246,.50,.78]){ring(b,'#53312e',w+.002,d+.002,y,.044,.025);ring(m,cedar,w+.003,d+.003,y+.025,.018,.025,.027);}
    for(const s of [-1,1])for(const z of [-1,1])m.box(ebony,s*(w-.070),.425,z*(d-.015),.134,.361,.070);
    slab(l,ebony,w+.046,d+.038,0,.081,.069,d);slab(l,'#944b43',w+.006,d+.002,.083,.097,.091,d);
    slab(l,cedar,w-.11,d-.096,.182,.026,.057,d);slab(l,'#e8d6af',w-.147,d-.134,.209,.025,.044,d);
    n.cyl('#b34538',0,.245,d,.245,.020);
    for(const s of [-1,1]){
      const X=s*(w+.018),Y=h*.61;
      for(const z of [-.206,.206])m.cyl(gold,X,Y,z,.049,.054,half);
      m.line('#b09567',[[X,Y,.206],[X+s*.07,Y-.045,.195],[X+s*.10,Y-.116,.115],[X+s*.11,Y-.139,0],[X+s*.10,Y-.116,-.115],[X+s*.07,Y-.045,-.195],[X,Y,-.206]],.032);
      for(const z of [.15,2*d-.15]){
        n.box(ebony,s*(w-.106),.185,z,.142,.032,.133);n.cyl(gold,s*(w-.105),.205,z,.025,.019);
      }
    }
    clasps(m,n,w,d,h,[-.67,.67],gold);tag(m,r.mark,.649,d+.036,gold,ebony,cream);
    floor(t,cedar,w-.072,d-.072,.202);partitions(t,'#a97e55',w-.079,d-.079,.264,.423,[-.32,.32],[0]);
    l.box('#ad865d',0,-.012,d,w*1.82,.025,d*1.78);
  }
  // A Hungarian joiner's chest: tall, warm timber between green end posts,
  // a stepped lid with a tricolour shield, and a lift-out tool till.
  function hungarian(r){
    const {b,l,m,n,t,w,d,h}=r, forest='#344f40', oak='#b48758', brass='#bc9758';
    plankCase(r,[oak,'#bb9064','#ac7b50','#c29766'],forest,'#bc976b',4);
    for(const x of [-w+.1,w-.1]){
      b.box(forest,x,.077,0,.21,.154,d*2+.06);
      for(const s of [-1,1]){
        b.box(forest,x,(h+.18)/2,s*d,.168,h-.18,.082);
        for(const y of [.32,h-.15])m.cyl(brass,x,y,s*(d+.046),.025,.024,half);
      }
      n.box(forest,x,.153,d,.164,.043,2*d+.024);
    }
    slab(l,forest,w-.18,d-.10,.147,.055,.09,d);slab(l,'#507662',w-.23,d-.15,.202,.036,.07,d);
    // Raised shield in the lid plane (positive local Y is the back of the lid).
    const shield=(col,pts,y)=>n.shape(col,pts,.008,0,y,d,-half,0);
    shield(brass,[[-.34,.32],[.34,.32],[.34,-.08],[.21,-.23],[0,-.35],[-.21,-.23],[-.34,-.08]],.244);
    shield('#ac413c',[[-.30,.28],[.30,.28],[.30,.094],[-.30,.094]],.254);
    shield(cream,[[-.30,.094],[.30,.094],[.30,-.074],[-.30,-.074]],.254);
    shield('#45744d',[[-.30,-.074],[.30,-.074],[.19,-.195],[0,-.305],[-.19,-.195]],.254);
    sideGrips(m,w,.70,.18,'#4b5149');clasps(m,n,w,d,h,[-.65,.65],brass);tag(m,r.mark,.66,d+.018,brass,forest,cream);
    partitions(t,'#896744',w-.08,d-.08,.28,.32,[-.14],[]);
    for(const x of [-.85,-.26])t.box(forest,x,.57,0,.075,.08,2*d-.15);
    t.box(oak,-.555,.648,0,.67,.08,2*d-.18);
    for(const z of [-d+.12,d-.12])t.box('#a0754b',-.555,.745,z,.67,.18,.075);
    t.rod(forest,[-.555,.83,-d+.12],[-.555,.83,d-.12],.034);
    for(const x of [-.65,.65])l.box(oak,x,-.033,d,.13,.06,2*d-.21);
  }
  // The Union Flag is inlaid into one rectangular plaque. Its saltire arms
  // end at the edges of the plaque; the red diagonals are counterchanged.
  function unionFlag(k,y,z){
    const a=.53,b=.265,red='#b74344',white='#f3ead7';
    k.box('#2b415e',0,y,z,2*a,.018,2*b);
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const stripe=(col,pts,layer)=>k.shape(col,pts.map(([x,v])=>[sx*x,sy*v]),.003,0,y+layer,z,-half,0);
      stripe(white,[[0,0],[.10,0],[a,b-.05],[a,b],[a-.10,b],[0,.05]],.010);
      const pts=sx===sy?[[0,0],[a,b],[a-.058,b],[0,.029]]:[[0,0],[.058,0],[a,b-.029],[a,b]];
      stripe(red,pts,.015);
    }
    for(const [col,vert,horiz,dy] of [[white,.157,.138,.023],[red,.093,.078,.036]]){
      k.box(col,0,y+dy,z,vert,.009,2*b);k.box(col,0,y+dy+.002,z,2*a,.009,horiz);
    }
  }
  function british(r){
    const {b,l,m,n,t,w,d,h}=r,blue='#35485b',brass='#c19b60',hide='#8f5439',felt='#53655b',c=.14;
    feet(b,w-.20,d-.15,'#423d36');floor(b,blue,w,d,.13,c);
    ring(b,blue,w-.032,d-.032,(.19+h)/2,h-.19,c,.066);
    for(const y of [.23,h-.042])ring(m,'#78674c',w,d,y,.041,c,.043);
    // Wide, shallow dispatch case; wraparound leather straps meet the clasps.
    slab(l,'#493d34',w+.02,d+.014,0,.055,c,d);slab(l,'#496276',w+.018,d+.013,.055,.12,c,d);
    for(const x of [-.84,.84]){
      for(const face of [-1,1])m.box(hide,x,(h+.19)/2,face*d,.144,h-.19,.047);
      n.box(hide,x,.178,d,.144,.029,2*d+.013);
    }
    n.box(brass,0,.19,d,1.13,.022,.60);unionFlag(n,.208,d);
    // Rolled charts with leather bands sit beside a document file in a felt liner.
    floor(t,felt,w-.083,d-.083,.205,c);partitions(t,'#596458',w-.095,d-.09,.27,.28,[.26],[]);
    for(const z of [-.21,.045,.285]){
      t.rod('#e2d0a7',[-.97,.36,z],[.15,.36,z],.085);
      t.rod(hide,[-.49,.36,z],[-.38,.36,z],.09);
    }
    t.box('#a07c53',.70,.30,0,.72,.053,.65);t.box('#e1cfab',.70,.333,0,.65,.018,.56);
    l.box(felt,0,-.012,d,w*1.79,.025,d*1.67);l.box(hide,.10,-.041,d,1.27,.037,.51);
    sideGrips(m,w,.48,.15,brass,true);clasps(m,n,w,d,h,[-.84,.84],brass);tag(m,r.mark,.47,d+.031,brass,blue,cream);
  }
  // Faceted treasury coffer: fluted brass panels, a stepped crown and sun seal.
  // All trim above the seam is in lid coordinates, not attached to the plinth.
  function golden(r){
    const {b,l,m,n,t,w,d,h}=r,bronze='#86622f',gold='#dfa948',pale='#f6d885',velvet='#603642',c=.205;
    slab(b,bronze,w+.018,d+.018,.02,.115,c);slab(m,gold,w,d,.136,.065,c);
    ring(b,'#bc8b39',w-.034,d-.034,(.20+h)/2,h-.20,c,.073);
    for(const face of [-1,1]){
      for(const x of [-.68,-.53,-.38,.38,.53,.68])m.box(pale,x,.56,face*d,.047,.47,.043);
      for(const z of [-.32,-.16,0,.16,.32])m.box(gold,face*w,.56,z,.045,.47,.063);
    }
    for(const y of [.263,h-.055])ring(m,gold,w+.01,d+.01,y,.073,c,.046);
    slab(l,bronze,w+.032,d+.024,0,.055,c,d);slab(n,gold,w+.027,d+.023,.057,.08,c,d);
    slab(l,'#c59847',w-.054,d-.052,.14,.12,c,d);slab(n,pale,w-.14,d-.13,.26,.042,c*.85,d);
    slab(l,'#856333',w-.185,d-.169,.303,.021,c*.72,d);
    for(let i=0;i<8;i++){
      const a=i*pi/4, points=[[0,.247],[-.04,.19],[0,.353],[.04,.19]].map(([x,v])=>[x*Math.cos(a)-v*Math.sin(a),x*Math.sin(a)+v*Math.cos(a)]);
      n.shape(pale,points,.015,0,.332,d,-half,0);
    }
    n.cyl(gold,0,.344,d,.183,.029);n.cyl(pale,0,.361,d,.145,.020);n.cyl('#ad7532',0,.374,d,.118,.012);
    const diamond=[[-.077,0],[0,.095],[.077,0],[0,-.095]];n.shape(pale,diamond,.012,0,.381,d,-half,0);
    clasps(m,n,w,d,h,[-.62,.62],bronze);tag(m,r.mark,.56,d+.027,pale,bronze,cream);
    floor(t,velvet,w-.085,d-.085,.211,c);ring(t,'#763f4a',w-.082,d-.082,.49,.48,c,.034);
    partitions(t,'#874b56',w-.10,d-.10,.28,.135,[-.49,.49],[]);
    slab(l,velvet,w-.09,d-.09,-.030,.026,c*.82,d);ring(n,gold,w-.20,d-.16,-.041,.015,c*.75,.024,d);
  }
  // The archive portfolio opens onto a medal tray and a stack of landscape prints.
  function insignia({b,l,m,n,t,w,d,h,mark}) {
    const ink='#254b4d', spine='#19383b', brass='#c6a268', edge='#e1cd99', felt='#516660', c=.08;
    slab(b,spine,w+.025,d+.025,.025,.105,c);ring(b,'#ab9876',w-.016,d-.018,(.13+h)/2,h-.13,c,.05);
    for(const y of [.22,.30,.38])ring(m,'#d3bc96',w-.010,d-.010,y,.021,c,.024);
    slab(l,spine,w+.035,d+.03,0,.06,c,d);slab(l,ink,w+.02,d+.02,.06,.075,c,d);
    // Book cloth, gilt frame and embossed double chevron on the hinged cover.
    ring(n,brass,w-.08,d-.075,.141,.014,c,.018,d);n.box('#825344',-.83,.144,d,.23,.022,2*d);
    for(const x of [-.92,-.74])n.box(edge,x,.160,d,.011,.008,1.94*d);
    n.cyl(brass,.13,.151,d,.358,.027);n.cyl(ink,.13,.17,d,.31,.021);
    for(const z of [-.095,.075])n.shape(edge,[[-.19,.085],[0,0],[.19,.085],[.16,-.001],[0,-.093],[-.16,-.001]],.015,.13,.186,d+z,-half,0);
    floor(t,felt,w-.075,d-.071,.147,c);partitions(t,spine,w-.08,d-.075,.21,.09,[.08],[]);
    for(const x of [-.68,-.26]) for(const z of [-.23,.18]){
      t.cyl(brass,x,.237,z,.143,.032);t.cyl(z>0?'#b26a45':ink,x,.257,z,.109,.019);
      t.shape(edge,[[0,.075],[.069,0],[0,-.075],[-.069,0]],.01,x,.27,z,-half,0);
    }
    for(let i=0;i<3;i++)t.box(i%2?'#b7a481':'#f1dec0',.60+i*.012,.235+i*.022,.02,.78,.021,.64,0,.04*i);
    t.box('#608890',.624,.298,.02,.67,.014,.51,0,.08);t.cyl('#efcf88',.76,.311,-.10,.071,.012);
    t.shape('#304f61',[[-.34,0],[-.13,.13],[.035,.052],[.17,.12],[.33,0]],.012,.62,.31,.17,-half,0);
    l.box(felt,0,-.014,d,w*1.78,.025,d*1.67);l.box('#917260',0,-.04,d,.95,.022,.44);
    clasps(m,n,w,d,h,[-.62,.65],brass);tag(m,mark,.30,d+.019,brass,ink,cream);
  }
  const patterns={
    'national-ussr':[1.18,.67,1.22,soviet], 'national-germany':[1.06,.63,1.15,german],
    'national-france':[1.075,.67,1.03,french], 'national-sweden':[1.17,.565,.984,swedish],
    'national-usa':[1.23,.705,.91,american], 'national-japan':[.995,.64,.903,japanese],
    'national-hungary':[1.03,.62,1.08,hungarian], 'national-uk':[1.23,.57,.79,british],
    golden:[.97,.675,.93,golden], insignia:[1.12,.65,.46,insignia]
  };
  function build(id){
    if(!Object.hasOwn(patterns,id))throw Error('Unknown crate exhibit: '+id);
    const {name,mark}=catalog[id], [w,d,h,pattern]=patterns[id];
    const group=new THREE.Group(),hinge=new THREE.Group(),cargo=new THREE.Group();
    group.name=name;hinge.name='LidHinge';hinge.position.set(0,h,-d);cargo.name='Tray';
    const b=modelKit(),l=modelKit(),m=modelKit(),n=modelKit(),t=modelKit();
    pattern({b,l,m,n,t,w,d,h,mark});
    const surface=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.04});
    const polished=id==='golden';
    const fittings=new THREE.MeshStandardMaterial({vertexColors:true,roughness:polished ? .34 : .49,metalness:polished ? .48 : .32});
    group.add(b.finish('Case',surface),m.finish('Case fittings',fittings),cargo,hinge);
    cargo.add(t.finish('Interior',surface));hinge.add(l.finish('Lid',surface),n.finish('Lid fittings',fittings));
    return {group,hinge,cargo,bulbs:[],glow:null,exhibit:true};
  }
  return {catalog,issued,build};
})();

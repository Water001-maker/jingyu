import {writeFileSync} from "node:fs"
let seed=46,rand=()=> (seed=seed*16807%2147483647)/2147483647
const wrap=(s,w,h)=>`<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">${s}</svg>`
const rect=(x,y,w,h,c)=>`<path fill="${c}" d="M${x} ${y}h${w}v${h}h-${w}Z"/>`
const path=(c,d)=>`<path fill="${c}" d="${d}"/>`
const group=(s,x,y,k=1)=>`<g transform="translate(${x} ${y}) scale(${k})">${s}</g>`
let a='<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#81cafa"/><stop offset=".7" stop-color="#e3faff"/></linearGradient><linearGradient id="fade"><stop stop-color="#e5f5ff"/><stop offset=".25" stop-color="#e5f5ff" stop-opacity=".91"/><stop offset=".65" stop-color="#e5f5ff" stop-opacity="0"/></linearGradient></defs>'+rect(0,0,420,68,'url(#sky)')
const white='#fff',ink='#153970'
function cloud(x,y,k){
let d='M0 0v-2h4v-2h4v-3h6v-3h2v-3h4v-2h10v2h3v3h2v5h3v-2h6v2h3v3h6v2z'
a+=group(path('#c2e9ff',d)+group(path(white,d),-2,-2)+rect(-7,1,20,1,white)+rect(28,2,12,1,white),x,y,k)}
cloud(125,28,1.2);cloud(216,17,.75);cloud(351,28,1.3);cloud(259,39,.6);cloud(160,44,.8);cloud(397,11,.48)
for(let x=0;x<420;x+=3){let h=Math.ceil(3+2*Math.sin(x*.17)+1.7*Math.sin(x*.28)+rand()*2);a+=rect(x,48-h,3,h,'#9edaff')}
a+=rect(0,47,420,21,'#70d3fa')+rect(0,47,420,1,white)+rect(0,54,420,14,'#4fb5f9')+rect(0,61,420,7,'#388cf0')
for(let i=0;i<235;i++){let y=Math.floor(47+rand()*21);a+=rect(Math.floor(rand()*420),y,Math.ceil(rand()*12),rand()<.9?1:2,rand()<.27?'#dffaff':y>59?'#55c4ff':'#9aebff')}
a+=group(path('#5295cf','M0 0h4v-3h5v-2h7v-2h8v-2h8v3h4v3h9v3z')+rect(19,-21,7,14,white)+rect(19,-14,7,4,'#ff8865')+rect(18,-22,9,2,ink)+rect(20,-26,5,4,'#ffef99')+rect(19,-27,7,2,'#ff7957')+rect(21,-29,3,2,'#ff7957')+rect(21,-18,2,2,ink),377,49,.84)
const body='M1 21v-6h2v-4h3V8h4V6h5V4h9v1h5v2h4v3h3v4h2v4h4v-4h-3v-3h-2V6h5v1h3v2h2V7h2V5h3V4h4v6h-2v3h-3v2h-3v7h-2v4h-3v3h-4v2h-5v2h-6v1H14v-1H9v-2H6v-2H4v-3H2v-5Z'
let w=path(ink,body)+path('#2262d4','M3 21V15h2v-4h3V9h3V8h5V6h8v1h5v2h3v3h2v3h2v5h7v-2h1v-5h-3v-2h-2V8h3v1h2v2h4V9h2V7h3V6h1v4h-2v2h-3v1h-3v9h-2v3h-3v3h-5v2h-5v2H14v-1H9v-2H7v-2H5v-3H3z')+
path('#398dff','M3 21V15h2v-4h3V9h3V8h5V6h8v1h5v2h3v3h2v3h1v6h-3v3h-4v3H8v-2H5v-2H3z')+
path('#70cfff','M3 18v-3h2v-4h3V9h3V8h5V6h8v1h4v1H16v2h-5v2H8v3H5v3z')+
path('#e6f9ff','M4 22h12v1h6v2h4v2h4v2h6v1h-5v2H14v-1H9v-2H7v-2H5v-3H4Z')+
path(white,'M4 22h12v1h6v2h4v2h-4v2H9v-2H6v-3H4Z')+
rect(12,10,4,2,white)+rect(9,12,2,2,white)+rect(8,17,3,4,'#102951')+rect(9,17,1,1,white)+rect(11,21,4,2,'#ff94a6')+
path(ink,'M3 21h3v1h3v1H5v-1H3zM23 24h2v2h3v2h3v2h-6v-1h-2v-2h-1v-2h1z')+path('#2772ec','M22 23h3v2h3v2h2v1h-5v-1h-2z')+rect(40,8,2,1,'#6dc7ff')+rect(51,7,3,2,'#67ceff')
writeFileSync("public/favicon.svg",wrap(group(w,0,8),57,55))
a+=group(w,280,6,1.54)
const drop=path('#fff','M0 0v-4h-2v-2h-4v2h-1v-4h6v2h2v2h1v4Z')+rect(-6,-7,5,1,'#84ebff')
a+=group(drop,308,13)+group(drop,311,12,-0.01)+path(white,'M311 12V7h2V5h2V4h5v4h-2V6h-3v2h-2v4z')+rect(298,9,2,2,white)+rect(322,8,2,2,white)
for(let i=0;i<53;i++){let x=268+Math.floor(rand()*101),h=Math.round(rand()*4+2+Math.cos(x*.43)*1.7);a+=rect(x,59-h,Math.ceil(2+rand()*9),h,rand()<.7?white:'#baffff')}
for(let i=0;i<26;i++){let x=268+Math.floor(rand()*103);a+=rect(x,59+Math.floor(rand()*5),Math.ceil(3+rand()*15),1,rand()<.65?'#c6faff':'#41aff8')}
for(let [x,y] of [[277,48],[281,50],[351,45],[357,49],[368,52],[274,43],[362,46]])a+=rect(x,y,2,2,white)
for(let [x,y,k] of [[253,26,1],[270,10,.7],[366,12,.9],[372,36,1],[227,51,.7],[396,56,.75],[265,57,1],[335,63,.7],[409,36,.7],[148,17,.75]])a+=group(path(white,'M0 -4h1v3h2v1h2v1H3v1H1v3H0V2h-2V1h-2V0h2v-1h2Z')+rect(-1,-1,3,3,'#ffe272'),x,y,k)
for(let [x,y] of [[199,25],[212,30],[235,21],[382,12]])a+=group(path('#427cbe','M0 0h3v1h2v1h1V1h2V0h3v1H9v1H7v2H4V2H2V1H0Z'),x,y,.78)
a+=rect(0,0,420,68,'url(#fade)')
writeFileSync("public/ocean.svg",wrap(a,420,68))

// Whale portraits, each at its own 58 × 46 pixel grid.
const outfits=[
 path(ink,'M10 7V1h15v1h4v5h-3v4H9V8H6V7Z')+rect(11,2,13,5,white)+rect(24,3,4,3,white)+rect(11,7,14,2,'#2776ee')+rect(16,4,3,3,'#ffc13e')+rect(8,8,7,2,ink),
 path('#92385b','M11 9V2h2V1h5v2h2v2h3V3h2V1h5v1h2v8h-2v1h-6V9h-5v2h-6V9Z')+rect(13,3,5,6,'#ff7395')+rect(25,3,5,6,'#ff7395')+rect(20,5,3,4,'#ffd36a')+rect(14,3,3,2,white)+rect(26,3,3,2,white),
 path('#21705b','M17 10V8h-5V6h-2V2h6v2h3v2h2V3h2V1h7v4h-2v2h-5v4h-4v-1Z')+rect(12,4,4,2,'#a2e95b')+rect(23,3,5,2,'#a2e95b'),
 path('#9e4b2c','M10 12V2h3v2h3v2h2V3h2V1h3v2h2v3h2V4h3V2h3v10Z')+path('#ffcd3d','M12 10V5h1v2h6V5h2V3h1v2h2v2h6V5h1v5Z')+rect(20,7,3,3,'#f45972'),
 path(ink,'M8 14V7h3V4h4V2h10v2h4v3h2v7Z')+rect(11,7,18,5,'#ff703d')+rect(15,4,10,4,'#ffa954')+rect(11,10,18,2,'#ffd77e')+rect(13,8,3,2,white),
 path('#7d3c5e','M12 8V1h17v9h-3v3h-8v-2h-4V8Z')+rect(14,2,13,5,'#ff89a5')+rect(16,7,10,2,'#ff89a5')+rect(18,4,6,2,white),
 path('#223968','M10 11V8h2V5h2V3h5V2h8v3h3v3h2v4H22v2h-8v-3Z')+rect(14,6,14,5,'#384370')+rect(20,5,4,3,white)+rect(21,8,2,1,white)+rect(10,10,21,2,'#ff605c'),
 path('#452c79','M4 14v-3h8V8h2V6h3V4h3V1h8v2h-3v3h2v3h2v2h7v3Z')+rect(15,8,11,3,'#7651d2')+rect(20,4,4,4,'#a890ff')+rect(14,10,14,2,'#ffd661'),
 path('#984250','M11 12V6h3V3h3V1h8v2h4v3h2v6Z')+rect(13,7,16,4,'#ff6b61')+rect(17,3,8,5,'#fc6266')+rect(14,7,4,3,white)+rect(23,5,3,3,white)+rect(17,11,9,2,'#ffe3a4')
]
const palettes=[['#3786ff','#2060ce','#79d3ff'],['#ff8b47','#e25537','#ffcb7d'],['#22bf9d','#15907f','#6aebc9'],['#946cef','#6148bc','#c2a4ff'],['#22c4db','#127dac','#89eeff'],['#ff739a','#cd4176','#ffb5c6'],['#f4b02a','#cc7715','#ffeb78'],['#586feb','#3d4bbb','#9cbeff'],['#c770e1','#9d50c0','#ffa9f8']]
for(const [i,o] of outfits.entries()){
 const [main,shadow,light]=palettes[i]
 const buddy=w.replaceAll('#398dff',main).replaceAll('#2262d4',shadow).replaceAll('#70cfff',light).replaceAll('#2772ec',shadow)
 writeFileSync('public/buddy'+i+'.svg',wrap(group(buddy,0,7)+o,57,46))
}
const stars=(x,y,k,c='#fff')=>group(path(c,'M0 -3h1v2h1v1h2v1H2v1H1v2H0V2h-1V1h-2V0h2v-1h1Z'),x,y,k)
const boat=group(path('#385392','M0 12h21v2h-2v2H3v-2H1ZM10 1h1v11h-1Z')+path(white,'M2 11V9h2V7h2V5h2V3h1v8ZM12 11V5h2v2h2v2h2v2Z')+rect(11,1,5,2,'#ff805e')+rect(5,13,12,1,'#ffca7a'),212,34,.97)
const sun=path('#fff5b3','M0 4h2V2h2V0h8v2h2v2h2v8h-2v2h-2v2H4v-2H2v-2H0Z')
let ocean=a.replace('M0 0h3v1h2v1','M0 0h3v1h2v1').replace('<g transform="translate(125',''+group(sun,245,8,1.15)+'<g transform="translate(125')+boat+stars(239,51,.7)+stars(255,5,.5)+stars(227,41,.7)
writeFileSync('public/ocean.svg',wrap(ocean,420,68))
let night=ocean
for(const [c,d] of Object.entries({'#81cafa':'#172362','#e3faff':'#6960bd','#c2e9ff':'#4e53a7','#9edaff':'#4146a2','#70d3fa':'#5360dd','#4fb5f9':'#354fbb','#388cf0':'#213686','#9aebff':'#647ffc','#55c4ff':'#5880fb','#dffaff':'#a3cfff','#e5f5ff':'#14294d','#427cbe':'#c6c5ff','#5295cf':'#222e74','#fff5b3':'#fffbe1'}))night=night.replaceAll(c,d)
let split=night.indexOf('translate(280 6')
night=night.slice(0,split).replaceAll('#fff"','#7272bf"')+night.slice(split)
for(let i=0;i<38;i++)night+=stars(130+Math.round(rand()*277),1+Math.round(rand()*31),rand()<.8?.27:.5,'#ffffc1')
writeFileSync("public/night.svg",wrap(night,420,68))
for(const dark of [false,true]){
 let sea='<defs><linearGradient id="sunset" x2="0" y2="1"><stop stop-color="'+(dark?'#272f60':'#e9ebff')+'"/><stop offset=".58" stop-color="'+(dark?'#434685':'#d1d7ff')+'"/><stop offset=".84" stop-color="'+(dark?'#bc7294':'#ffdcd9')+'"/></linearGradient></defs>'+rect(0,0,136,96,'url(#sunset)')
 const cloud=(x,y,k)=>group(path(dark?'#66599d':'#f9f5ff','M0 0h38v-2h-4v-2h-3v-3h-8v2h-2v-4h-3v-2h-9v2H6v5H3v2H0Z')+rect(9,1,17,1,'#ffe6ed'),x,y,k)
 sea+=cloud(-9,69,.9)+cloud(106,65,1.4)+cloud(71,61,.45)+group(sun,88,62,1.2)
 for(let i=0;i<136;i+=2){let h=Math.max(0,Math.floor(3+3*Math.sin(i/6)+Math.cos(i/8)*2+rand()*2));sea+=rect(i,77-h,2,h,dark?'#6a5ba7':'#afa3ea')}
 sea+=rect(0,76,136,20,dark?'#39488b':'#899ae8')+rect(0,76,136,1,'#fff7eb')
 for(let i=0;i<83;i++){let x=Math.round(rand()*134),y=Math.round(rand()*18)+77;sea+=rect(x,y,1+Math.round(rand()*8),1,Math.abs(x-95)<10?'#ffeebb':(rand()<.53?'#cbcbff':'#6e79cb'))}
 sea+=group(w.replaceAll('#398dff','#7884fe').replaceAll('#2262d4','#515aca'),29,57,.75)+rect(27,81,32,1,white)+rect(36,84,16,1,white)+stars(23,73,.75)+stars(75,68,.86)+stars(119,18,1.2)+stars(111,12,.6)+stars(101,91,.55)
 writeFileSync('public/'+(dark?'dusk':'sunset')+'.svg',wrap(sea,136,96))
}

// 5.4 s repeating surf. Keep the foam in front of the whale as it dives.
if(process.argv.includes('--gif')){
 const sharp=(await import('sharp')).default
 const total=60,W=840,H=136
 for(const [source,out] of [[ocean,"ocean"],[night,"night"]]){
  const frames=[]
  const index=source.indexOf('<g transform="translate(280 6')
  const after=source.indexOf('M',source.indexOf('322 8h2v2'))
  const base=source.slice(0,index)
  const front=source.slice(source.lastIndexOf('<path',after))
  for(let n=0;n<total;n++){
   const t=n/total,angle=2*Math.PI*t,displace=3.6*Math.sin(2*angle)+.8*Math.cos(4*angle),x=280+2.8*Math.cos(angle),y=7+displace
   const eye=rect(8,17,3,4,'#102951')+rect(9,17,1,1,white)
   const buddy=(n===7||n===8||n===39||n===40||n===44)?w.replace(eye,path('#102951','M7 20h1v-2h3v1h1v1h-2v-1H9v1H8v1H7Z')):w
   let frame=base.replace('translate(212 34)',`translate(${212+4*Math.sin(angle)} ${34+.7*Math.sin(angle*4)})`)
   frame+='<defs><clipPath id="back"><rect x="36.7" y="0" width="25" height="38"/></clipPath><clipPath id="front"><rect x="0" y="0" width="38.1" height="38"/></clipPath></defs>'
   const tail=6*Math.sin(3*angle+.6)
   const body=`<g transform="rotate(${tail} 38 22)"><g clip-path="url(#back)">${buddy}</g></g><g clip-path="url(#front)">${buddy}</g>`
   frame+=group(`<g transform="rotate(${3*Math.cos(angle*2)} 20 11)">${body}</g>`,x,y,1.54)
   let jet=''
   const phase=((t+.13)%1)
   if(phase<.48){
    const h=10*Math.max(0,Math.min(1,phase*12,(.36-phase)*9))
    if(h>0)jet+=rect(-1,-h,2,h+1,white)
    for(let k=0;k<9;k++){
     const f=(phase-k*.026)/.235
     if(f<=0||f>=1)continue
     for(const dir of [-1,1]){
      const dx=dir*f*(12+3*Math.cos(k)), dy=5*f-(11+k%3)*Math.sin(f*Math.PI)
      jet+=rect(Math.round(dx),Math.round(dy),k<4?2:1.5,2,white)
     }
    }
   }
   frame+=group(jet,x+29,y+7)
   frame+=front
   for(let k=0;k<24;k++){
    const cycle=(2*t+k*.36)%1
    const px=147+(k*67)%270+cycle*7,py=48+(k*13)%19
    const length=5*Math.sin(cycle*Math.PI)
    if(length>1)frame+=rect(Math.round(px),py,Math.round(length),.65,white)
   }
   for(let k=0;k<10;k++){
    const f=(t*2+k*.24)%1,side=k%2?1:-1
    frame+=rect(317+side*(33+12*f+Math.sin(k)*3),54-(7+3*Math.cos(k))*Math.sin(f*Math.PI),1.7,1.8,white)
   }
   for(const [x1,y1,g] of [[252,38,0],[377,19,.3],[364,49,.7],[280,32,.1],[193,37,.4],[303,62,.6]]){
    const k=.9*Math.max(0,Math.sin((t+g)*Math.PI*4))
    if(k>.08)frame+=stars(x1,y1,k)
   }
   frames.push(await sharp(Buffer.from(wrap(frame,420,68)),{density:144}).removeAlpha().raw().toBuffer())
  }
  await sharp(Buffer.concat(frames),{raw:{width:W,height:H*total,channels:3,pageHeight:H}}).gif({delay:Array(total).fill(90),loop:0,colours:128,dither:0,effort:6,interFrameMaxError:4}).toFile('public/'+out+'.gif')
 }
}

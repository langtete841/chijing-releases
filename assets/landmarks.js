// Landmark discovery. Eight viewpoints (two per region) that reward the first close pass and
// only announce themselves afterwards. State lives in its own localStorage key so existing
// best-score / gem / medal records are never touched.
const landmarks=(()=>{
 const KEY='cjLandmarks1'
 const LIST=[
  {id:'valley-lake',region:0,at:1420,name:'叠翠湖湾观景台',hint:'湖湾观景'},
  {id:'valley-snow',region:0,at:2380,name:'雪峰垭口',hint:'雪峰眺望'},
  {id:'coast-lighthouse',region:1,at:110,name:'灯塔礁湾',hint:'灯塔'},
  {id:'coast-bridge',region:1,at:1490,name:'跨海桥塔',hint:'跨海桥'},
  {id:'city-skyway',region:2,at:1500,name:'夜城高架观景点',hint:'高架'},
  {id:'city-tunnel',region:2,at:1980,name:'霓虹隧道口',hint:'隧道口'},
  {id:'frost-icefield',region:3,at:560,name:'霜原冰柱林',hint:'冰柱'},
  {id:'frost-peak',region:3,at:2280,name:'雪岭观星台',hint:'雪岭'}
 ]
 for(const l of LIST)Object.defineProperty(l,'found',{get:()=>!!found[l.id]})
 const RING=32,RANGE=120,SCORE=60
 // Collecting every landmark of a circuit pays once, in the cosmetic coin wallet, so the
 // landmark hunt has a goal of its own instead of only a counter.
 const BONUS_KEY='cjLandmarkBonus1',BONUS_POINTS=240,BONUS_COINS=180
 let found={},near=null,lastPass='',reward=-1
 try{
  const raw=JSON.parse(localStorage.getItem(KEY)||'{}')
  if(raw&&typeof raw==='object')for(const k in raw)if(raw[k])found[k]=1
 }catch(e){found={}}
 let bonus={}
 try{bonus=JSON.parse(localStorage.getItem(BONUS_KEY)||'{}')||{}}catch(e){bonus={}}
 function save(){
  try{localStorage.setItem(KEY,JSON.stringify(found))}catch(e){}
 }
 function of(id){return LIST.filter(l=>l.region===id)}
 function count(id){return of(id).filter(l=>found[l.id]).length}
 function total(){return LIST.length}
 function discoveredCount(){return LIST.filter(l=>found[l.id]).length}
 function dist(l){
  // samples are 2 m apart; take the short way round the loop
  const d=wrap(l.at-idx)
  return (d>N/2?d-N:d)*2
 }
 function regionBonus(id){
  if(bonus[id])return false
  bonus[id]=1
  try{localStorage.setItem(BONUS_KEY,JSON.stringify(bonus))}catch(e){}
  try{if(typeof garage!=='undefined'&&garage.addCoins)garage.addCoins(BONUS_COINS)}catch(e){}
  return true
 }
 // Called once per frame from the driving loop.
 function step(dt){
  if(mode!=='play'||sprint)return
  let best=null,bestD=1e9
  for(const l of LIST){
   if(l.region!==region)continue
   const d=dist(l),a=abs(d)
   if(a<bestD){bestD=a;best=l}
   if(a<RING&&speed>4){
    if(!found[l.id]){
     found[l.id]=1;save()
     lastPass=l.id
     if(typeof earn==='function')earn(SCORE,'发现 '+l.name)
     else if(typeof message==='function')message('发现 '+l.name)

     // a short gold pulse on the HUD, reusing the effects layer
     try{if(typeof fx!=='undefined')fx.sparkle()}catch(e){}
     if(count(l.region)===of(l.region).length&&regionBonus(l.region))
      if(typeof earn==='function')earn(BONUS_POINTS,'本环线地标全收录 · 金币 +'+BONUS_COINS)
      else if(typeof message==='function')message('本环线地标全收录 · 金币 +'+BONUS_COINS,2.4)
    }else if(lastPass!==l.id){
     lastPass=l.id
     try{if(typeof message==='function')message(l.name+' · 已收录',1.6)}catch(e){}
    }
   }else if(a>RING+18&&lastPass===l.id)lastPass=''
  }
  near=bestD<RANGE?{l:best,d:Math.round(bestD)}:null
 }
 // HUD hint: only the name and distance of the nearest landmark, inside the existing
 // top-left text column so it never covers the road or the touch buttons.
 function hudText(){
  if(!near)return ''
  return near.l.name+'  '+(found[near.l.id]?'已收录 ':near.d+' m ')
 }
function beacon(i){
  const r=wrap(i)
  for(const l of LIST){
   if(l.region!==region)continue
   if(l.at===r)return l
  }
  return null
 }
  function line(id){return '地标 '+count(id)+'/'+of(id).length}
  return {step,hudText,line,count,total,discoveredCount,beacon,
  get bonus(){return Object.assign({},bonus)},
  get near(){return near},
  get found(){return Object.assign({},found)},
  reset(){found={};save()},
  get list(){return LIST}}
})()

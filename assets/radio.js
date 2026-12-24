// Car radio: the original 追光 and 云海 recordings plus four new original instrumentals.
// Muting / pausing / backgrounding keep the old behaviour:
// everything stops on pause, resumes on play, and the "关" slot means silence.
const radio=(()=>{
 const tracks=[
  {id:'chase',title:'追光',style:'原声 · 追光',file:'chase.mp3'},
  {id:'clouds',title:'云海',style:'原声 · 云海',file:'clouds.mp3'},
  {id:'tunnel',title:'光廊脉冲',style:'电子器乐 · 126 BPM',file:'tunnel.mp3'},
  {id:'coast',title:'海岸余晖',style:'电子器乐 · 108 BPM',file:'coast.mp3'},
  {id:'summit',title:'雪岭星光',style:'电子器乐 · 116 BPM',file:'summit.mp3'},
  {id:'night',title:'夜色漫游',style:'电子器乐 · 92 BPM',file:'night.mp3'},
  {id:'carefree',title:'Carefree',style:'Kevin MacLeod · CC BY 4.0',file:'carefree.mp3'},
  {id:'venus',title:'Vibing Over Venus',style:'Kevin MacLeod · CC BY 4.0',file:'venus.mp3'},
  {id:'aitech',title:'Aitech',style:'Kevin MacLeod · CC BY 4.0',file:'aitech.mp3'},
  {id:'neon',title:'Neon Laser Horizon',style:'Kevin MacLeod · CC BY 4.0',file:'neon.mp3'},
  {id:'dreams',title:'Dreams Become Real',style:'Kevin MacLeod · CC BY 4.0',file:'dreams_real.mp3'},
  {id:'fretless',title:'Fretless',style:'Kevin MacLeod · CC BY 4.0',file:'fretless.mp3'},
  {id:'summerday',title:'Summer Day',style:'Kevin MacLeod · CC BY 4.0',file:'summer_day.mp3'},
  {id:'folkround',title:'Folk Round',style:'Kevin MacLeod · CC BY 4.0',file:'folk_round.mp3'},
  {id:'hyperultra',title:'Hyper Ultra-Racing',style:'cynicmusic · CC0 · 赛车电子',file:'hyper-ultra-racing.mp3'},
  {id:'hyperflight',title:'Hyperflight Racing',style:'cynicmusic · CC0 · 赛车电子',file:'hyperflight-racing.mp3'},
  {id:'spaceace',title:'Space Ace',style:'Sudocolon · CC0 · 太空竞速',file:'space-ace.mp3'},
  {id:'railjet',title:'RailJet Loop',style:'DST / qubodup · CC BY 3.0 · 长循环',file:'railjet-long-seamless-loop.mp3'},
  {id:'liquidflame',title:'Liquid Flame',style:'glitchart 混编 · CC BY 4.0 · 熔岩',file:'liquid-flame.mp3'},
  {id:'off',title:'关',style:'静音'}
 ]
 const button=$('musicBtn'),player=$('music'),deck=$('deck')
 let selected=0,loaded=-1,driving=false,request=0,failed=false
 let ownCtx=null,master=null,synthTimer=0,nextStep=0,step=0,activeSynth=null
 try{
  const saved=localStorage.getItem('cjStation2'),legacy=localStorage.getItem('chijingRadio')
  const previous=saved==='neon'?'chase':saved==='deep'?'clouds':saved
  const pref=tracks.findIndex(song=>song.id===(previous||['chase','clouds','off'][legacy]))
  if(pref>=0)selected=pref
 }catch{}
 const ctx=()=>{
  if(!ownCtx){
   const AC=window.AudioContext||window.webkitAudioContext
   if(!AC)return null
   try{ownCtx=new AC()}catch{return null}
  }
  return ownCtx
 }
 // ---- tiny step sequencer -------------------------------------------------
 const SCALES={
  neon:[0,3,5,7,10,12,15,19],
  deep:[0,2,3,7,9,12,14,15],
  acid:[0,1,3,5,7,8,10,12],
  drift:[0,2,5,7,9,12,14,17]
 }
 const RECIPES={
  neon:{bpm:100,root:45,pad:true,arp:.5,kick:'four'},
  deep:{bpm:118,root:41,pad:true,arp:.75,kick:'four'},
  acid:{bpm:132,root:48,pad:false,arp:.25,kick:'four'},
  drift:{bpm:84,root:43,pad:true,arp:1,kick:'soft'}
 }
 function voice(c,t,freq,dur,type,gain,filter){
  const o=c.createOscillator(),g=c.createGain()
  g.connect(master)
  o.type=type;o.frequency.value=freq
  if(filter){
   const b=c.createBiquadFilter();b.type='lowpass';b.frequency.value=filter;b.Q.value=2
   o.connect(b);b.connect(g)
  }else o.connect(g)
  g.gain.setValueAtTime(0,c.currentTime+t)
  g.gain.linearRampToValueAtTime(gain,c.currentTime+t+.012)
  g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+t+dur)
  o.start(c.currentTime+t);o.stop(c.currentTime+t+dur+.02)
 }
 function noise(c,t,dur,gain,hp){
  const len=Math.max(1,Math.floor(c.sampleRate*dur)),buf=c.createBuffer(1,len,c.sampleRate),d=buf.getChannelData(0)
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len)
  const s=c.createBufferSource();s.buffer=buf
  const f=c.createBiquadFilter();f.type='highpass';f.frequency.value=hp||5200
  const g=c.createGain();g.gain.value=gain
  s.connect(f);f.connect(g);g.connect(master)
  s.start(c.currentTime+t)
 }
 function kick(c,t,hard){
  const o=c.createOscillator(),g=c.createGain()
  o.type='sine';o.frequency.setValueAtTime(hard?132:96,c.currentTime+t)
  o.frequency.exponentialRampToValueAtTime(42,c.currentTime+t+.12)
  g.gain.setValueAtTime(hard?.9:.62,c.currentTime+t)
  g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+t+.3)
  o.connect(g);g.connect(master);o.start(c.currentTime+t);o.stop(c.currentTime+t+.32)
 }
 function schedule(){
  const c=ctx();if(!c||!activeSynth)return
  const R=RECIPES[activeSynth],scale=SCALES[activeSynth]
  const stepDur=60/R.bpm/2
  if(nextStep<c.currentTime-.08)nextStep=c.currentTime+.02
  while(nextStep<c.currentTime+.12){
   const t=nextStep-c.currentTime
   const bar=step%16,chord=[0,3,4,2][(step>>4)%4]
   // drums
   if(bar%(R.kick==='soft'?4:2)===0)kick(c,t,R.kick!=='soft'||bar===0)
   if(bar%2===1)noise(c,t,.05,.24,7200)
   if(bar%8===7)noise(c,t,.18,.12,4200)
   // bass
   if(bar%2===0){
    const n=scale[chord+((step>>1)%4===3?2:0)]
    voice(c,t,440*Math.pow(2,(R.root+n-69)/12),stepDur*1.6,'sawtooth',.22,520)
   }
   // arp
   if(bar%2===1&&Math.random()<R.arp){
    const n=scale[(step*3+chord)%scale.length]
    voice(c,t,440*Math.pow(2,(R.root+12+n-69)/12),stepDur*.9,'square',.085,2600)
   }
   // pad every bar
   if(R.pad&&bar===0){
    const n=scale[chord]
    for(const det of [-6,6]){
     const o=c.createOscillator(),g=c.createGain(),f=c.createBiquadFilter()
     o.type='sawtooth';o.frequency.value=440*Math.pow(2,(R.root+n-69)/12);o.detune.value=det
     f.type='lowpass';f.frequency.value=900;f.Q.value=2
     g.gain.setValueAtTime(0,c.currentTime+t)
     g.gain.linearRampToValueAtTime(.045,c.currentTime+t+.35)
     g.gain.linearRampToValueAtTime(.0001,c.currentTime+t+stepDur*15)
     o.connect(f);f.connect(g);g.connect(master)
     o.start(c.currentTime+t);o.stop(c.currentTime+t+stepDur*15.5)
    }
   }
   step++
   nextStep+=stepDur
  }
 }
 function startSynth(name,when){
  stopSynth()
  const c=ctx();if(!c)return false
  master=c.createGain();master.gain.value=.16;master.connect(c.destination)
  if(c.state==='suspended')c.resume().catch(()=>{})
  activeSynth=name;step=0;nextStep=c.currentTime+(when||.08)
  if(synthTimer)clearInterval(synthTimer)
  synthTimer=setInterval(schedule,25)
  schedule()
  return true
 }
 function stopSynth(){
  if(master){master.disconnect();master=null}
  activeSynth=null
  if(synthTimer){clearInterval(synthTimer);synthTimer=0}
 }
 function label(){
  const current=tracks[selected]
  button.textContent=failed?'♫ 重试':'♫ '+current.title
  button.setAttribute('aria-label',failed?'重试播放音乐':'音乐 · '+current.title)
  button.title='音乐 · '+current.title+'（M 切歌，点按打开唱片机）'
  button.classList.toggle('playing',!!(driving&&!failed&&(current.synth||current.file)&&(current.synth?!!activeSynth:!player.paused)))
  if(deck)renderDeck()
 }
 function renderDeck(){
  if(!deck||deck.hidden)return
  const current=tracks[selected]
  $('deckTitle').textContent=current.title
  $('deckStyle').textContent=current.style
  const playing=!!(driving&&(current.synth?!!activeSynth:(current.file&&!player.paused)))
  $('deckState').textContent=failed?'播放失败 · 换一首':playing?'播放中':current.id==='off'?'已静音':driving?'已暂停':'待机'
  $('deckState').className=playing?'on':''
  $('deckDiscWrap').classList.toggle('playing',playing)
  deck.querySelectorAll('[data-track]').forEach((el,i)=>el.setAttribute('aria-pressed',i===selected?'true':'false'))
  $('deckPrev').disabled=!tracks.length
  $('deckNext').disabled=!tracks.length
 }
 function sync(active){
  driving=active
  const id=++request,song=tracks[selected]
  failed=false
  if(!active){
   stopSynth();player.pause();label();return
  }
  if(song.synth){
   player.pause()
   if(activeSynth!==song.synth)failed=!startSynth(song.synth)
  }else if(song.file){
   stopSynth()
   if(loaded!==selected||player.error){loaded=selected;player.src=song.file}
   const retry=()=>{if(id!==request)return;failed=true;loaded=-1;label()}
   try{player.play()?.catch(retry)}catch(e){retry()}
  }else{stopSynth();player.pause()}
  label()
 }
 function select(i){
  selected=((i%tracks.length)+tracks.length)%tracks.length
  try{localStorage.setItem('cjStation2',tracks[selected].id)}catch{}
  sync(driving)
 }
 const change=()=>select(selected+1)
 // ---- deck UI -------------------------------------------------------------
 let dragX=0,dragAcc=0,turns=0
 function positionDeck(){
  if(!deck)return
  const floor=document.querySelector('nav').getBoundingClientRect().bottom
  deck.style.top=(driving?Math.max(8,floor+5):Math.max(6,(innerHeight-deck.offsetHeight)/2))+'px'
 }
 function openDeck(on){
  if(!deck)return
  const show=on===undefined?deck.hidden:!!on
  deck.hidden=!show
  button.setAttribute('aria-expanded',show?'true':'false')
  if(show){
   if(failed)sync(driving)
   positionDeck();renderDeck()
  }
 }
 function init(){
  if(!deck)return
  const list=$('deckTracks')
  tracks.forEach((t,i)=>{
   const b=document.createElement('button')
   b.dataset.track=i;b.textContent=t.title;b.setAttribute('aria-pressed',i===selected?'true':'false')
   b.onclick=()=>select(i)
   list.append(b)
  })
  $('deckPrev').onclick=()=>select(selected-1)
  $('deckNext').onclick=()=>select(selected+1)
  $('deckClose').onclick=()=>openDeck(false)
  const wrap=$('deckDiscWrap')
  wrap.onpointerdown=e=>{$('deckDisc').classList.add('dragging');dragX=e.clientX;dragAcc=0;wrap.setPointerCapture(e.pointerId)}
  wrap.onpointermove=e=>{
   if(!wrap.hasPointerCapture(e.pointerId))return
   const dx=e.clientX-dragX
   dragX=e.clientX;dragAcc+=dx
   const disc=$('deckDisc')
   disc.style.transform='rotate('+(dragAcc*.8+performance.now()/28)+'deg)'
   if(Math.abs(dragAcc)>56){select(selected+(dragAcc>0?1:-1));dragAcc=0}
  }
  wrap.onpointerup=wrap.onpointercancel=()=>{dragAcc=0;$('deckDisc').classList.remove('dragging');$('deckDisc').style.transform=''}
  button.onclick=()=>openDeck()
  button.setAttribute('aria-expanded','false')
  addEventListener('resize',positionDeck)
  label()
 }
 player.onplaying=label
 player.onpause=label
 player.onerror=()=>{if(driving&&tracks[selected].file){failed=true;loaded=-1;label()}}
 init()
 return {context:ctx,sync,change,select,openDeck,get index(){return selected},get track(){return tracks[selected]},get playing(){return !!(driving&&activeSynth)||(driving&&!player.paused)},tracks,
  // exposed for the licence sheet
  licence:()=>tracks.map(t=>({id:t.id,title:t.title,style:t.style,source:t.synth?'原创 · WebAudio 实时合成':t.file?'工程内置文件 '+t.file:'静音槽位（无音频）',licence:t.synth?'项目内实时合成':t.file?'项目内置配乐':'不适用'}))
 }
})()

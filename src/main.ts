import { fullscreen } from './fullscreen'
import { Upgrade } from './upgrade'
import { el, Hud } from './hud'
import { bindReleaseEvents, Input, keys } from './input'
import { Records } from './records'
import { Renderer } from './render'
import { Bike, FixedClock, STEP, type Controls } from './ride'
import { Sound } from './sound'
import { clamp, sites, World } from './world'

const DEBUG=true
const upgrade=new Upgrade(drawPaused)
const stats=el('#stats')
const query = new URLSearchParams(location.search)
const landscape=matchMedia('(orientation: landscape)')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const canvas = document.querySelector('canvas')!
const sound = new Sound()
const hud = new Hud()
const clock = new FixedClock()
const world = new World(query.get('seed') || 'sunset')
const bike = new Bike(world)
const input = new Input(()=>bike.stunts.cancel())
const records = new Records(world.key)
let renderer: Renderer
let started=false, lost=false, hidden=document.hidden
let frameId=0, last=0, time=0, hour=17.22, hudTime=0, nextSave=0
let override:Controls|undefined
let cost=0, sum=0, frames=0, nextStats=0
let viewHeight=0, viewWidth=0, left=0, top=0
let firstTouch:number|undefined

// Use one visual rectangle for the projection, both canvases and the controls.
function resize() {
  const v=window.visualViewport, style=document.documentElement.style
  const w=v?.width || innerWidth, h=v?.height || innerHeight
  const x=v?.offsetLeft || 0, y=v?.offsetTop || 0
  if (!(w>0 && h>0)) return
  if (x!==left) style.setProperty('--x',(left=x)+'px')
  if (y!==top) style.setProperty('--y',(top=y)+'px')
  if (w!==viewWidth) style.setProperty('--width',(viewWidth=w)+'px')
  if (h!==viewHeight) style.setProperty('--view',(viewHeight=h)+'px')
  drawPaused()
}

// Keep a correctly sized still behind the rotate prompt without running a game loop.
function drawPaused() {
  if (landscape.matches && !lost && !hidden && renderer && viewHeight) {
    renderer.draw(bike,started,0,time,hour,viewWidth,viewHeight,upgrade)
    if (DEBUG) showStats()
  }
}
window.addEventListener('resize',resize)
window.addEventListener('orientationchange',resize)
window.visualViewport?.addEventListener('resize',resize)
window.visualViewport?.addEventListener('scroll',resize)
const enter=fullscreen(document,el('#fullscreen'),resize)
resize()

function message(text:string) {
  const box=el('#message')
  box.hidden=!text
  box.textContent=text
}

function initGraphics() {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:true,stencil:false})
  if (!gl) {
    message('WebGL 2 が使えるブラウザで開いてください。')
    return
  }
  try {
    renderer=new Renderer(gl)
    renderer.camera.reset(bike,started)
    message('')
    lost=false
    resume()
  } catch (e) {
    console.error(e)
    message('描画を開始できません。ページを開き直してください。')
  }
}

function start(gesture:boolean,launch=true) {
  if (landscape.matches || lost || hidden || !renderer) return
  if (gesture) sound.resume(true)
  if (started) return
  started=true
  document.body.classList.add('playing')
  if (launch) input.start()
}

function release() {
  firstTouch=undefined
  input.reset()
  override=undefined
}
function resetView() {
  release()
  renderer.effects.clear()
  renderer.camera.reset(bike,started)
}
function recover() {
  bike.recover()
  resetView()
}

function suspend() {
  cancelAnimationFrame(frameId)
  frameId=0
  last=0
  release()
  clock.reset()
  sound.pause()
  records.save()
}
function resume() {
  if (lost || hidden || !renderer) return
  resize()
  if (landscape.matches || frameId) return
  if (started) {
    sound.resume()
    hud.update(bike,override??input.value,records,0,input.steering,override?!!override.gas:input.throttle)
  }
  frameId=requestAnimationFrame(frame)
}
function step() {
  const controls=override??input.read(STEP)
  bike.step(controls)
  input.airborne(bike.air>0)
  records.update(bike,hud.notify)
  renderer.effects.step(bike,renderer.quality.amount)
  hour=(hour+STEP/(hour>=19 || hour<5 ? 12 : 42))%24
}
function showStats() {
  stats.textContent=upgrade.name+(upgrade.reason?'/'+upgrade.reason:'')+'  '+renderer.quality.fps+' fps  '+cost.toFixed(1)+' ms  Q'+
    renderer.quality.level+'  '+canvas.width+'×'+canvas.height
}
function frame(now:number) {
  frameId=0
  if (landscape.matches || lost || hidden) return
  const begin=performance.now()
  const dt=last?Math.min(.25,(now-last)/1000):0
  last=now
  time+=dt
  renderer.quality.update(dt,cost)
  if (started) {
    clock.advance(dt,step)
    const controls=override??input.value
    if (input.fingers.size && (Math.abs(controls.steer)>.05 || controls.brake)) hud.guide.firstControl()
    hudTime+=dt
    if (hudTime>=.064) {
      hud.update(bike,controls,records,hudTime,input.steering,override?!!override.gas:input.throttle)
      hudTime=0
    }
    if (time>=nextSave) {
      records.save()
      nextSave=time+2
    }
    sound.update(bike,controls.gas)
  }
  renderer.camera.reduced=reduced.matches
  renderer.draw(bike,started,dt,time,hour,viewWidth,viewHeight||1,upgrade)
  sum+=performance.now()-begin
  frames++
  if (time>=nextStats) {
    cost=sum/frames
    sum=frames=0
    nextStats=time+.4
    if (DEBUG) showStats()
  }
  frameId=requestAnimationFrame(frame)
}

const soundButton=el('#sound')
soundButton.addEventListener('click',()=>{
  sound.muted=!sound.muted
  if (sound.muted) sound.pause()
  else if (started) sound.resume(true)
  soundButton.setAttribute('aria-pressed',String(sound.muted))
  soundButton.setAttribute('aria-label',sound.muted?'音を出す':'消音')
})
el('#recover').addEventListener('click',recover)
el('#start').addEventListener('click',()=>{start(true); if (started) enter()})
const brake=el('#brake'), jump=el('#jump')
function inside(e:PointerEvent, pad:HTMLElement) {
  const r=pad.getBoundingClientRect()
  return r.width>0 && e.clientX>=r.left-6 && e.clientX<=r.right+6 &&
    e.clientY>=r.top-6 && e.clientY<=r.bottom+6
}

landscape.addEventListener('change',()=>{
  if (landscape.matches) { suspend(); resize() }
  else resume()
})
window.addEventListener('pointerdown',e=>{
  if (hidden || lost || !renderer || landscape.matches || e.button!==0 || (e.target as Element).closest('#tools,#license')) return
  e.preventDefault()
  const first=!started
  start(true)
  if (!first) hud.guide.firstControl()
  // Touch and pen gain transient activation on pointerup, mouse on pointerdown.
  else if (e.pointerType==='mouse') enter()
  else firstTouch=e.pointerId
  try { canvas.setPointerCapture(e.pointerId) } catch { /* Window still receives uncaptured events. */ }
  const action=first?'gas':inside(e,jump)?'jump':inside(e,brake)?'brake':e.clientX-left>=viewWidth*.5?'gas':'steer'
  input.down(e.pointerId,action,e.clientX-left,e.clientY-top)
})
window.addEventListener('pointermove',e=>{
  input.move(e.pointerId,e.clientX-left,clamp(viewWidth*.16,52,72),e.clientY-top,viewWidth,viewHeight)
})
window.addEventListener('pointerout',e=>{
  if (!e.relatedTarget && !canvas.hasPointerCapture(e.pointerId)) input.cancel(e.pointerId)
})
bindReleaseEvents(window,screen.orientation,input,release)
window.addEventListener('pointercancel',e=>{
  if (firstTouch===e.pointerId) firstTouch=undefined
})
window.addEventListener('pointerup',e=>{
  if (!started || landscape.matches || lost || hidden) return
  sound.resume(true)
  if (firstTouch===e.pointerId) {
    firstTouch=undefined
    enter()
  }
})
window.addEventListener('contextmenu',e=>e.preventDefault())
window.addEventListener('touchmove',e=>e.preventDefault(),{passive:false})
window.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false})
window.addEventListener('keydown',e=>{
  if (hidden || lost || !renderer || landscape.matches || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code==='KeyR' && started) { recover(); return }
  if (!keys.includes(e.code) && e.code!=='Enter') return
  if ((e.target as Element)?.closest('#tools,#license') && (e.code==='Enter'||e.code==='Space')) return
  e.preventDefault()
  if (e.repeat) return
  const first=!started
  start(true,e.code==='Enter')
  if (first) enter()
  input.keyDown(e.code)
})
document.addEventListener('visibilitychange',()=>{
  hidden=document.hidden
  if (hidden) suspend()
  else resume()
})
window.addEventListener('pagehide',()=>{hidden=true; suspend()})
window.addEventListener('pageshow',()=>{hidden=document.hidden; resume()})
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  lost=true
  suspend()
  message('描画の復帰を待っています…')
})
canvas.addEventListener('webglcontextrestored',initGraphics)

if (DEBUG) {
  stats.hidden=false
  const debug={
    get position(){ return {x:bike.x,y:bike.y,z:bike.z,yaw:bike.yaw} },
    get speed(){ return bike.speed*3.6 },
    get backend(){ return upgrade.name },
    get gpuState(){ return upgrade.phase },
    get fallback(){ return upgrade.reason },
    get fps(){ return renderer?.quality.fps },
    get drawCalls(){ return renderer?.calls },
    get quality(){ return renderer?.quality.level },
    get surface(){ return bike.ground },
    get hour(){ return hour },
    get airborne(){ return bike.air>0 },
    get contactRatio(){ return bike.contactRatio },
    get airSeconds(){ return bike.airTicks*STEP },
    get elapsed(){ return bike.elapsedTicks*STEP },
    get dustCount(){ return renderer?.effects.dustCount },
    get dustInView(){ return renderer?.effects.dustInView },
    get frameMs(){ return cost },
    get shaderMs(){ return renderer?.shaderMs },
    get resolution(){ return [canvas.width,canvas.height] },
    get pose(){ return {yaw:bike.yaw,pitch:bike.pitch,lean:bike.lean,quaternion:Array.from(bike.stunts.rotation)} },
    get charge(){ return bike.stunts.charge },
    get rotation(){ return {axis:bike.stunts.axis,radians:bike.stunts.angle,turns:bike.stunts.turns} },
    get trick(){ const s=bike.stunts; return {name:s.label,result:s.result,chain:s.chain,crash:s.crash,boost:s.boost} },
    get controls(){ return {...(override??input.value)} },
    get clearance(){ return bike.clearance },
    get gliding(){ return bike.gliding },
    get breaks(){ return bike.contacts.breaks },
    get kicks(){ return bike.contacts.kicks },
    get slide(){ return bike.slide },
    get steer(){ return bike.steer },
    get reducedMotion(){ return reduced.matches },
    get paused(){ return hidden || lost || landscape.matches },
    get records(){ return {speed:records.speed,jump:records.jump,combo:records.combo,found:records.found} },
    seed:world.key,sites,
    teleport(x:number,z:number,yaw=0) {
      if (![x,z,yaw].every(Number.isFinite)) return
      start(false,false)
      bike.place(x,z,yaw)
      resetView()
    },
    setTime(h:number) { if (Number.isFinite(h)) hour=((h%24)+24)%24 },
    setInput(c?:Partial<Controls>|null) {
      if (!c) {release(); return}
      if (!override) release()
      start(false,false)
      override={gas:clamp(c.gas||0),brake:clamp(c.brake||0),steer:clamp(c.steer||0,-1,1),
        jump:Number(!!c.jump),flip:clamp(c.flip||0,-1,1),roll:clamp(c.roll||0,-1,1)}
    },
  }
  Object.assign(window,{__game:debug})
}

initGraphics()
void upgrade.start(query.get('gpu'),window.navigator?.gpu)
const liffId=import.meta.env.VITE_LIFF_ID?.trim()
if (liffId) {
  void import('@line/liff').then(({default:liff})=>liff.init({liffId,withLoginOnExternalBrowser:false}))
    .catch(()=>console.warn('LINE 連携なしで起動しました。'))
}

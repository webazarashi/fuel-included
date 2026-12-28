import { el, Hud } from './hud'
import { bindReleaseEvents, Input, keys } from './input'
import { Records } from './records'
import { Renderer } from './render'
import { Bike, FixedClock, STEP, type Controls } from './ride'
import { Sound } from './sound'
import { clamp, sites, World } from './world'

const query = new URLSearchParams(location.search)
const landscape=matchMedia('(orientation: landscape)')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const canvas = document.querySelector('canvas')!
const sound = new Sound()
const hud = new Hud()
const input = new Input()
const clock = new FixedClock()
const world = new World(query.get('seed') || 'sunset')
const bike = new Bike(world)
const records = new Records(world.key)
let renderer: Renderer
let started=false, lost=false, hidden=document.hidden
let frameId=0, last=0, time=0, hour=17.22, hudTime=0, nextSave=0
let override:Controls|undefined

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
  if (landscape.matches || lost || hidden || !renderer || frameId) return
  if (started) sound.resume()
  frameId=requestAnimationFrame(frame)
}
function step() {
  const controls=override??input.read(STEP)
  bike.step(controls)
  records.update(bike,hud.notify)
  renderer.effects.step(bike,renderer.quality.amount)
  hour=(hour+STEP/(hour>=19 || hour<5 ? 12 : 42))%24
}
function frame(now:number) {
  frameId=0
  if (landscape.matches || lost || hidden) return
  const dt=last?Math.min(.25,(now-last)/1000):0
  last=now
  time+=dt
  renderer.quality.update(dt)
  if (started) {
    clock.advance(dt,step)
    const controls=override??input.value
    if (input.fingers.size && (Math.abs(controls.steer)>.05 || controls.brake)) hud.guide.firstControl()
    hudTime+=dt
    if (hudTime>=.064) {
      hud.update(bike,controls,records,hudTime)
      hudTime=0
    }
    if (time>=nextSave) {
      records.save()
      nextSave=time+2
    }
    sound.update(bike,controls.gas)
  }
  renderer.camera.reduced=reduced.matches
  renderer.draw(bike,started,dt,time,hour)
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
el('#start').addEventListener('click',()=>start(true))
const brake=el('#brake')

landscape.addEventListener('change',()=>landscape.matches?suspend():resume())
window.addEventListener('pointerdown',e=>{
  if (landscape.matches || e.button!==0 || (e.target as Element).closest('#tools')) return
  e.preventDefault()
  const first=!started
  start(true)
  if (!first) hud.guide.firstControl()
  canvas.setPointerCapture(e.pointerId)
  const r=brake.getBoundingClientRect()
  const braking=!first && r.width>0 && e.clientX>=r.left-8 && e.clientX<=r.right+8 &&
    e.clientY>=r.top-15 && e.clientY<=r.bottom+16
  input.down(e.pointerId,braking?'brake':first||e.clientX>=innerWidth*.5?'gas':'steer',e.clientX,e.clientY)
})
window.addEventListener('pointermove',e=>{
  input.move(e.pointerId,e.clientX,clamp(innerWidth*.16,52,72),e.clientY)
})
bindReleaseEvents(window,screen.orientation,input,release)
window.addEventListener('pointerup',()=>{
  if (started && !landscape.matches && !lost && !hidden) sound.resume(true)
})
window.addEventListener('contextmenu',e=>e.preventDefault())
window.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false})
window.addEventListener('keydown',e=>{
  if (landscape.matches || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code==='KeyR' && started) { recover(); return }
  if (!keys.includes(e.code) && e.code!=='Enter') return
  if ((e.target as Element)?.closest('#tools') && (e.code==='Enter'||e.code==='Space')) return
  e.preventDefault()
  if (e.repeat) return
  start(true,e.code==='Enter')
  input.pressed.add(e.code)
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

if (query.get('debug')==='1') {
  const debug={
    get position(){ return {x:bike.x,y:bike.y,z:bike.z,yaw:bike.yaw} },
    get speed(){ return bike.speed*3.6 },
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
    get hits(){ return bike.contacts.hits },
    get lastHit(){ return bike.contacts.last },
    get kicks(){ return bike.contacts.kicks },
    get slide(){ return bike.slide },
    get steer(){ return bike.steer },
    get reducedMotion(){ return reduced.matches },
    get paused(){ return hidden || lost || landscape.matches },
    get records(){ return {speed:records.speed,jump:records.jump,found:records.found} },
    seed:world.key,sites,
    teleport(x:number,z:number,yaw=0) {
      if (![x,z,yaw].every(Number.isFinite)) return
      start(false,false)
      bike.place(x,z,yaw)
      resetView()
    },
    setTime(h:number) { if (Number.isFinite(h)) hour=((h%24)+24)%24 },
    setInput(c?:Partial<Controls>|null) {
      release()
      if (!c) return
      start(false,false)
      override={gas:clamp(c.gas||0),brake:clamp(c.brake||0),steer:clamp(c.steer||0,-1,1)}
    },
  }
  Object.assign(window,{__game:debug})
}

initGraphics()
const liffId=import.meta.env.VITE_LIFF_ID?.trim()
if (liffId) {
  void import('@line/liff').then(({default:liff})=>liff.init({liffId,withLoginOnExternalBrowser:false}))
    .catch(()=>console.warn('LINE 連携なしで起動しました。'))
}

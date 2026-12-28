import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import markup from '../index.html?raw'

const styles=readFileSync(new URL('../src/style.css',import.meta.url),'utf8')
const audio=vi.hoisted(()=>({pause:vi.fn(),resume:vi.fn()}))
vi.mock('../src/sound',()=>({Sound:class {
  resume=audio.resume
  pause=audio.pause
  update(){}
}}))
vi.mock('../src/render',()=>({Renderer:class {
  camera={reduced:false,reset(){}}
  effects={clear(){},step(){}}
  quality={amount:1,level:2,fps:60,update(){}}
  draw(){}
}}))

class ElementStub extends EventTarget {
  width=720; height=1280; hidden=false
  textContent=''
  style={setProperty:vi.fn()}
  flags=new Set<string>()
  classList={
    add:(s:string)=>this.flags.add(s),
    toggle:(s:string,on:boolean)=>on?this.flags.add(s):this.flags.delete(s),
  }
  constructor(public id:string) {super()}
  setAttribute(){}
  getContext(){return {}}
  closest(){return null}
  setPointerCapture(){}
  hasPointerCapture(){return false}
  getBoundingClientRect() {
    const top=this.id==='#jump'?489:550
    const left=this.id==='#jump'?289:212
    return {left,top,bottom:top+58,right:left+58,width:58}
  }
}
type Debug={
  elapsed:number,charge:number,airborne:boolean,paused:boolean,frameMs:number,
  controls:{gas:number,steer:number,brake:number},trick:{name:string,result:string},
  setInput(c:object|null):void,teleport(x:number,z:number):void
}
let doc:EventTarget & {hidden:boolean}, win:EventTarget & {__game?:Debug}
let landscape:EventTarget & {matches:boolean}, viewport:EventTarget & {height:number}
let game:Debug, tick:FrameRequestCallback|undefined, now:number
const elements=new Map<string,ElementStub>()
function el(id:string) {
  if (!elements.has(id)) elements.set(id,new ElementStub(id))
  return elements.get(id)!
}
function emit(t:EventTarget,type:string,data={}) {
  t.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),data))
}
function frames(n:number) {
  for(let i=0;i<n;i++) {
    now+=1000/60
    const callback=tick
    tick=undefined
    callback?.(now)
  }
}
function pointer(type:string,id:number,x:number,y:number) {
  emit(win,'pointer'+type,{pointerId:id,clientX:x,clientY:y,button:0})
}
function persistent() {
  expect(el('body').flags.has('playing')).toBe(true)
  for(const id of ['#gas','#steer','#jump','#brake','#pads','#hud','#stats']) expect(el(id).hidden,id).toBe(false)
  expect(el('#message').hidden).toBe(true)
  expect(tick).toBeDefined()
}
beforeEach(async()=>{
  vi.resetModules()
  elements.clear()
  vi.clearAllMocks()
  now=0
  win=Object.assign(new ElementStub('window'),{visualViewport:viewport=Object.assign(new EventTarget(),{height:640})})
  doc=Object.assign(new EventTarget(),{hidden:false,querySelector:el,body:el('body'),documentElement:el('html')})
  Object.assign(doc,{fullscreenEnabled:true,exitFullscreen:vi.fn()})
  Object.assign(el('html'),{requestFullscreen:vi.fn()})
  landscape=Object.assign(new EventTarget(),{matches:false})
  vi.stubGlobal('window',win)
  vi.stubGlobal('document',doc)
  vi.stubGlobal('screen',{})
  vi.stubGlobal('localStorage',undefined)
  vi.stubGlobal('location',{search:''})
  vi.stubGlobal('innerWidth',360)
  vi.stubGlobal('innerHeight',640)
  vi.stubGlobal('matchMedia',(q:string)=>q.includes('orientation')?landscape:{matches:false})
  vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{tick=fn;return 1})
  vi.stubGlobal('cancelAnimationFrame',()=>{tick=undefined})
  await import('../src/main')
  game=win.__game!
  emit(win,'pointerdown',{pointerId:1,pointerType:'touch',clientX:317,clientY:580,button:0})
  frames(6)
})
afterEach(()=>vi.unstubAllGlobals())

it('retains controls at 12s without a debug query and separates the temporary hint from pads',()=>{
  frames(720)
  expect(game.elapsed).toBeGreaterThan(12)
  expect(el('#stats').textContent).toMatch(/60 fps +[\d.]+ ms +Q2 +720×1280/)
  expect(el('#gas').flags.has('held')).toBe(true)
  pointer('up',1,317,580)
  frames(10)
  expect(el('#gas').flags.has('held')).toBe(false)
  expect(styles).not.toMatch(/#pads\s*\{[^}]*opacity:\s*0/)
  for(const id of ['gas','steer','brake','jump']) expect(markup).toContain('id="'+id+'"')
  persistent()
})

for(const what of ['pointercancel','lostpointercapture','outside','pointerout']) {
  it('keeps the gas finger when a charged jump gets '+what,()=>{
    pointer('down',2,320,504)
    frames(15)
    expect(game.charge).toBeGreaterThan(.2)
    if (what==='outside') pointer('move',2,375,550)
    else emit(win,what,{pointerId:2})
    frames(9)
    expect(game.charge).toBe(0)
    expect(game.airborne).toBe(false)
    expect(game.controls.gas).toBe(1)
    expect(el('#jump').flags.has('held')).toBe(false)
    persistent()
  })
}

it('launches with two fingers, swipes on the accelerator and lands without losing the HUD',()=>{
  pointer('down',2,320,510)
  frames(15)
  pointer('up',2,320,510)
  emit(win,'lostpointercapture',{pointerId:2})
  frames(3)
  expect(game.airborne).toBe(true)
  pointer('move',1,317,502)
  frames(8)
  expect(game.trick.name).toBe('前転')
  pointer('move',1,317,580)
  frames(62)
  expect(game.trick.result).toBe('成功')
  expect(el('#trick').textContent).toMatch(/前転 ×1.*成功/)
  expect(game.controls.gas).toBe(1)
  persistent()
})

it('handles a one-finger charged jump and barrel roll without a release',()=>{
  pointer('up',1,317,580)
  pointer('down',2,314,511)
  frames(37)
  expect(game.airborne).toBe(true)
  pointer('move',2,249,511)
  frames(7)
  expect(game.trick.name).toBe('左ひねり')
  pointer('up',2,249,511)
  frames(95)
  expect(game.trick.result).toBe('成功')
  persistent()
})

it('follows LINE header changes while running and on return from landscape',()=>{
  viewport.height=511
  emit(viewport,'resize')
  expect(el('html').style.setProperty).toHaveBeenCalledWith('--view','511px')
  expect(game.controls.gas).toBe(1)
  landscape.matches=true
  emit(landscape,'change')
  expect(game.paused).toBe(true)
  expect(tick).toBeUndefined()
  viewport.height=640
  landscape.matches=false
  emit(landscape,'change')
  frames(6)
  expect(el('html').style.setProperty).toHaveBeenLastCalledWith('--view','640px')
  expect(game.controls.gas).toBe(0)
  persistent()
})

for(const reason of ['visibility','page','webgl']) {
  it('resumes once without stale inputs or a time jump after '+reason,()=>{
    pointer('down',2,318,505)
    frames(9)
    const before=game.elapsed
    if (reason==='visibility') {doc.hidden=true;emit(doc,'visibilitychange')}
    if (reason==='page') emit(win,'pagehide')
    if (reason==='webgl') {
      emit(el('canvas'),'webglcontextlost')
      expect(el('#message').hidden).toBe(false)
    }
    expect(game.paused).toBe(true)
    expect(tick).toBeUndefined()
    expect(audio.pause).toHaveBeenCalled()
    frames(300)
    if (reason==='visibility') {doc.hidden=false;emit(doc,'visibilitychange')}
    if (reason==='page') emit(win,'pageshow')
    if (reason==='webgl') emit(el('canvas'),'webglcontextrestored')
    frames(8)
    expect(game.elapsed-before).toBeCloseTo(7/60,2)
    expect(game.controls.gas).toBe(0)
    expect(game.charge).toBe(0)
    expect(game.airborne).toBe(false)
    expect(audio.resume).toHaveBeenLastCalledWith()
    persistent()
  })
}

it('keeps the record, discovery, trick and diagnostics on separate rows inside safe insets',()=>{
  game.teleport(0,180)
  frames(15)
  expect(el('#toast').textContent).toContain('発見')
  expect(el('#best').textContent).toContain('最高速')
  const offsets=['stats','best','toast','trick'].map(id=>{
    const rule=styles.split('#'+id+' {').at(-1)!
    return Number(rule.match(/top:\s*calc\(var\(--top\) \+ (\d+)px\)/)?.[1])
  })
  const heights=[15,17,19,25]
  for(let i=1;i<4;i++) expect(offsets[i]).toBeGreaterThan(offsets[i-1]+heights[i-1])
  for(const edge of ['top','bottom','left','right']) expect(styles).toContain('env(safe-area-inset-'+edge+')')
  expect(styles).toContain('inset:0 var(--right) var(--bottom) var(--left)')
  persistent()
})

it('tracks fractional visual viewport size and offsets after a scroll and a page restore',()=>{
  const set=el('html').style.setProperty
  Object.assign(viewport,{width:354.5,height:518.75,offsetLeft:3,offsetTop:27.25})
  emit(viewport,'scroll')
  expect(set).toHaveBeenCalledWith('--x','3px')
  expect(set).toHaveBeenCalledWith('--y','27.25px')
  expect(set).toHaveBeenCalledWith('--width','354.5px')
  expect(set).toHaveBeenCalledWith('--view','518.75px')
  emit(win,'pagehide')
  Object.assign(viewport,{width:360,height:610,offsetLeft:0,offsetTop:0})
  emit(win,'pageshow')
  frames(2)
  expect(set).toHaveBeenCalledWith('--y','0px')
  expect(set).toHaveBeenLastCalledWith('--view','610px')
  persistent()
})

it('starts immediately and requests fullscreen only on release of the first touch',()=>{
  const request=(el('html') as unknown as HTMLElement).requestFullscreen
  expect(game.controls.gas).toBe(1)
  pointer('down',2,320,504)
  pointer('up',2,320,504)
  expect(request).not.toHaveBeenCalled()
  pointer('up',1,317,580)
  expect(request).toHaveBeenCalledWith({navigationUI:'hide'})
  emit(doc,'fullscreenchange')
  pointer('down',3,317,580)
  pointer('up',3,317,580)
  expect(request).toHaveBeenCalledOnce()
  persistent()
})

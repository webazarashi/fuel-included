import { afterEach, expect, it, vi } from 'vitest'
import { fullscreen } from '../src/fullscreen'

afterEach(()=>vi.unstubAllGlobals())

function setup(enabled=true, installed=false) {
  vi.stubGlobal('matchMedia',()=>({matches:installed}))
  const resize=vi.fn()
  const attrs=new Map<string,string>()
  const button=Object.assign(new EventTarget(),{
    hidden:true,
    setAttribute:(name:string,value:string)=>attrs.set(name,value),
  })
  const request=vi.fn(async()=>change(true))
  const exit=vi.fn(async()=>change(false))
  const root={requestFullscreen:request}
  const doc=Object.assign(new EventTarget(),{
    fullscreenEnabled:enabled,documentElement:root,fullscreenElement:null as object|null,exitFullscreen:exit,
  })
  function change(full:boolean) {
    doc.fullscreenElement=full?root:null
    doc.dispatchEvent(new Event('fullscreenchange'))
  }
  const first=fullscreen(doc as unknown as Document,button as unknown as HTMLElement,resize)
  const click=()=>button.dispatchEvent(new Event('click'))
  return {button,attrs,request,exit,resize,first,click,change}
}

it('uses the root in the activating event and updates the exit control',async()=>{
  const f=setup()
  f.first()
  expect(f.request).toHaveBeenCalledWith({navigationUI:'hide'})
  expect(f.attrs.get('aria-pressed')).toBe('true')
  expect(f.resize).toHaveBeenCalledOnce()
  await Promise.resolve()
  f.click()
  expect(f.exit).toHaveBeenCalledOnce()
  expect(f.attrs.get('aria-pressed')).toBe('false')
  expect(f.resize).toHaveBeenCalledTimes(2)
})

it('respects a browser exit and only re-enters via the manual button',async()=>{
  const f=setup()
  f.first()
  await Promise.resolve()
  f.change(false)
  f.first()
  f.first()
  expect(f.request).toHaveBeenCalledOnce()
  expect(f.attrs.get('aria-label')).toBe('全画面にする')
  f.click()
  expect(f.request).toHaveBeenCalledTimes(2)
})

for (const reason of ['unsupported','already fullscreen']) {
  it('hides the toggle and never requests if '+reason,()=>{
    const f=setup(reason!=='unsupported',reason==='already fullscreen')
    f.first()
    f.click()
    expect(f.button.hidden).toBe(true)
    expect(f.request).not.toHaveBeenCalled()
  })
}

for (const kind of ['rejection','exception']) {
  it('silently handles '+kind+' without retrying until a manual tap',async()=>{
    const f=setup()
    if (kind==='rejection') f.request.mockRejectedValueOnce(new DOMException('denied'))
    else f.request.mockImplementationOnce(()=>{throw new TypeError('disabled')})
    f.first()
    await Promise.resolve()
    f.first()
    expect(f.attrs.get('aria-pressed')).toBe('false')
    expect(f.request).toHaveBeenCalledOnce()
    f.click()
    expect(f.request).toHaveBeenCalledTimes(2)
    expect(f.attrs.get('aria-pressed')).toBe('true')
  })
}

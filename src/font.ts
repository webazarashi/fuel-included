import { sites } from './world'

// Only static UI glyphs go to Fonts. Keep Japanese out of the numeric subsets.
function subset(weight:number, text:string) {
  const link=document.createElement('link')
  link.rel='stylesheet'
  link.href='https://fonts.googleapis.com/css2?family=LINE+Seed+JP:wght@'+weight+
    '&display=swap&text='+encodeURIComponent([...new Set(text)].join(''))
  document.head.append(link)
}

window.addEventListener('load',()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
  const digits='0123456789'
  subset(400,digits+' .×/WebGPUFL2ADVTIMORSHCKQYPgsfpm')
  subset(700,digits+' included km/h.×タップで走るライセンス左右にスライドブレーキジャンプアクセル長押しで高く'+
    '最高速最長連続を発見技後転前ひねり成功ふらつき倒画面を縦に戻してください'+sites.map(s=>s.name).join(''))
  subset(800,'FUEL'+digits)
})),{once:true})

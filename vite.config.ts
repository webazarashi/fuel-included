import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

// Read the generated Material data without importing React or executing the package.
type Icon = {tag:string, attr:Record<string,string>, child:Icon[]}
function markup(node:Icon):string {
  const attrs=Object.entries(node.attr).map(([k,v])=>' '+k+'="'+v+'"').join('')
  return '<'+node.tag+attrs+'>'+node.child.map(markup).join('')+'</'+node.tag+'>'
}

export default defineConfig({
  base: './',
  build: { target: 'es2020' },
  plugins: [{
    name: 'material-icons',
    transformIndexHtml(html) {
      const md=readFileSync('node_modules/react-icons/md/index.mjs','utf8')
      return html.replace(/<!--(Md\w+)-->/g,(_,name:string)=>{
        const start=md.indexOf('export function '+name+' (props)')
        if (start<0) throw Error('Missing icon '+name)
        const line=md.slice(start,md.indexOf('};',start))
        const icon:Icon=JSON.parse(line.slice(line.indexOf('GenIcon(')+8,line.indexOf(')(props)')))
        icon.attr['aria-hidden']='true'
        icon.attr.class=name
        return markup(icon)
      })
    },
  }],
})

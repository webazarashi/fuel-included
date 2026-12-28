import { Mesh, type Vec } from './mesh'
import { wheelBase } from './ride'

const soot = 0x171923, rubber = 0x272632, navy = 0x233042, steel = 0x858889
const chrome = 0xe3e2ce, gold = 0xffad29, orange = 0xff4913, bone = 0xfff6d7, red = 0xea2714
const blue = 0x316778

function wheel(m: Mesh, z: number, w: number) {
  const at = (a: number, r: number, x=0): Vec => [x,.36+r*Math.cos(a),z+r*Math.sin(a)]
  const profile = [[-.79,.245],[-1,.294],[-.77,.342],[.77,.342],[1,.294],[.79,.245]]
  for (let i=0;i<32;i++) {
    const a = Math.PI*i/16, b = Math.PI*(i+1)/16
    for (let j=1;j<profile.length;j++) {
      const [x,r] = profile[j-1], [y,t] = profile[j]
      m.quad(at(a,r,w*x),at(b,r,w*x),at(b,t,w*y),at(a,t,w*y),j===3?soot:rubber)
    }
    for (const side of [-1,1]) {
      m.box(at(a,.349,w*side*.48),[w*.89,.029,.042],i%2?0x292937:0x343240,-a)
      m.quad(at(a,.245,side*.048),at(b,.245,side*.048),at(b,.215,side*.048),at(a,.215,side*.048),gold)
    }
    if (i%2===0) m.tube(at(a,.044,i%4?.06:-.06),at(b,.23),.006,chrome,.005,4)
  }
  m.tube([-.09,.36,z],[.09,.36,z],.054,steel)
  m.tube([-.072,.36,z],[-.056,.36,z],.114,steel,.114,12)
}

export function motorcycle() {
  const m = new Mesh()
  const half = wheelBase/2
  m.part = 1
  wheel(m,-half,.117)
  m.part = 2
  wheel(m,half,.087)
  m.part = 3
  m.oval([0,.488,.02],[.205,.249,.268],soot)
  m.box([0,.308,0],[.35,.095,.53],steel)
  for (let j=0;j<6;j++) m.box([0,.55+j*.026,.102],[.34,.012,.201],steel)
  for (const side of [-1,1]) {
    const x = side*.148
    m.tube([x,.36,-half],[x,.44,-.08],.042,steel,.068,5)
    m.tube([x,.4,-.05],[x,.86,-.46],.037,orange)
    m.tube([x,.33,.22],[x,.894,.43],.029,chrome)
    m.tube([x,.3,-.13],[x,.32,.23],.025,chrome)
    m.tube([x,.44,0],[x,.9,.41],.037,orange)
    m.tube([x,.88,-.78],[x,.73,.32],.032,orange)
    m.tube([x,.5,-.02],[x*1.36,.5,-.02],.126,steel)
    m.tube([x,.5,-.02],[x*1.44,.5,-.02],.092,navy)
    m.box([x,.8,-.42],[.048,.22,.475],bone,-.15)
    m.box([x*1.18,.812,-.438],[.024,.124,.356],orange,-.15)
    m.box([x*1.31,.79,.267],[.065,.326,.309],orange,.31)
    m.box([x*1.57,.81,.28],[.018,.079,.274],bone,.5)
    m.tube([x,.384,-.135],[x*2,.384,-.135],.034,soot)
  }
  m.tube([0,.44,-.41],[0,.84,-.22],.054,gold)
  m.oval([0,.879,.187],[.236,.201,.33],orange)
  m.box([0,.906,-.274],[.312,.119,.779],navy,-.084)
  m.box([0,.939,-.766],[.295,.081,.484],orange,-.15)
  m.box([0,.892,-.967],[.259,.059,.088],soot)
  m.box([0,.892,-1.015],[.198,.035,.026],0xff1810)
  m.box([0,.817,-.94],[.156,.086,.026],chrome,.29)
  m.tube([.213,.717,-.482],[.213,.826,-.932],.081,steel,.07,10)
  m.tube([.213,.826,-.932],[.213,.83,-.95],.058,soot)
  m.tube([.215,.75,-.622],[.215,.787,-.77],.082,navy)
  m.part = 4
  m.box([0,.849,.828],[.235,.068,.561],orange,.024)
  m.box([0,1.002,.56],[.34,.295,.085],bone,-.2)
  m.box([0,1.027,.609],[.26,.141,.035],gold)
  for (const side of [-1,1]) {
    const x = side*.121
    m.tube([x,.36,half],[x,1.128,.402],.036,chrome)
    m.tube([x,.617,.65],[x,1.118,.407],.047,gold)
    m.tube([0,1.131,.414],[side*.306,1.21,.357],.023,steel)
    m.tube([side*.278,1.21,.357],[side*.448,1.21,.315],.03,soot)
    m.box([side*.366,1.232,.419],[.208,.09,.061],orange)
  }
  m.part = 3
  // Rider, boots, armour and pack.
  m.oval([0,1.036,-.16],[.224,.173,.214],navy)
  m.tube([0,1.073,-.162],[0,1.506,.057],.184,blue,.251,9)
  for (const side of [-1,1]) {
    const x = side*.224
    m.tube([x*.61,1.059,-.21],[x,.822,.128],.139,navy,.12)
    m.oval([x,.82,.125],[.127,.139,.131],rubber)
    m.tube([x,.824,.115],[x,.458,-.145],.105,soot,.077)
    m.tube([x,.716,.046],[x,.48,-.129],.112,bone,.085)
    m.tube([x,.64,-.011],[x,.59,-.048],.118,orange,.109)
    m.box([x,.44,-.046],[.178,.139,.336],rubber,.07)
    m.oval([x,1.467,.056],[.131,.126,.143],bone)
    m.tube([x,1.48,.039],[side*.389,1.265,.099],.123,blue,.088)
    m.tube([x*1.13,1.433,.05],[side*.31,1.366,.066],.123,orange,.11)
    m.tube([side*.39,1.264,.09],[side*.354,1.202,.34],.092,navy,.067)
    m.oval([side*.36,1.217,.323],[.091,.076,.086],soot)
    m.tube([side*.144,1.527,.055],[side*.151,1.327,-.21],.035,soot)
  }
  m.box([0,1.335,-.276],[.327,.426,.147],soot,.4)
  m.box([0,1.34,-.342],[.298,.37,.104],0x935031,.4)
  m.box([0,1.397,-.38],[.298,.14,.08],0xbf7542,.4)
  for (const x of [-.092,.092]) m.box([x,1.326,-.41],[.037,.324,.028],navy,.4)
  m.box([0,1.365,-.425],[.076,.043,.021],chrome,.4)
  m.tube([0,1.483,.042],[0,1.635,.086],.157,red,.15,11)
  m.oval([0,1.736,.124],[.199,.214,.235],bone,14,10)
  m.oval([0,1.742,.12],[.092,.222,.247],orange,12,10)
  m.oval([0,1.734,.121],[.034,.225,.251],navy,10,10)
  m.oval([0,1.741,.168],[.21,.074,.236],soot,14)
  m.oval([0,1.749,.237],[.191,.08,.178],0x297b88,12)
  m.box([0,1.859,.315],[.398,.032,.247],orange,.072)
  m.box([0,1.625,.319],[.266,.089,.163],bone,-.282)
  m.part = 5
  for (let j=0;j<9;j++) {
    const flap = (i:number,k:number):Vec => [-.083-i*.047,1.566-i*.021+k*.095,-.013-i*.093+k*.024]
    m.quad(flap(j,0),flap(j,1),flap(j+1,1),flap(j+1,0),j===7?gold:red)
  }
  return m
}

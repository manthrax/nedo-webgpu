// Each guide maps a point on the original square into display space.
// a, b and c are successive smooth fold amounts in [0,1].
const {abs,sign,max,min,sin,cos,PI}=Math
const mix=(x,y,t)=>x+(y-x)*t
const ease=t=>.5-.5*cos(PI*min(1,max(0,t)))
const wave=x=>1-abs((x+1)%2-1)

export const models={
  crane:{title:'Paper crane',color:0xff6846,description:'One guided sheet. The later folds stretch the mesh. Playback pauses at the crane. Release tests it under gravity.'},
  box:{title:'Corner box',color:0xff8156,description:'Raise the walls together, then wrap each corner flap. Release the finished box to test it under gravity.'},
  airplane:{
    title:'Paper airplane',color:0x6fc4ff,
    stages:['Taper the nose','Pinch the keel','Lift the wings'],
    pose(u,v,a,b,c){
      const x=abs(u),taper=1-.44*a*(v+1)
      const w=x*taper,keel=min(w,.14*taper),wing=w-keel
      return [sign(u)*(w-.72*b*keel-.09*c*wing),v+.33*a*(1-x)*(1-v)/2,
        .95*b*keel+.23*c*wing+.42*c*max(0,x-.83)]
    }
  },
  butterfly:{
    title:'Butterfly',color:0xd990ff,
    stages:['Gather the body','Separate the lobes','Raise the wings'],
    pose(u,v,a,b,c){
      const x=abs(u),notch=max(0,1-abs(v)*2)
      const wing=x*(1-.44*b*notch-.22*b*max(0,-v))
      return [sign(u)*wing*(1-.19*c),v*(1-.75*a*(1-x)),
        .18*a*min(1,x*6)+c*wing*(.36+.39*abs(v))+.13*b*max(0,1-abs(v)*2)*x]
    }
  },
  sailboat:{
    title:'Sailboat',guide:155000,color:0x54cfcc,
    stages:['Taper the hull','Raise the gunwales','Pull up the sail'],
    pose(u,v,a,b,c){
      const x=(u+v)/Math.SQRT2,y=(v-u)/Math.SQRT2
      const w=abs(y),ridge=max(0,1-abs(x+.08)-w*2)
      return [x, y*(1-.39*a-.14*b),.26*b*w+.27*b*abs(x)+1.03*c*ridge]
    }
  },
  frog:{
    title:'Frog',color:0x97da6c,
    stages:['Pleat the hind legs','Shape the head','Arch the back'],
    pose(u,v,a,b,c){
      const x=abs(u),rear=max(0,-v),knee=max(0,1-abs(v+.5)*3)
      const foot=max(0,1-abs(v-.25)*4)
      const w=1-.56*a*knee-.49*b*max(0,v)+.26*b*foot-.36*b*max(0,1-abs(v-.55)*4)
      return [u*w,v*(1-.35*a*rear)+.34*a*rear*(1-x),
        .34*a*knee*x+.53*c*(1-x)*(1-.6*abs(v))+.23*b*max(0,v)-.17*b*x*foot]
    }
  },
  waterbomb:{
    title:'Waterbomb',color:0x59b5fa,
    stages:['Pinch the diagonals','Tuck the corners','Expand the upper facets'],
    pose(u,v,a,b,c){
      const x=abs(u),y=abs(v),d=max(0,x+y-1)
      return [u-sign(u)*.91*b*d,v-sign(v)*.91*b*d,
        -.78*a*d+(.14*a+.62*c)*max(0,1-x-y)]
    }
  },
  lotus:{
    title:'Lotus',guide:160000,color:0xff83ad,
    stages:['Cup the center','Pleat the petals','Open the tips'],
    pose(u,v,a,b,c){
      const r=max(abs(u),abs(v)),s=min(abs(u),abs(v))
      const pleat=abs(r-2*s),scale=1-.38*a+.37*c*pleat
      return [u*scale,v*scale,.62*a*r+.55*b*pleat-.34*c*max(0,r-.6)]
    }
  },
  miura:{
    title:'Miura-ori',guide:90000,color:0xf5bc52,
    stages:['Set the zigzags','Compress the sheet','Deploy the array'],
    pose(u,v,a,b,c){
      // The zigzag offset keeps adjacent panels at a constant angle
      // once the initial flat parallelogram layout has been established.
      const angle=1.03*b-.41*c,skew=.32*a/cos(angle)
      return [u*cos(angle)+skew*(wave((v+1)*2)-.5)/2,
        v*Math.sqrt(1-skew*skew),sin(angle)*wave((u+1)*4)/4]
    }
  },
  kresling:{
    title:'Kresling cylinder',guide:90000,description:'An open seam lets the sheet roll, twist and compress. The edges stay unjoined during release.',color:0xa89aff,
    stages:['Roll the sheet','Twist the rings','Compress the cylinder'],
    pose(u,v,a,b,c){
      // Open seam. Interpolate along hexagon edges between staggered rings.
      if(!a)return [u,v,0]
      const radius=1/(6*sin(.495*a)),tilt=PI*a/2
      const level=(v+1)*2,ring=Math.floor(level),f=level-ring
      function corner(i,j){
        const phi=(i-3)*.99*a+.44*b*(j-2)
        return [radius*sin(phi),radius*(1-cos(phi))-.33*a]
      }
      const col=(u+1)*3,i=Math.floor(col),t=col-i
      const p=corner(i,ring),q=corner(i+1,ring),r=corner(i,ring+1),s=corner(i+1,ring+1)
      const [x,z]=p.map((k,l)=>k+(q[l]-k)*t+(r[l]-k)*f+(s[l]+k-q[l]-r[l])*max(0,t+f-1))
      const y=v*(1-.09*b-.21*c)
      return [x,y*cos(tilt)-z*sin(tilt),y*sin(tilt)+z*cos(tilt)]
    }
  }
}

export function modelPose(model,cells,stage,t){
  const phase=stage+t,amounts=[0,1,2].map(k=>ease(phase-k))
  const points=[]
  let low=Infinity
  for(let i=0;i<=cells;i++)for(let j=0;j<=cells;j++){
    const [x,y,z]=model.pose(2*i/cells-1,2*j/cells-1,...amounts)
    points.push([.15*x,.15*z,-.15*y])
    low=min(low,.15*z)
  }
  for(const p of points)p[1]+=.026-low
  return points
}

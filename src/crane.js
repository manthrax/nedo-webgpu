const R=Math.SQRT1_2, P=Math.SQRT2-1, opening=1.445
const ease=t=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,t)))

export const stages=['First diagonal','Second diagonal','First centerline','Second centerline','Square base collapse','Lay the base flat','Front petal','Back petal','Open the body','Lift the tail','Lift the neck','Fold the beak','Spread the wings']

// Local coordinates: x across the base, h from the closed point to
// the open points, z through the stack. A quadrant supplies one flap.
function bird(u,v,phase){
  const front=Math.sign(u+v)||1,side=Math.sign(u-v)||1
  const outer=u*v>=0
  const h=R*(Math.abs(u)+Math.abs(v))
  const x=R*Math.abs(Math.abs(u)-Math.abs(v))
  const s=Math.sin(opening),c=Math.cos(opening)
  const a=ease(phase-(front>0?0:1))*2.99
  const q=Math.cos(a/2),b=Math.sin(a/2)
  const k=h-P
  const strip=Math.max(0,(x-P*(1-k))/P)
  const tip=Math.max(0,k-(R-P)*strip)
  const spread=ease(phase-6)
  const beta=Math.PI/2-opening+a-1.34*spread
  let X=x,H=h*s,Z=h*c
  if(k>0||!outer){
    // The outside triangle turns up, the buried point stays down.
    // Its shared edge midpoint follows the intersection of the two
    // radius constraints about the endpoints of the petal crease.
    const sx=2*P*q*q/(q*q+P*P)
    const sh=P+P*sx
    const sz=2*P*P*q*b/(q*q+P*P)
    const tx=outer?0:2*R*(1-s*s)/(1+s*s)
    const th=outer?P*s+Math.cos(beta):4*R*s/(1+s*s)
    const tz=outer?P*c+Math.sin(beta):0
    const m=outer?tip:Math.min(Math.abs(u),Math.abs(v))
    X=x+strip*(sx-R)+m*tx
    H=h*s+strip*(sh-R)*s+m*(th-2*R*s)
    Z=h*c+strip*((sh-R)*c+sz)+m*(tz-2*R*c)
  }
  // Open the four pockets into separate sectors. Each panel uses the
  // same weights at its shared edges. These are compliant guide poses,
  // not an isometric construction of a traditional inside reverse fold.
  if(phase>2){
    const neck=side<0
    const angle=(neck?2.71:2.18)*ease(phase-(neck?4:3))
    const open=ease(phase-2)
    const base=(x-strip*R)/P
    const mid=Math.min(h,P)/P-base-strip
    let fx=.195*base+.295*strip,fh=.35*base+.515*strip,fz=fx
    if(outer){
      fz+=.37*(mid+tip)+tip*.98*Math.sin(beta)
      fh+=.33*(mid+tip)+tip*.98*Math.cos(beta)
    }else{
      fx+=.42*(mid+tip)+Math.sin(angle)*tip
      fh+=.33*(mid+tip)+Math.cos(angle)*tip
      if(neck&&phase>5){
        const bend=2.22*ease(phase-5)
        const end=Math.max(0,tip-.69)
        fx+=end*(Math.sin(angle-bend)-Math.sin(angle))
        fh+=end*(Math.cos(angle-bend)-Math.cos(angle))
      }
    }
    X+=open*(fx-X)
    H+=open*(fh-H)
    Z+=open*(fz-Z)
  }
  return [X*side,H,Z*front]
}

export function cranePose(cells,stage,t){
  const points=[]
  for(let i=0;i<=cells;i++)for(let j=0;j<=cells;j++){
    const [x,h,z]=bird(2*i/cells-1,2*j/cells-1,stage-6+t)
    const turn=ease(stage-8+t)*Math.PI/2
    const center=R-(R-P)*ease(stage-8+t)
    points.push([.15*x,.15*(Math.cos(turn)*z+Math.sin(turn)*(center-h)),
      .15*(Math.cos(turn)*(center-h)-Math.sin(turn)*z)])
  }
  const low=Math.min(...points.map(p=>p[1]))
  for(const p of points)p[1]+=.026-low
  return points
}

// A square tray with a triangular gusset at each corner.
// All supported grids have a vertex on each quarter line.
export const boxStages=['Raise the sides','Front right','Back right','Back left','Front left']
const ease=t=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,t)))

export function boxPose(cells,stage,t){
  const phase=stage+t
  const wall=1.49*ease(phase)
  const c=Math.cos(wall),s=Math.sin(wall)
  const points=[]
  for(let i=0;i<=cells;i++)for(let j=0;j<=cells;j++){
    const u=2*i/cells-1,v=2*j/cells-1
    const a=Math.max(0,Math.abs(u)-.5),b=Math.max(0,Math.abs(v)-.5)
    const m=Math.min(a,b)
    let x=Math.min(.5,Math.abs(u))+(a-m)*c
    let y=Math.min(.5,Math.abs(v))+(b-m)*c
    let h=(a+b-2*m)*s
    if(m>0){
      // The two ends of the wall edges stay a unit distance from
      // the diagonal corner tip. Use the outward solution on raising.
      const radial=(c+Math.SQRT2*s*s)/(1+s*s)
      const corner=v<0?(u>0?1:4):(u>0?2:3)
      const turn=2.04*ease(phase-corner)*Math.sign(u*v)
      x+=m*radial*(Math.cos(turn)-Math.sin(turn))
      y+=m*radial*(Math.cos(turn)+Math.sin(turn))
      h+=m*s*(2-Math.SQRT2*c)/(1+s*s)
    }
    points.push([.15*Math.sign(u)*x,.026+.15*h,-.15*Math.sign(v)*y])
  }
  return points
}

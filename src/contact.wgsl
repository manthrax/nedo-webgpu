// Frozen closest-point stencils, rebuilt before each time step.
// The previous separation defines which side of the contact each node belongs on.
struct Bounds { lo:vec3f, hi:vec3f }
struct Pair { ids:vec4u, weights:vec4f, normal:vec3f, coefficient:f32 }
struct Contacts { count:atomic<u32>, pairs:array<Pair,48> }
@group(0) @binding(7) var<storage,read_write> boxes:array<Bounds>;
@group(0) @binding(8) var<storage,read_write> contacts:array<Contacts>;
const faceCount=FACE_COUNT;
const edgeCount=EDGE_COUNT;
const topology=TOPOLOGY_OFFSET;
const thickness=.007;
const search=.018;

fn face(i:u32)->vec3u{
  let j=topology+3*i;
  return vec3u(links[j],links[j+1],links[j+2]);
}
fn edgeIds(i:u32)->vec2u{
  let j=topology+3*faceCount+2*i;
  return vec2u(links[j],links[j+1]);
}
@compute @workgroup_size(64)
fn bounds(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;
  if(i<n){
    atomicStore(&contacts[i].count,0);
    boxes[i]=Bounds(nodes[i].x,nodes[i].x);
  }else if(i<n+faceCount){
    let f=face(i-n);
    let x=nodes[f.x].x; let y=nodes[f.y].x; let z=nodes[f.z].x;
    boxes[i]=Bounds(min(x,min(y,z)),max(x,max(y,z)));
  }else if(i<n+faceCount+edgeCount){
    let e=edgeIds(i-n-faceCount);
    let x=nodes[e.x].x; let y=nodes[e.y].x;
    boxes[i]=Bounds(min(x,y),max(x,y));
  }
}
fn apart(a:Bounds,b:Bounds)->bool{
  return any(max(a.lo-b.hi,b.lo-a.hi)>vec3f(search));
}
// Consecutive mesh primitives are spatially coherent along strips of the
// sheet. Aggregate their exact bounds every step, even after large folds.
const tiled=USE_TILES;
const vertexTiles=(n+15)/16;
const faceTiles=(faceCount+15)/16;
const edgeTiles=(edgeCount+15)/16;
const tileOffset=n+faceCount+edgeCount;
@compute @workgroup_size(64)
fn tileBounds(@builtin(global_invocation_id) id:vec3u){
  let t=id.x;
  if(t>=vertexTiles+faceTiles+edgeTiles){return;}
  var start=t*16;
  var end=n;
  if(t>=vertexTiles+faceTiles){
    start=n+faceCount+(t-vertexTiles-faceTiles)*16;
    end=tileOffset;
  }else if(t>=vertexTiles){
    start=n+(t-vertexTiles)*16;
    end=n+faceCount;
  }
  var b=boxes[start];
  for(var i=start+1;i<min(start+16,end);i++){
    b.lo=min(b.lo,boxes[i].lo);
    b.hi=max(b.hi,boxes[i].hi);
  }
  boxes[tileOffset+t]=b;
}
@compute @workgroup_size(PAIR_GROUP_SIZE,PAIR_GROUP_SIZE)
fn vertexFace(@builtin(workgroup_id) tile:vec3u,@builtin(local_invocation_id) lane:vec3u){
  if(!tiled){testFace(tile.x*16+lane.x,tile.y*16+lane.y);return;}
  if(apart(boxes[tileOffset+tile.x],boxes[tileOffset+vertexTiles+tile.y])){return;}
  let i=tile.x*16+lane.x;
  let j=tile.y*16+lane.y;
  for(var k=0u;k<4;k++){
    testFace(i+8*(k&1),j+8*(k>>1));
  }
}
@compute @workgroup_size(PAIR_GROUP_SIZE,PAIR_GROUP_SIZE)
fn edgeEdge(@builtin(workgroup_id) tile:vec3u,@builtin(local_invocation_id) lane:vec3u){
  if(!tiled){testEdges(tile.x*16+lane.x,tile.y*16+lane.y);return;}
  let offset=tileOffset+vertexTiles+faceTiles;
  if(tile.x>tile.y || apart(boxes[offset+tile.x],boxes[offset+tile.y])){return;}
  let i=tile.x*16+lane.x;
  let j=tile.y*16+lane.y;
  for(var k=0u;k<4;k++){
    testEdges(i+8*(k&1),j+8*(k>>1));
  }
}
fn storePair(ids:vec4u,w:vec4f,d:vec3f){
  let dist=length(d);
  if(dist>=search || dist<1e-8){return;}
  for(var k=0u;k<4;k++){
    if(abs(w[k])<1e-5){continue;}
    let v=ids[k];
    let slot=atomicAdd(&contacts[v].count,1);
    if(slot<48){contacts[v].pairs[slot]=Pair(ids,w,d/dist,w[k]);}
  }
}
// Barycentric coordinates of the closest point, including the triangle boundary.
fn closest(p0:vec3f,a0:vec3f,b:vec3f,c:vec3f)->vec3f{
  let ab=b-a0; let ac=c-a0; let ap=p0-a0;
  let d1=dot(ab,ap); let d2=dot(ac,ap);
  if(d1<=0 && d2<=0){return vec3f(1,0,0);}
  let bp=p0-b;
  let d3=dot(ab,bp); let d4=dot(ac,bp);
  if(d3>=0 && d4<=d3){return vec3f(0,1,0);}
  let vc=d1*d4-d3*d2;
  if(vc<=0 && d1>=0 && d3<=0){
    let t=d1/max(d1-d3,1e-16);
    return vec3f(1-t,t,0);
  }
  let cp=p0-c;
  let d5=dot(ab,cp); let d6=dot(ac,cp);
  if(d6>=0 && d5<=d6){return vec3f(0,0,1);}
  let vb=d5*d2-d1*d6;
  if(vb<=0 && d2>=0 && d6<=0){
    let t=d2/max(d2-d6,1e-16);
    return vec3f(1-t,0,t);
  }
  let va=d3*d6-d5*d4;
  if(va<=0 && d4>=d3 && d5>=d6){
    let t=(d4-d3)/max(d4-d3+d5-d6,1e-16);
    return vec3f(0,1-t,t);
  }
  return vec3f(va,vb,vc)/max(va+vb+vc,1e-20);
}
fn testFace(i:u32,j:u32){
  if(i>=n || j>=faceCount){return;}
  if(apart(boxes[i],boxes[n+j])){return;}
  let f=face(j);
  if(any(f==vec3u(i))){return;}
  let x=nodes[i].x;
  let a0=nodes[f.x].x; let b=nodes[f.y].x; let c=nodes[f.z].x;
  let bary=closest(x,a0,b,c);
  storePair(vec4u(i,f),vec4f(1,-bary),x-(bary.x*a0+bary.y*b+bary.z*c));
}
// Endpoint minima are already handled by vertexFace.
fn testEdges(i:u32,j:u32){
  if(i>=j || j>=edgeCount){return;}
  let off=n+faceCount;
  if(apart(boxes[off+i],boxes[off+j])){return;}
  let a0=edgeIds(i); let b=edgeIds(j);
  if(any(b==vec2u(a0.x))||any(b==vec2u(a0.y))){return;}
  let r=nodes[a0.x].x-nodes[b.x].x;
  let u=nodes[a0.y].x-nodes[a0.x].x;
  let v=nodes[b.y].x-nodes[b.x].x;
  let uu=dot(u,u); let uv=dot(u,v); let vv=dot(v,v);
  let det=uu*vv-uv*uv;
  if(det<1e-6*uu*vv || det<=0){return;}
  let s=(uv*dot(v,r)-vv*dot(u,r))/det;
  let t=(uu*dot(v,r)-uv*dot(u,r))/det;
  if(min(s,t)<=0 || max(s,t)>=1){return;}
  storePair(vec4u(a0,b),vec4f(1-s,s,t-1,-t),r+s*u-t*v);
}
fn separation(pair:Pair)->vec3f{
  let ids=pair.ids; let w=pair.weights;
  return w.x*nodes[ids.x].candidate+w.y*nodes[ids.y].candidate+
         w.z*nodes[ids.z].candidate+w.w*nodes[ids.w].candidate;
}
fn selfGradient(i:u32)->vec3f{
  var g=vec3f(0);
  let total=min(48u,atomicLoad(&contacts[i].count));
  for(var j=0u;j<total;j++){
    let pair=contacts[i].pairs[j];
    let disp=separation(pair);
    let depth=thickness-dot(disp,pair.normal);
    if(depth>0){
      let slip=disp-dot(disp,pair.normal)*pair.normal;
      let load=60.0*min(thickness,depth)*depth/thickness;
      g+=pair.coefficient*load*(p.friction*slip/max(.001,length(slip))-pair.normal);
    }
  }
  return g;
}
// Jacobi cleanup for unresolved contacts. Keep reads and writes in separate passes.
@compute @workgroup_size(64)
fn separate(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;
  if(i>=n){return;}
  let total=min(48u,atomicLoad(&contacts[i].count));
  var correction=vec3f(0);
  var weight=0.0;
  for(var j=0u;j<total;j++){
    let pair=contacts[i].pairs[j];
    let depth=thickness-dot(separation(pair),pair.normal);
    if(depth>0){
      let k=pair.coefficient;
      correction+=abs(k)*k*depth*pair.normal/dot(pair.weights,pair.weights);
      weight+=abs(k);
    }
  }
  nodes[i].direction=constrain(nodes[i].candidate+.85*correction/max(weight,1.0));
}
@compute @workgroup_size(64)
fn applySeparation(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;
  if(i<n && !fixed(i)){nodes[i].candidate=nodes[i].direction;}
}
fn touching(i:u32)->f32{
  if(p.enabled==0){return 0;}
  let total=min(48u,atomicLoad(&contacts[i].count));
  for(var j=0u;j<total;j++){
    let pair=contacts[i].pairs[j];
    if(dot(separation(pair),pair.normal)<thickness+.0005){return 1;}
  }
  return 0;
}

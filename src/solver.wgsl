// NeDO shared optimizer. One group per vertex for the 96-channel layers.
struct Node {
  x: vec3f, velocity: vec3f, previous: vec3f, inertial: vec3f,
  candidate: vec3f, grad: vec3f, last: vec3f, delta: vec3f, direction: vec3f,
  residual: array<f32,96>, hidden: array<f32,96>
}
struct Params {gravity:f32, damping:f32, ratio:f32, kick:f32, center:vec3f, friction:f32, motion:vec3f, radius:f32, enabled:f32}
@group(0) @binding(0) var<storage,read_write> nodes:array<Node>;
@group(0) @binding(1) var<storage,read> w:array<f32>;
@group(0) @binding(2) var<storage,read> mesh:array<f32>;
@group(0) @binding(3) var<storage,read> links:array<u32>;
@group(0) @binding(4) var<storage,read_write> logScale:vec4f;
@group(0) @binding(5) var<storage,read_write> outputX:array<vec4f>;
@group(0) @binding(6) var<uniform> p:Params;
const mode=EXPERIMENT;
struct Drivers { targets:array<vec4f,CONTROL_COUNT>, bodies:array<vec4f,32> }
@group(0) @binding(9) var<uniform> driver:Drivers;
fn fixed(i:u32)->bool{
  if(mode>=4u){return driver.targets[i].w>0.5;}
  return i<pins;
}
const dt=1.0/120.0;
const n=NODE_COUNT;
const pins=PIN_COUNT;

@compute @workgroup_size(64)
fn predict(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;
  if(i>=n){return;}
  if(mode>=4u && fixed(i)){
    nodes[i].candidate=driver.targets[i].xyz;
    nodes[i].inertial=nodes[i].candidate;
    return;
  }
  var v=nodes[i].velocity+vec3f(p.kick*f32(i/9u)/16.0,0,0);
  if(mode==2u){v=nodes[i].velocity+vec3f(0,p.kick,0);}
  let x=nodes[i].x+dt*exp(-p.damping*dt)*v;
  nodes[i].inertial=x;
  nodes[i].candidate=x-vec3f(0,clamp((nodes[i].previous.y-v.y)*dt,0.0,p.gravity*dt*dt),0);
}

// MATERIAL
var<workgroup> a:array<f32,384>;
var<workgroup> sums:array<f32,96>;
fn sum96(k:u32,v:f32)->f32{
  sums[k]=v;
  workgroupBarrier();
  if(k<32){sums[k]+=sums[k+32]+sums[k+64];}
  workgroupBarrier();
  for(var d=16u;d>0;d/=2){
    if(k<d){sums[k]+=sums[k+d];}
    workgroupBarrier();
  }
  let result=sums[0];
  workgroupBarrier();
  return result;
}
fn norm(k:u32,v:f32,b:u32)->f32{
  let z=v-sum96(k,v)/96.0;
  return z*inverseSqrt(sum96(k,z*z)/96.0+0.00001)*w[b+k]+w[b+96+k];
}
fn dense(k:u32,b:u32,width:u32,bias:u32)->f32{
  var y=w[bias+k];
  let outputs=(bias-b)/width;
  for(var j=0u;j<width;j++){ y+=a[j]*w[b+j*outputs+k]; }
  return y;
}
fn silu(v:f32)->f32{return v/(1.0+exp(-v));}
fn gelu(x:f32)->f32{
  // Abramowitz-Stegun 7.1.26 approximation of erf
  let z=abs(x)*0.70710678;
  let t=1.0/(1.0+0.3275911*z);
  let q=(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t;
  return x*0.5*(1.0+sign(x)*(1.0-q*exp(-z*z)));
}
// Reduce once for the whole mesh. The fourth scale lane stores the RMS.
@compute @workgroup_size(96)
fn gradientRms(@builtin(local_invocation_index) k:u32){
  var ss=0.0;
  for(var j=k;j<n;j+=96){
    let g=nodes[j].grad;
    ss+=dot(g,g);
  }
  let rms=max(1e-30,sqrt(sum96(k,ss)/f32((n-pins)*3u)));
  if(k==0){logScale.w=rms;}
}
@compute @workgroup_size(96)
fn encode(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) k:u32){
  let i=group.x;
  let rms=logScale.w;
  if(k<3){
    a[k]=10.0*tanh(nodes[i].grad[k]/rms*0.1);
    a[k+3]=10.0*tanh(nodes[i].last[k]/rms*0.1);
    a[k+6]=10.0*tanh(nodes[i].delta[k]/exp(logScale[k])*0.1);
  }
  workgroupBarrier();
  let v=silu(dense(k,$input_encoder.0.weight,9,$input_encoder.0.bias));
  workgroupBarrier();
  a[k]=v;
  workgroupBarrier();
  let x=dense(k,$input_encoder.2.weight,96,$input_encoder.2.bias);
  nodes[i].residual[k]=x;
  nodes[i].hidden[k]=norm(k,x,$blocks.0.norm1.weight);
}

@compute @workgroup_size(96)
fn blockNet(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) k:u32){
  let i=group.x;
  let start=links[3*i+1];
  let end=links[3*i+2];
  var mean=0.0;
  for(var j=start;j<end;j++){mean+=nodes[links[j]].hidden[k];}
  a[k]=mean/f32(end-start);
  workgroupBarrier();
  let x=nodes[i].residual[k]+dense(k,$blocks.0.projection.weight,96,$blocks.0.projection.bias);
  workgroupBarrier();
  a[k]=norm(k,x,$blocks.0.norm2.weight);
  workgroupBarrier();
  var wide:vec4f;
  for(var j=0u;j<4;j++){
    wide[j]=gelu(dense(k+96*j,$blocks.0.mlp.0.weight,96,$blocks.0.mlp.0.bias));
  }
  workgroupBarrier();
  for(var j=0u;j<4;j++){a[k+96*j]=wide[j];}
  workgroupBarrier();
  let y=x+dense(k,$blocks.0.mlp.2.weight,384,$blocks.0.mlp.2.bias);
  workgroupBarrier();
  let h=norm(k,y,$output_norm.weight);
  nodes[i].residual[k]=h;
  a[k]=h;
  workgroupBarrier();
  let v=silu(dense(k,$direction_head.0.weight,96,$direction_head.0.bias));
  workgroupBarrier();
  a[k]=v;
  workgroupBarrier();
  if(k<3){nodes[i].direction[k]=tanh(dense(k,$direction_head.2.weight,96,$direction_head.2.bias));}
}
@compute @workgroup_size(96)
fn scaleNet(@builtin(local_invocation_index) k:u32){
  var total=0.0;
  for(var j=0u;j<n;j++){total+=nodes[j].residual[k];}
  a[k]=total/f32(n);
  workgroupBarrier();
  let v=silu(dense(k,$scale_head.0.weight,96,$scale_head.0.bias));
  workgroupBarrier();
  a[k]=v;
  workgroupBarrier();
  if(k<3){
    let c=dense(k,$scale_head.2.weight,96,$scale_head.2.bias);
    logScale[k]=max(-20.0,logScale[k]+2.0*tanh(0.5*c)-1.0);
  }
}
@compute @workgroup_size(64)
fn update(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;
  if(i>=n || fixed(i)){return;}
  let old=nodes[i].candidate;
  let x=old+exp(logScale.xyz)*nodes[i].direction;
  nodes[i].last=nodes[i].grad;
  nodes[i].delta=x-old;
  nodes[i].candidate=x;
}
@compute @workgroup_size(64)
fn finish(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;
  if(i>=n){return;}
  var x=constrain(nodes[i].candidate);
  if(mode>=4u && fixed(i)){x=driver.targets[i].xyz;}
  nodes[i].previous=nodes[i].velocity;
  nodes[i].velocity=(x-nodes[i].x)/dt;
  nodes[i].x=x;
  outputX[i]=vec4f(x,touching(i));
}

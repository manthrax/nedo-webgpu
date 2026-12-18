fn col(i:u32)->vec3f{return vec3f(mesh[i],mesh[i+1],mesh[i+2]);}
@compute @workgroup_size(64)
fn gradient(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;
  if(i>=n || fixed(i)){return;}
  var g=vec3f(0);
  var mass=0.0;
  for(var j=links[3*i];j<links[3*i+1];j++){
    let index=links[j];
    let t=index/4*15;
    let x=nodes[u32(mesh[t])].candidate;
    let ds=mat3x3f(nodes[u32(mesh[t+1])].candidate-x,nodes[u32(mesh[t+2])].candidate-x,nodes[u32(mesh[t+3])].candidate-x);
    let dm=mat3x3f(col(t+6),col(t+9),col(t+12));
    let f=ds*dm;
    let cof=mat3x3f(cross(f[1],f[2]),cross(f[2],f[0]),cross(f[0],f[1]));
    let young=select(10000.0,select(p.ratio,100000.0,mode==1u),mode!=0u);
    // Preserve constant-folded material coefficients for the reference beam.
    let mu=select(young/2.6,10000.0/2.6,mode==0u);
    let lam=select(young*0.3/(1.3*0.4),10000.0*0.3/(1.3*0.4),mode==0u);
    let pressure=lam*(dot(f[0],cof[0])-1.0-mu/lam);
    let volume=mesh[t+4];
    let h=(volume*select(1.0,p.ratio,mode==0u && mesh[t+5]>0.5))*(mu*f+pressure*cof)*transpose(dm);
    mass+=volume*select(250.0,250.0/p.ratio,mode==1u && mesh[t+5]<0.5);
    switch(index%4){
      case 0:{g-=h[0]+h[1]+h[2];}
      case 1:{g+=h[0];}
      case 2:{g+=h[1];}
      default:{g+=h[2];}
    }
  }
  let x=nodes[i].candidate;
  if(mode==2u){
    g.y+=mass*42000.0*min(0.0,x.y);
    if(x.y<.002){g+=mass*80.0*vec3f(x.x-nodes[i].x.x,0,x.z-nodes[i].x.z)/dt;}
    if(driver.targets[i].w>0){g+=mass*1800.0*(x-driver.targets[i].xyz);}
  }
  if(mode==3u){
    // Tether the cage weakly to its rest pose to remove rigid drift and
    // guide the optimizer out of inverted states after a scramble.
    g+=mass*p.friction*(x-driver.targets[i].xyz);
  }
  nodes[i].grad=g+mass*((nodes[i].candidate-nodes[i].inertial)/(dt*dt)+vec3f(0,p.gravity,0));
}

fn constrain(x:vec3f)->vec3f{
  if(mode==2u){return vec3f(x.x,max(0.0,x.y),x.z);}
  return x;
}

fn touching(i:u32)->f32{return 0;}

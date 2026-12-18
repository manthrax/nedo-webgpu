// NeDO membrane and dihedral gradients. Each node gathers incident elements.
fn normalGrad(normal:vec3f,len:f32,g:vec3f)->vec3f{
  return (g-normal*dot(normal,g))/len;
}
fn hinge(x0:vec3f,x1:vec3f,x2:vec3f,x3:vec3f,weight:f32,k:u32/*paper*/,rest:f32/*end*/)->vec3f{
  let a=x2-x0; let b=x3-x0; let c=x3-x1; let d=x2-x1;
  let first=cross(a,b); let second=cross(c,d); let edge=x3-x2;
  let al=length(first); let bl=length(second); let el=length(edge);
  if(min(min(al,bl),el)<1e-6){return vec3f(0);}
  let n1=first/al; let n2=second/bl; let tangent=edge/el;
  let axis=cross(n1,n2);
  let co=dot(n1,n2); let si=dot(tangent,axis);
  /*paper*/var angle=atan2(si,co);
  if(mode==8u){
    let delta=angle-rest;
    angle=atan2(sin(delta),cos(delta));
  }
  let scale=weight*angle/(co*co+si*si);/*end*/
  /*flat*/let scale=weight*atan2(si,co)/(co*co+si*si);/*end*/
  let dc=-si*scale; let ds=co*scale;
  let g1=normalGrad(n1,al,dc*n2+ds*cross(n2,tangent));
  let g2=normalGrad(n2,bl,dc*n1+ds*cross(tangent,n1));
  let ge=normalGrad(tangent,el,ds*axis);
  let ga=cross(b,g1); let gb=cross(g1,a);
  let gc=cross(d,g2); let gd=cross(g2,c);
  switch(k){
    case 0:{return -ga-gb;}
    case 1:{return -gc-gd;}
    case 2:{return ga+gd-ge;}
    default:{return gb+gc+ge;}
  }
}

// Analytic normals replace the upstream triangle body query.
// A small shell accounts for chord error between surface vertices.
const shell=.006;
fn contact(gap:f32,normal:vec3f,relative:vec3f)->vec3f{
  let depth=max(shell-gap,0.0);
  let load=1000.0*depth*depth/shell;
  let slip=relative-dot(relative,normal)*normal;
  let dist=length(slip);
  let r=min(dist/.0003,1.0);
  return load*(p.friction*r*(2.0-r)*slip/max(dist,1e-9)-normal);
}
// A capsule uses two consecutive endpoints with radius in the first w.
fn distanceVector(x:vec3f,j:u32)->vec3f{
  let start=driver.bodies[2*j].xyz;
  let axis=driver.bodies[2*j+1].xyz-start;
  let q=x-start;
  return q-clamp(dot(q,axis)/max(dot(axis,axis),1e-10),0.0,1.0)*axis;
}
@compute @workgroup_size(64)
fn gradient(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;
  if(i>=n){return;}
  if(fixed(i)){nodes[i].grad=vec3f(0);return;}
  let x=nodes[i].candidate;
  let dx=x-nodes[i].x;
  let offset=x-p.center;
  var g=contact(x.y,vec3f(0,1,0),dx);
  if(mode==0u){
    g+=contact(length(offset)-p.radius,normalize(offset),dx-p.motion);
  }else{
    for(var j=0u;j<u32(p.radius);j++){
      let d=distanceVector(x,j);
      let l=length(d);
      let r=driver.bodies[2*j].w;
      if(l<r+shell){g+=contact(max(-.003,l-r),d/max(l,1e-8),dx);}
    }
  }
  var mass=0.0;
  for(var j=links[3*i];j<links[3*i+1];j++){
    let index=links[j];
    let t=index/4*5;
    let k=index%4;
    let a=nodes[u32(mesh[t])].candidate;
    let b=nodes[u32(mesh[t+1])].candidate;
    let c=nodes[u32(mesh[t+2])].candidate;
    let h=mesh[t+4];
    if(mesh[t+3]<0.0){
      var h2=h;
      if(mode==6u){h2=mesh[(arrayLength(&mesh)/6)*5+t/5];}
      let f0=(b-a)/h; let f1=(c-a)/h2;
      let cr=cross(f0,f1);
      let jac=max(length(cr),1e-10);
      let pressure=(60.0*(jac-1.0)-20.0)/jac;
      let g1=0.5*h2*(20.0*f0+pressure*cross(f1,cr));
      let g2=0.5*h*(20.0*f1+pressure*cross(cr,f0));
      g+=select(select(-g1-g2,g1,k==1),g2,k==2);
      mass+=0.4*h*h2/6.0;
    }else{
      /*paper*/var rest=0.0;
      if(mode==8u){rest=mesh[(arrayLength(&mesh)/6)*5+t/5];}
      /*end*/g+=hinge(a,b,c,nodes[u32(mesh[t+3])].candidate,.003*h*p.ratio,k/*paper*/,rest/*end*/);
    }
  }
  /*paper*/if(p.motion.x>0.0){
    g+=mass*p.motion.x*(x-driver.targets[i].xyz);
  }/*end*/
  if(p.enabled>0){g+=selfGradient(i);}
  nodes[i].grad=g+mass*((x-nodes[i].inertial)/(dt*dt)+vec3f(0,p.gravity,0));
}
fn constrain(x:vec3f)->vec3f{
  if(mode>=4u){
    var y=x;
    for(var j=0u;j<u32(p.radius);j++){
      let d=distanceVector(y,j);
      let l=length(d);
      let r=driver.bodies[2*j].w+.004;
      if(l<r){y+=d*((r-l)/max(l,1e-8));}
    }
    return vec3f(y.x,max(y.y,.003),y.z);
  }
  let d=x-p.center;
  let q=p.center+d*max(1.0,(p.radius+.003)/max(length(d),1e-8));
  return vec3f(q.x,max(q.y,.002),q.z);
}

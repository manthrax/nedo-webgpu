"""Run the upstream PyTorch network without importing CUDA-only package initializers."""
import math, json, sys, types
from pathlib import Path
import torch

for name in ('nedo','nedo.nn'):
    package=types.ModuleType(name)
    package.__path__=[str(Path('upstream',*name.split('.')))]
    sys.modules[name]=package
from nedo.nn.network import LearnedOptimizer, MeshGraph
from nedo.state import History

torch.set_num_threads(2)
torch.set_grad_enabled(False)
net=LearnedOptimizer().eval()
net.load_state_dict(torch.load('upstream/checkpoints/2026-12-05.pt',map_location='cpu',weights_only=True)['network'])
beam=json.loads(Path('src/beam.json').read_text())
x=torch.tensor(beam['rest'])
pin=torch.arange(len(x))<9
graph=MeshGraph.build(torch.tensor([(j,i) for i,row in enumerate(beam['graph']) for j in row]).T,len(x))
elements=torch.tensor(beam['elements'])
tet=elements[:,:4].long()
inv=elements[:,6:].reshape(-1,3,3).mT
mass=torch.zeros(len(x)).index_add_(0,tet.flatten(),elements[:,4].repeat_interleave(4)*250)[:,None]
vol=(elements[:,4]*(1+99*elements[:,5]))[:,None,None]
v=prev=torch.zeros_like(x)
history=net.initial_history(x[None])
dt=1/120
mu,lam=10000/2.6,3000/0.52
samples={}
for step in range(1,61):
    inert=x+dt*math.exp(-8*dt)*v
    q=inert.clone()
    q[:,1]-=((prev[:,1]-v[:,1])*dt).clamp(0,9.81*dt**2)
    for _ in range(15):
        f=(q[tet[:,1:]]-q[tet[:,:1]]).mT@inv
        cof=torch.linalg.cross(f.roll(-1,2),f.roll(-2,2),dim=1)
        pressure=lam*((f[:,:,0]*cof[:,:,0]).sum(1)-1-mu/lam)
        h=(vol*(mu*f+pressure[:,None,None]*cof)@inv.mT).mT
        g=mass*((q-inert)/dt**2+torch.tensor([0,9.81,0]))
        g.index_add_(0,tet.flatten(),torch.cat([-h.sum(1,keepdim=True),h],1).reshape(-1,3))
        delta,hist=net(gradient=g[None],history=history,pinned=pin,graph=graph)
        new=q+delta[0]
        new[pin]=x[pin]
        history=History(hist.last_gradient,(new-q)[None],hist.log_scale)
        q=new
    prev,v,x=v,(q-x)/dt,q
    if step in (1,4,16,60):
        print(step,x[148])
        samples[step]=x.tolist()
Path('scripts/reference.json').write_text(json.dumps(samples))

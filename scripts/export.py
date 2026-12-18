"""Export NeDO's beam geometry and FP32 parameters. Run from the project root."""
import json
from pathlib import Path
import numpy as np
import torch

root = Path('upstream')
state = torch.load(root/'checkpoints/2026-12-05.pt', map_location='cpu', weights_only=True)['network']
offsets = {}
with open('public/nedo.bin','wb') as f:
    for key,tensor in state.items():
        offsets[key] = f.tell() // 4
        tensor.detach().numpy().astype('<f4').tofile(f)
Path('src/offsets.json').write_text(json.dumps(offsets,indent=2))

# Kuhn triangulation as in examples/scenes.py, with a vertex incidence list
# so each GPU invocation can gather contributions without float atomics.
from itertools import permutations, product
ids = np.arange(153).reshape(17,3,3)
x = np.indices(ids.shape).reshape(3,-1).T.astype(np.float32)*0.025
faces, elements = {}, []
incident = [[] for _ in x]
graph = [{i} for i in range(len(x))]
for order in permutations(range(3)):
    for cell in product(range(16),range(2),range(2)):
        c = list(cell)
        tet = [int(ids[cell])]
        for a in order:
            c[a] += 1
            tet.append(int(ids[tuple(c)]))
        dm = (x[tet[1:]]-x[tet[0]]).T
        if np.linalg.det(dm)<0:
            tet[1],tet[2] = tet[2],tet[1]
            dm = dm[:,[1,0,2]]
        for k,v in enumerate(tet):
            incident[v].append(len(elements)*4+k)
            graph[v].update(tet)
        elements.append(tet + [float(np.linalg.det(dm)/6),cell[0]//2%2] + np.linalg.inv(dm).T.flatten().tolist())
        for a,b,c in [(0,2,1),(0,3,2),(0,1,3),(1,2,3)]:
            tri = [tet[a],tet[b],tet[c]]
            key = tuple(sorted(tri))
            if key in faces: del faces[key]
            else: faces[key] = tri+[cell[0]//2%2]
Path('src/beam.json').write_text(json.dumps(dict(rest=x.tolist(),faces=list(faces.values()),
    elements=elements,incident=incident,graph=[sorted(g) for g in graph]),separators=(',',':')))

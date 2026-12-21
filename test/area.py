"""Check final saved model with an independent planar geometry library."""
import glob, sys, json, math
from shapely import Polygon, GeometryCollection, union_all, make_valid

def shape(loops):
    g=GeometryCollection()
    for ring in loops:
        g=g.symmetric_difference(make_valid(Polygon(ring)))
    return g

def pose(tile,index):
    x,y,a,_=tile[4][index]
    c,s=math.cos(a*math.pi/2),math.sin(a*math.pi/2)
    return shape([[(x+c*u-s*v,y+s*u+c*v) for u,v in r] for r in tile[5][0]])

for fn in sorted(glob.glob(sys.argv[1]+'/*.json')):
    m=json.load(open(fn))
    if not m.get("solid"): continue
    print(fn.split('/')[-1],len(m['tiles']),end=' ')
    for j,g in enumerate(m['guides']):
        target=shape(g)
        assert m['goal'].get('auto') or len(m['tiles']) == m['goal']['n']
        assert all(shape(t[5][0]).geom_type=='Polygon' for t in m['tiles'])
        part=[pose(t,j) for t in m['tiles']]
        union=union_all(part,grid_size=1e-8)
        iou=100*union.intersection(target).area/union.union(target).area
        overlap=100*abs(sum(t.area for t in part)-union.area)/target.area
        print('%.9f%%/%.2e%%'%(iou,overlap),end=' ')
        assert abs(iou-m['metrics'][j]['iou'])<.01 and abs(overlap-m['metrics'][j]['overlap'])<.01
        if j==0 or m['goal'].get('auto'): assert iou>99.99999 and overlap<.00001
    print()

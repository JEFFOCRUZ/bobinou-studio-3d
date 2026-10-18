import cadquery as cq
w0=cq.Workplane('XY',origin=(0,0,88))
r=w0.sketch().segment((-98,-100),(-77,-99)).arc((-78,-89),(-77,-79)).segment((-98,-79)).close().assemble().reset().face(w0.sketch().segment((-98,78),(-76,78)).segment((-75,100)).segment((-98,100)).close().assemble()).reset().face(w0.sketch().segment((78,-99),(98,-99)).segment((98,-79)).segment((78,-79)).arc((79,-89),(78,-99)).assemble()).reset().face(w0.sketch().arc((78,82),(88,82),(98,80)).segment((98,100)).segment((78,100)).close().assemble()).finalize().extrude(-177).union(w0.workplane(offset=-15/2).box(196,200,15))

"""Charm Studio, round three: Sleeping Dragon, closer. The zoom is for the iOS tile; Android keeps its safe-zone fit."""
import charm as C
import charm2 as C2

CY = C2.CY


def zoomed(z, name, cy_to=20):
    def d(u):
        inner = C2.sleeping_dragon(u)
        return f'<g transform="translate(0 {cy_to}) scale({z}) translate(0 {-CY})">{inner}</g>' if z != 1 else inner
    d.__name__ = name
    return d


OPTIONS = [("z115", "Closer (1.15×)", zoomed(1.15, "z115")), ("z130", "Closer still (1.3×)", zoomed(1.3, "z130", 30)),
           ("z145", "Close (1.45×)", zoomed(1.45, "z145", 40)), ("z100", "Round two (1×)", zoomed(1.0, "z100"))]
ANDROID = C2.sleeping_dragon          # WHY: the adaptive icon must fit 66 of 108 dp whatever the iOS zoom

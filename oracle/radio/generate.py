"""Independent radio lab references. Run with SymPy 1.14.0, no EMKit imports."""
import argparse
from itertools import product
import json
from pathlib import Path

import sympy as sp

C = sp.Integer(299792458)
S = sp.Rational(11, 20)
DEG = sp.pi / 180
OUT = Path(__file__).with_name("reference.json")


def rational(x):
    return sp.Rational(str(x))


def decimal(x):
    return str(sp.N(x, 50, chop=True))


def direction(az, el):
    a, e = rational(az)*DEG, rational(el)*DEG
    return sp.Matrix([sp.cos(e)*sp.sin(a), sp.cos(e)*sp.cos(a), sp.sin(e)])


def array(n, spacing, steering, az, el, backed=False):
    x, y, z = direction(az, el)
    step = 2*sp.pi*rational(spacing)*(x - sp.sin(steering*DEG))
    # Count pairs of feeds at each separation. No quotient near grating lobes.
    terms = sum((n-k)*sp.cos(k*step) for k in range(1, n))
    power = 0 if backed and y < 0 else (1-z*z)*(n + 2*terms)/n**2
    return dict(elements=n, spacing=spacing, steering=steering, backed=backed,
                az=az, el=el, power=decimal(power))


def custom(feeds, az, el, probe):
    x, y, z = direction(az, el)
    px, py = map(rational, probe)
    total = far = wave = 0
    for feed in feeds:
        u, v, a, phase = map(rational, feed)
        total += a
        far += a * sp.exp(sp.I*(phase*DEG + 2*sp.pi*(u*x + v*y)))
        r = sp.sqrt((px-u)**2 + (py-v)**2)
        wave += a * sp.exp(sp.I*(phase*DEG - 2*sp.pi*r))/max(r, sp.Rational(3, 20))
    power = (1-z*z)*abs(sp.N(far/total, 80, chop=True))**2 if total else 0
    field = sp.N(wave/total, 80, chop=True) if total else 0
    return dict(feeds=feeds, az=az, el=el, probe=probe, power=decimal(power),
                field=[decimal(sp.re(field)), decimal(-sp.im(field))])


def radar(frequency, bandwidth, dwell, distance, speed, sample):
    f, b, t = rational(frequency)*10**9, rational(bandwidth)*10**6, rational(dwell)/1000
    delay = 2*distance/C
    doppler = 2*speed*f/C
    dr, dv = map(rational, sample)
    response = sp.sinc(sp.pi*b*(2*dr/C-delay))*sp.sinc(sp.pi*t*(2*dv*f/C-doppler))
    return dict(frequency=frequency, bandwidth=bandwidth, dwell=dwell, range=distance,
                speed=speed, sample=sample, delay=decimal(delay*10**6), doppler=decimal(doppler),
                rangeResolution=decimal(C/(2*b)), velocityResolution=decimal(C/(2*f*t)),
                mapPower=decimal(response**2))


def surface(faces, az, el):
    look = direction(az, el)
    gains, areas, offsets = [], [], []
    for face in faces:
        a, b, c = map(sp.Matrix, face)
        normal = (b-a).cross(c-a)
        area = normal.norm()/2
        mu = normal.dot(look)/(2*area)
        gains.append((3*mu**2 + 17*mu**32)/20)
        areas.append(area)
        offsets.extend([-v.dot(look) for v in (a, b, c)])
    mean = sp.Matrix(areas).dot(sp.Matrix(gains))/sum(areas)
    return dict(az=az, el=el, weights=list(map(decimal, gains)), power=decimal(mean),
                span=list(map(decimal, [min(offsets), max(offsets)])))


def yee(volume, er):
    # Each oriented face has a boundary of four directed edges. Build this
    # incidence matrix once, then use its transpose for the dual curl.
    width = range(-3, 4)
    points = list(product(width, width, width if volume else [0]))
    base = {p: 3*i for i, p in enumerate(points)}
    size = 3*len(points)
    curl = sp.MutableSparseMatrix.zeros(size, size)
    for p, ix in base.items():
        for normal in range(3):
            a, b = (normal+1) % 3, (normal+2) % 3
            for i, j, sign in [(a, b, 1), (b, a, -1)]:
                if not volume and i == 2:
                    continue
                neighbour = tuple(v + int(i == k) for k, v in enumerate(p))
                if neighbour in base:
                    curl[ix+normal, base[neighbour]+j] += sign
                    curl[ix+normal, ix+j] -= sign
    start = [0.125, 0.75, 1, -0.25, 0.5, -0.375] if volume else [0, 0, 1, -0.25, 0.5, 0]
    e, h = (sp.MutableSparseMatrix.zeros(size, 1) for _ in range(2))
    for i in range(3):
        ix = base[0, 0, 0] + i
        e[ix], h[ix] = rational(start[i]), rational(start[i+3])
    for _ in range(2):
        h = h - S*curl*e
        e = e + S/rational(er)*curl.T*h
    probes = [[0, 0, 0], [1, 0, 0], [0, -1, 0], [1, 1, 0]]
    if volume:
        probes.extend([[0, 0, 1], [0, 1, -1]])
    values = [[decimal(field[base[tuple(p)]+i]) for field in (e, h) for i in range(3)]
              for p in probes]
    return dict(volume=volume, er=er, start=start, probes=probes, values=values)


def algebra():
    a, b, u, v = sp.symbols("a b u v", real=True)
    power = (a*sp.cos(u)+b*sp.cos(v))**2 + (a*sp.sin(u)+b*sp.sin(v))**2
    assert sp.trigsimp(power - a*a - b*b - 2*a*b*sp.cos(u-v)) == 0
    x, y, z, q = sp.symbols("x y z q")
    assert 3*S**2 == sp.Rational(363, 400) < 1
    energy = (1-q)*(x-y)**2 + q*(x+y)**2
    step = 2*(1-2*q)*x-y
    assert sp.expand(energy.xreplace({x: step, y: x}) - energy) == 0
    # The staggered derivative has symbol 2i sin(k dx/2) on each axis.
    k = sp.Matrix([x, y, z])
    field = sp.Matrix([a, b, u])
    assert sp.expand(k.cross(k.cross(field)) - k*k.dot(field) + k.dot(k)*field).is_zero_matrix


def references():
    feeds = [[-1.25, 0.5, 1, 45], [0.75, -0.25, 0.8, -120], [0, 1, 0.35, 70], [1, 2, 0, 90]]
    faces = [[[0, 0, 0], [3, 0, 0], [0, 2, 0]],
             [[1, -1, 0], [1, 2, 0], [1, 2, 1]],
             [[0, 0, 0], [2, 0, 1], [1, 2, 3]]]
    return dict(
        arrays=[array(6, .5, 50, 50, 0), array(4, .5, 0, 30, 0),
                array(4, .5, 0, 30.0001, 0), array(8, 1, -30, 30, 0),
                array(13, .47, -27, -22.7, 18), array(7, .71, 35, 122, -14, True)],
        custom=[custom(feeds, 31, -12, [1.4, -0.9]), custom(feeds, -68, 35, [-1.25, .5]),
                custom([[0, 0, 1, 0], [0, 1, 1, 180]], 0, 0, [0, .5]),
                custom([[0, 0, 0, 90]], 78, 5, [0, 0])],
        radar=[radar(2.4, 10, 30, 620, 14, [623, 15]), radar(9.6, 80, 15, 425, -18, [424.7, -17.6])],
        faces=faces, surfaces=[surface(faces, a, e) for a, e in [(90, 0), (37, -42), (237, 68)]],
        yee=[yee(False, 1), yee(True, 2.25)])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare without writing")
    args = parser.parse_args()
    algebra()
    result = json.dumps(references(), indent=2, allow_nan=False) + "\n"
    if args.check:
        if OUT.read_text(encoding="utf-8") != result:
            raise SystemExit("Radio references differ. Regenerate and inspect the difference.")
        print("Radio identities and references checked.")
    else:
        OUT.write_text(result, encoding="utf-8")

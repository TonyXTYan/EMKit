"""Reference values for the guided-wave labs, from SymPy 1.14.0 and mpmath 1.3.0.

Nothing here is taken from the JavaScript or the Rust. Run with --check to compare with the committed fixture.
"""

import argparse
import json
from pathlib import Path

import mpmath as mp
import sympy as sp

FIXTURE = Path(__file__).resolve().parents[2] / "tests/reference/guided.json"
C = 299792458
mp.mp.dps = 40

# width and height in mm, filling, mode, frequency in GHz
GUIDES = [
    [22.86, 10.16, 1, "TE10", 10], [22.86, 10.16, 1, "TE10", 6.6], [22.86, 10.16, 1, "TE20", 16],
    [22.86, 10.16, 2.1, "TE11", 15], [22.86, 10.16, 1, "TM11", 20], [109.22, 54.61, 1, "TE10", 2.45],
    [7.112, 3.556, 1, "TE01", 60], [15.799, 7.899, 4, "TM21", 19],
    [22.86, 10.16, 1, "TE10", 5.5], [22.86, 10.16, 1, "TM11", 9],
]


def guide_identities():
    """The mode satisfies the wave equation and the walls, and its slope is the speed of the energy."""
    x, y, z, t = sp.symbols("x y z t", real=True)
    a, b, v, w = sp.symbols("a b v omega", positive=True)
    m, n = sp.symbols("m n", integer=True, nonnegative=True)
    kx, ky = m * sp.pi / a, n * sp.pi / b
    beta = sp.sqrt(w**2 / v**2 - kx**2 - ky**2)
    for psi in (sp.cos(kx * x) * sp.cos(ky * y), sp.sin(kx * x) * sp.sin(ky * y)):
        wave = psi * sp.exp(sp.I * (w * t - beta * z))
        box = sum(sp.diff(wave, q, 2) for q in (x, y, z)) - sp.diff(wave, t, 2) / v**2
        assert sp.simplify(box / sp.exp(sp.I * (w * t - beta * z))) == 0
    te, tm = sp.cos(kx * x) * sp.cos(ky * y), sp.sin(kx * x) * sp.sin(ky * y)
    for wall in (0, a):  # the normal derivative of H_z, and E_z itself
        assert sp.simplify(sp.diff(te, x).subs(x, wall)) == 0 and sp.simplify(tm.subs(x, wall)) == 0
    for wall in (0, b):
        assert sp.simplify(sp.diff(te, y).subs(y, wall)) == 0 and sp.simplify(tm.subs(y, wall)) == 0
    assert sp.simplify(sp.diff(beta, w) * beta / w - 1 / v**2) == 0  # group times phase velocity is v²


def guides():
    rows = []
    for width, height, fill, mode, frequency in GUIDES:
        m, n = int(mode[2]), int(mode[3])
        v = C / mp.sqrt(mp.mpf(str(fill)))
        a, b, f = mp.mpf(str(width)) / 1000, mp.mpf(str(height)) / 1000, mp.mpf(str(frequency)) * 10**9
        cutoff = v / 2 * mp.sqrt((m / a) ** 2 + (n / b) ** 2)
        square = (2 * mp.pi * f / v) ** 2 - (m * mp.pi / a) ** 2 - (n * mp.pi / b) ** 2
        travels = square > 0
        beta = mp.sqrt(abs(square))
        rows.append({
            "width": width, "height": height, "fill": fill, "mode": mode, "frequency": frequency,
            "cutoff": float(cutoff / 10**9), "travels": travels, "beta": float(beta),
            "wavelength": float(2 * mp.pi / beta * 1000) if travels else None,
            "phase": float(2 * mp.pi * f / beta / v) if travels else None,
            "group": float(v * beta / (2 * mp.pi * f)) if travels else None,
        })
    return rows


# cutoff over carrier, cycles, distance in wavelengths, time in periods
BURSTS = [[0.656, 8, 12, 31.3], [0.9, 12, 6, 36.2], [0, 6, 10, 21.4], [1.1, 5, 2, 9.5], [0.97, 4, 3, 14.25]]


def bursts():
    """The integral over all frequencies, where the lab has a sum. The carrier's negative image is left out in both."""
    rows = []
    for ratio, cycles, z, t in BURSTS:
        s = mp.mpf(cycles) / (2 * mp.sqrt(mp.log(2)))
        start = mp.mpf(19) / 10 * cycles
        r = mp.mpf(str(ratio))

        def part(f, z=z, t=t, r=r, s=s, start=start):
            size = s * mp.sqrt(2 * mp.pi) * mp.exp(-2 * (mp.pi * s * (f - 1)) ** 2)
            k = 2 * mp.pi * mp.sqrt(f * f - r * r) if f > r else -2j * mp.pi * mp.sqrt(r * r - f * f)
            return size * mp.exp(2j * mp.pi * f * (mp.mpf(str(t)) - start) - 1j * k * z)

        width = 1 / (2 * mp.pi * s)
        low, high = max(mp.mpf(0), 1 - 9 * width), 1 + 9 * width
        cuts = sorted({low, high, *(low + (high - low) * i / 24 for i in range(1, 24)), *([r] if low < r < high else [])})
        value = mp.quad(part, cuts)
        rows.append({"ratio": ratio, "cycles": cycles, "z": z, "t": t, "re": float(value.real), "im": float(value.imag)})
    return rows


# core radius in μm, numerical aperture, wavelength in nm
FIBRES = [[4.1, 0.12, 1550], [4.1, 0.12, 1310], [4.1, 0.12, 850], [2, 0.2, 1000], [5, 0.15, 633]]
# the same, with the radius of a spot and its offset in μm
SPOTS = [[4.1, 0.12, 1550, 5.2, 0], [4.1, 0.12, 850, 3.5, 2.2], [5, 0.15, 633, 2, -4]]


def silica(wavelength):
    """Malitson's fit, with the wavelength in metres."""
    s = (wavelength * 10**6) ** 2
    terms = [("0.6961663", "0.0684043"), ("0.4079426", "0.1162414"), ("0.8974794", "9.896161")]
    return mp.sqrt(1 + sum(mp.mpf(a) * s / (s - mp.mpf(b) ** 2) for a, b in terms))


def parts(radius, aperture, nm):
    return mp.mpf(str(radius)) / 10**6, mp.mpf(str(aperture)), mp.mpf(str(nm)) / 10**9


def solve(f, low, high):
    return mp.findroot(f, (low, high), solver="anderson", tol=mp.mpf(10) ** -37, maxsteps=300, verify=False)


def lp(l, V):
    """u of every LP_lm the fibre holds, from the matching of the logarithmic slopes at the edge of the core."""
    def f(u):
        w = mp.sqrt(V * V - u * u)
        return u * mp.besselj(l + 1, u) * mp.besselk(l, w) - w * mp.besselk(l + 1, w) * mp.besselj(l, u)

    found = []
    for m in range(1, 40):
        start = mp.besseljzero(l - 1, m) if l > 1 else mp.besseljzero(0, m) if l else mp.besseljzero(1, m - 1) if m > 1 else mp.mpf(0)
        if start >= V:
            return found
        stop = min(mp.besseljzero(l, m), V)
        inset = (stop - start) * mp.mpf(10) ** -12
        found.append((m, start, solve(f, start + inset, stop - inset)))
    return found


def exact(V, k, a, n1, n2):
    """u of HE11 from the full vector equation, with no weak guidance."""
    def f(u):
        w = mp.sqrt(V * V - u * u)
        inner = mp.besselj(1, u, derivative=1) / (u * mp.besselj(1, u))
        outer = -(mp.besselk(0, w) + mp.besselk(2, w)) / 2 / (w * mp.besselk(1, w))
        index = n1**2 - (u / (k * a)) ** 2
        return (inner + outer) * (n1**2 * inner + n2**2 * outer) - index * (1 / u**2 + 1 / w**2) ** 2

    guess = lp(0, V)[0][2]
    return solve(f, guess * mp.mpf("0.9995"), guess * mp.mpf("1.01"))


def fibres():
    rows = []
    for radius, aperture, nm in FIBRES:
        a, na, wavelength = parts(radius, aperture, nm)
        k, n2 = 2 * mp.pi / wavelength, silica(wavelength)
        V, n1 = k * a * na, mp.sqrt(n2**2 + na**2)
        held = []
        for l in range(40):
            its = lp(l, V)
            if not its:
                break
            held += [{"name": f"LP{l}{m}", "start": float(start), "u": float(u), "b": float(1 - (u / V) ** 2)} for m, start, u in its]
        u = lp(0, V)[0][2]
        w = mp.sqrt(V * V - u * u)

        def psi(r, u=u, w=w):
            return mp.besselj(0, u * r) / mp.besselj(0, u) if r <= 1 else mp.besselk(0, w * r) / mp.besselk(0, w)

        def slope(r, u=u, w=w):
            return -u * mp.besselj(1, u * r) / mp.besselj(0, u) if r <= 1 else -w * mp.besselk(1, w * r) / mp.besselk(0, w)

        tail = [1, 2, 4, 8, 16, 32]
        core = mp.quad(lambda r: psi(r) ** 2 * r, [0, 1])
        whole = core + mp.quad(lambda r: psi(r) ** 2 * r, tail)
        bend = mp.quad(lambda r: slope(r) ** 2 * r, [0, 1]) + mp.quad(lambda r: slope(r) ** 2 * r, tail)
        fourth = mp.quad(lambda r: psi(r) ** 4 * r, [0, 1]) + mp.quad(lambda r: psi(r) ** 4 * r, tail)

        def beta(omega, a=a, na=na):
            length = 2 * mp.pi * C / omega
            k, n = 2 * mp.pi / length, silica(length)
            V = k * a * na
            return k * mp.sqrt(n**2 + na**2 * (1 - (lp(0, V)[0][2] / V) ** 2))

        omega = 2 * mp.pi * C / wavelength
        h = omega * mp.mpf(10) ** -6
        line = [beta(omega + i * h) for i in range(-4, 5)]
        first = sum(c * v for c, v in zip([3, -32, 168, -672, 0, 672, -168, 32, -3], line)) / (840 * h)
        second = sum(c * v for c, v in zip([-9, 128, -1008, 8064, -14350, 8064, -1008, 128, -9], line)) / (5040 * h**2)
        third = sum(c * v for c, v in zip([-7, 72, -338, 488, 0, -488, 338, -72, 7], line)) / (240 * h**3)
        vector = exact(V, k, a, n1, n2)
        rows.append({
            "radius": radius, "aperture": aperture, "wavelength": nm, "V": float(V), "cladding": float(n2), "patterns": held,
            "vector": float(1 - (vector / V) ** 2), "inCore": float(core / whole), "field": float(2 * a * mp.sqrt(2 * whole / bend) * 10**6),
            "area": float(2 * mp.pi * a**2 * whole**2 / fourth * 10**12),
            "groupIndex": float(C * first), "beta2": float(second * 10**27), "beta3": float(third * 10**39),
        })
    return rows


def spots():
    """Share of a Gaussian spot that each pattern takes up, by integrals over the plane in polar coordinates."""
    rows = []
    for radius, aperture, nm, width, offset in SPOTS:
        a, na, wavelength = parts(radius, aperture, nm)
        V = 2 * mp.pi * a * na / wavelength
        s, x = mp.mpf(str(width)) / mp.mpf(str(radius)), mp.mpf(str(offset)) / mp.mpf(str(radius))
        taken = []
        for l in range(40):
            its = lp(l, V)
            if not its:
                break
            for m, _, u in its:
                w = mp.sqrt(V * V - u * u)

                def psi(r, l=l, u=u, w=w):
                    return mp.besselj(l, u * r) / mp.besselj(l, u) if r <= 1 else mp.besselk(l, w * r) / mp.besselk(l, w)

                # ∫cos(lφ)exp(2rx cos φ/s²)dφ = 2πI_l(2rx/s²)
                def both(r, l=l, psi=psi):
                    return psi(r) * mp.exp(-(r * r + x * x) / s**2) * 2 * mp.pi * mp.besseli(l, 2 * r * x / s**2) * r

                cuts = [1, 2, 3, 4, 6, 8]
                overlap = mp.quad(both, [0, 0.5, 1]) + mp.quad(both, cuts)
                norm = mp.quad(lambda r: psi(r) ** 2 * r, [0, 1]) + mp.quad(lambda r: psi(r) ** 2 * r, [1, 2, 4, 8, 16, 32])
                amount = overlap / mp.sqrt(mp.pi * s**2 / 2 * norm * (mp.pi if l else 2 * mp.pi))
                taken.append({"name": f"LP{l}{m}", "amount": float(amount)})
        rows.append({"radius": radius, "aperture": aperture, "wavelength": nm, "width": width, "offset": offset, "taken": taken})
    return rows


# core radius in μm, numerical aperture in the middle, wavelength in nm, with the index squared falling as a parabola to the edge
GRADED = [[5, 0.14, 1550], [6, 0.2, 850], [25, 0.2, 850]]
# a fibre with a step, and a round beam on its middle: waist in μm, tilt in degrees, and how far behind the end its focus lies in μm
BEAMS = [[4.1, 0.12, 1550, 5.2, 2, 0], [4.1, 0.12, 1550, 4, 0, 60], [4.1, 0.12, 850, 3.5, 3, -40], [5, 0.15, 633, 2.5, 6, 15]]


def short(value):
    """Twelve digits, which is more than the lab claims here."""
    return float(mp.nstr(value, 12))


def near(f, low, high):
    """The root between two places where f has different signs, by halving."""
    side = f(low)
    for _ in range(76):
        middle = (low + high) / 2
        value = f(middle)
        if value * side > 0:
            low, side = middle, value
        else:
            high = middle
    return (low + high) / 2


def bowl(l, V):
    """What is zero where Kummer's function inside meets K outside, as a function of u²."""
    def f(square):
        a = mp.mpf(l + 1) / 2 - square / (4 * V)
        inner, more = mp.hyp1f1(a, l + 1, V), mp.hyp1f1(a + 1, l + 2, V)
        w = mp.sqrt(abs(V * V - square))
        outer = l - w * mp.besselk(l + 1, w) / mp.besselk(l, w) if w > mp.mpf(10) ** -15 else mp.mpf(-l)
        return (l - V) * inner + 2 * V * a / (l + 1) * more - outer * inner

    return f


def held_by_bowl(l, V, count):
    """u² of the first patterns with l lines, from below. They lie about 4V apart."""
    f, step, found = bowl(l, V), V / 2, []
    low = mp.mpf(2) * V * l + V / 4
    while low < V * V and len(found) < count:
        high = min(low + step, V * V * (1 - mp.mpf(10) ** -12))
        if f(low) * f(high) < 0:
            found.append(near(f, low, high))
        if high == V * V * (1 - mp.mpf(10) ** -12):
            break
        low = high
    return found


def begins(l, m):
    """The V at which the mth graded pattern with l lines starts."""
    if l == 0 and m == 1:
        return mp.mpf(0)

    def f(V):
        a = mp.mpf(l + 1) / 2 - V / 4
        return (2 * l - V) * mp.hyp1f1(a, l + 1, V) + 2 * V * a / (l + 1) * mp.hyp1f1(a + 1, l + 2, V)

    seen, V = 1 if l == 0 else 0, mp.mpf(max(1, 2 * l))
    while True:
        if f(V) * f(V + mp.mpf(1) / 4) < 0:
            seen += 1
            if seen == m:
                return near(f, V, V + mp.mpf(1) / 4)
        V += mp.mpf(1) / 4


def graded():
    """Patterns of a graded core, with the group index from the slope of the wavenumber, where the lab has an integral over the pattern."""
    rows = []
    for radius, aperture, nm in GRADED:
        a, na, wavelength = parts(radius, aperture, nm)
        omega = 2 * mp.pi * C / wavelength

        def normal(omega, a=a, na=na):
            return omega / C * a * na

        def beta(omega, l, m, a=a, na=na):
            k, V = omega / C, normal(omega)
            square = held_by_bowl(l, V, m)[m - 1]
            return mp.sqrt((k * silica(2 * mp.pi / k)) ** 2 + (V * V - square) / a**2)

        V, h, taken = normal(omega), omega * mp.mpf(10) ** -5, []
        for l, m in ((0, 1), (1, 1), (2, 1), (0, 2), (1, 2)):
            start = begins(l, m)
            if start >= V:
                continue
            square = held_by_bowl(l, V, m)[m - 1]
            slope = (beta(omega - 2 * h, l, m) - 8 * beta(omega - h, l, m) + 8 * beta(omega + h, l, m) - beta(omega + 2 * h, l, m)) / (12 * h)
            taken.append({"name": f"LP{l}{m}", "start": short(start), "u": short(mp.sqrt(square)), "b": short(1 - square / V**2), "group": short(C * slope)})
        rows.append({"radius": radius, "aperture": aperture, "wavelength": nm, "V": float(V), "patterns": taken})
    return rows


def beams():
    """Share of a tilted beam out of focus that each pattern takes up. About the axis it is a Bessel function of the tilt, so one integral over the radius is left."""
    rows = []
    for radius, aperture, nm, width, tilt, focus in BEAMS:
        a, na, wavelength = parts(radius, aperture, nm)
        k = 2 * mp.pi / wavelength
        V, waist, z = k * a * na, mp.mpf(str(width)) / 10**6, -mp.mpf(str(focus)) / 10**6
        reach = mp.pi * waist**2 / wavelength
        w0 = waist * mp.sqrt(1 + (z / reach) ** 2)
        bend = mp.mpc(1 / w0**2, k * z / (2 * (z**2 + reach**2))) * a**2
        p = k * mp.sin(mp.mpf(str(tilt)) * mp.pi / 180) * a
        taken = []
        for l in range(40):
            with mp.workdps(40):
                its = lp(l, V)
            if not its:
                break
            for m, _, u in its:
                w = mp.sqrt(V * V - u * u)

                def psi(r, l=l, u=u, w=w):
                    return mp.besselj(l, u * r) / mp.besselj(l, u) if r <= 1 else mp.besselk(l, w * r) / mp.besselk(l, w)

                def both(r, l=l, psi=psi, bend=bend, p=p):
                    return psi(r) * mp.exp(-bend * r * r) * mp.besselj(l, p * r) * r

                overlap = 2 * mp.pi * (mp.quad(both, [0, 0.5, 1]) + mp.quad(both, [1, 2, 3, 4, 6, 8, 12]))
                norm = mp.quad(lambda r: psi(r) ** 2 * r, [0, 1]) + mp.quad(lambda r: psi(r) ** 2 * r, [1, 2, 4, 8, 16, 32])
                power = abs(overlap) ** 2 / (mp.pi * (w0 / a) ** 2 / 2 * norm * (mp.pi if l else 2 * mp.pi))
                taken.append({"name": f"LP{l}{m}", "power": short(power)})
        rows.append({"radius": radius, "aperture": aperture, "wavelength": nm, "width": width, "tilt": tilt, "focus": focus, "taken": taken})
    return rows


def lag_identity():
    """Group index from the pattern: with β² = k²n² + w²/a², V = kaS and d(w²)/dV = 2VΓ, as the wave equation has it, N = (nN₂ + S²Γ)/(β/k)."""
    k, a, S, G, n, dn, W, beta = sp.symbols("k a S Gamma n dn W beta", positive=True)  # W is w²
    square = k**2 * n**2 + W / a**2
    slope = (sp.diff(square, k) + sp.diff(square, n) * dn + sp.diff(square, W) * 2 * (k * a * S) * G * a * S) / (2 * beta)
    assert sp.simplify(slope - (n * (n + k * dn) + S**2 * G) / (beta / k)) == 0


def bessel_identities():
    """The closed forms of the norms in js/fibre.js, and the field equation that LP patterns obey."""
    r, u, w = sp.symbols("r u w", positive=True)
    for l in range(3):
        J, K = sp.besselj, sp.besselk
        inner = r**2 / 2 * (J(l, u * r) ** 2 - J(l - 1, u * r) * J(l + 1, u * r))
        outer = r**2 / 2 * (K(l, w * r) ** 2 - K(l - 1, w * r) * K(l + 1, w * r))
        for form, power in ((inner, J(l, u * r) ** 2 * r), (outer, K(l, w * r) ** 2 * r)):
            rest = sp.diff(form, r) - power
            assert all(abs(sp.N(rest.subs({r: p, u: q, w: q}), 30)) < 1e-25 for p, q in ((sp.Rational(7, 10), 2), (sp.Rational(13, 10), sp.Rational(7, 3))))
        for psi, sign in ((J(l, u * r), 1), (K(l, w * r), -1)):
            k = u if sign == 1 else w
            rest = sp.diff(psi, r, 2) + sp.diff(psi, r) / r + (sign * k**2 - sp.Integer(l) ** 2 / r**2) * psi
            assert abs(sp.N(rest.subs({r: sp.Rational(6, 5), u: 2, w: 2}), 30)) < 1e-25


def same(a, b, path=""):
    if isinstance(a, dict):
        assert a.keys() == b.keys(), path
        for key in a:
            same(a[key], b[key], f"{path}.{key}")
    elif isinstance(a, list):
        assert len(a) == len(b), path
        for i, pair in enumerate(zip(a, b)):
            same(*pair, f"{path}[{i}]")
    elif isinstance(a, float) and isinstance(b, (int, float)):
        assert abs(a - b) <= 4e-15 * max(abs(a), abs(b), 1e-3), f"{path}: {a} and {b}"
    else:
        assert a == b, f"{path}: {a} and {b}"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    options = parser.parse_args()
    guide_identities()
    bessel_identities()
    lag_identity()
    data = {"guides": guides(), "bursts": bursts(), "fibres": fibres(), "spots": spots()}
    with mp.workdps(25):  # these are kept to twelve digits
        data.update(graded=graded(), beams=beams())
    if options.check:
        same(data, json.loads(FIXTURE.read_text()))
        print(", ".join(f"{len(rows)} {name}" for name, rows in data.items()), "agree with the fixture")
    else:
        FIXTURE.write_text(json.dumps(data, indent=1) + "\n")


if __name__ == "__main__":
    main()

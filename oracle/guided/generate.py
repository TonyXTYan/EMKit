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
    data = {"guides": guides(), "bursts": bursts()}
    if options.check:
        same(data, json.loads(FIXTURE.read_text()))
        print(f"{len(data['guides'])} guides and {len(data['bursts'])} bursts agree with the fixture")
    else:
        FIXTURE.write_text(json.dumps(data, indent=1) + "\n")


if __name__ == "__main__":
    main()

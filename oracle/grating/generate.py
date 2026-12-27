"""Independent high precision transfer calculation for a thin shifted grating."""
import argparse
import json
from pathlib import Path

import mpmath as mp

FILE = Path(__file__).resolve().parents[2] / "tests/reference/grating.json"
# Frequency chosen to give a vacuum wavelength of one metre.
CONFIG = dict(frequency=299792458, period=1.26, angle=0.12, substrate=1.44, order=3,
              layers=[dict(epsilon=4, background=1, fill=0.4, thickness=0.31),
                      dict(epsilon=2.3, background=1.2, fill=0.6, shift=0.25, thickness=0.13)])


def reference(te):
    """Exponentiate the coupled first-order ODE, without any modal eigensystem."""
    def num(x):
        return mp.mpf(str(x))

    order = CONFIG["order"]
    n = 2*order+1
    period = num(CONFIG["period"])
    u = [mp.sin(num(CONFIG["angle"]))+(i-order)/period for i in range(n)]
    k = mp.diag(u)
    total = mp.eye(2*n)
    for layer in CONFIG["layers"]:
        phase = 2*mp.pi*num(layer.get("shift", 0))/period
        fraction = num(layer["fill"])

        def convolution(power):
            a, b = num(layer["epsilon"])**power, num(layer["background"])**power
            def coefficient(m):
                if m == 0:
                    return a*fraction+b*(1-fraction)
                return (a-b)*mp.sin(mp.pi*m*fraction)*mp.exp(1j*m*phase)/(mp.pi*m)
            return mp.matrix([[coefficient(i-j) for j in range(n)] for i in range(n)])

        e = convolution(1)
        # F' = -i k₀ B⁻¹ G, G' = -i k₀ A F.
        top = mp.eye(n) if te else convolution(-1)**-1
        bottom = e-k*k if te else mp.eye(n)-k*e**-1*k
        rate = mp.zeros(2*n)
        rate[:n, n:] = top
        rate[n:, :n] = bottom
        total = mp.expm(-2j*mp.pi*num(layer["thickness"])*rate)*total

    def channels(eps, sign):
        block = mp.zeros(2*n, n)
        for i, v in enumerate(u):
            block[i, i] = 1
            block[n+i, i] = sign*mp.conj(mp.sqrt(eps-v*v))/(1 if te else eps)
        return block

    m = mp.zeros(2*n)
    m[:, :n] = total*channels(1, -1)
    m[:, n:] = -channels(num(CONFIG["substrate"]), 1)
    rhs = -total*channels(1, 1)[:, order]
    result = mp.lu_solve(m, rhs)
    if mp.norm(m*result-rhs) > mp.mpf("1e-34"):
        raise ArithmeticError("Unresolved transfer reference")
    return [[mp.nstr(x.real, 23), mp.nstr(x.imag, 23)] for x in result]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if mp.__version__ != "1.3.0":
        raise SystemExit("Use mpmath 1.3.0")
    with mp.workdps(50):
        data = dict(config=CONFIG, TE=reference(True), TM=reference(False))
    content = (json.dumps(data, indent=2)+"\n").encode()
    if args.check:
        if content != FILE.read_bytes():
            raise SystemExit("The grating reference changed")
        print("Grating references match")
    else:
        FILE.write_bytes(content)


if __name__ == "__main__":
    main()

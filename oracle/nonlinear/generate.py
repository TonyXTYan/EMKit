"""Integrate the continuous nonlinear envelope equations with mpmath 1.3.0."""

import argparse
import json
from pathlib import Path

import mpmath as mp

FIXTURE = Path(__file__).resolve().parents[2] / "tests/reference/nonlinear.json"
# SI. Each envelope has interleaved real and imaginary parts in square-root watts.
CASES = {
    "threeWave": {
        "frequencies": [90e12, 110e12, 200e12], "coupling": 1, "length": 0.75,
        "mismatch": 2, "input": [0.4, 0.2, -0.3, 0.1, 0.8, 0.1],
    },
    "fourWave": {
        "frequencies": [180e12, 220e12, 160e12, 240e12], "gamma": 0.75, "length": 0.5,
        "mismatch": 2, "degenerate": False, "input": [0.9, 0.1, -0.2, 0.5, 0.35, 0.1, -0.15, -0.2],
    },
    "degenerate": {
        "frequencies": [200e12, 160e12, 240e12], "gamma": 0.75, "length": 0.5,
        "mismatch": 2, "degenerate": True, "input": [0.9, 0.1, -0.2, 0.5, 0.35, 0.1],
    },
}


def solve(case):
    """Use the physical channels directly, with all phase terms inside the ODE."""
    freq = [mp.mpf(str(x)) for x in case["frequencies"]]
    initial = [mp.mpf(str(x)) for x in case["input"]]
    degenerate = case.get("degenerate", False)
    quadratic = "coupling" in case
    reference = freq[2] if quadratic else freq[0] if degenerate else (freq[0] + freq[1]) / 2

    def derivative(z, state):
        fields = [mp.mpc(x, y) for x, y in zip(state[::2], state[1::2])]
        phase = mp.exp(-1j * case["mismatch"] * z)
        if quadratic:
            a, b, c = fields
            terms = [case["coupling"] * t for t in (
                mp.conj(phase * b) * c, mp.conj(phase * a) * c, phase * a * b)]
        else:
            if degenerate:
                # One physical pump. Two photons are removed for each generated pair.
                p, s, i = fields
                exchange = [2 * mp.conj(phase * p) * s * i,
                            phase * p**2 * mp.conj(i), phase * p**2 * mp.conj(s)]
            else:
                a, b, c, d = fields
                exchange = [2 * mp.conj(phase * b) * c * d, 2 * mp.conj(phase * a) * c * d,
                            2 * phase * a * b * mp.conj(d), 2 * phase * a * b * mp.conj(c)]
            total = sum(abs(field)**2 for field in fields)
            terms = [case["gamma"] * (pair + (2 * total - abs(field)**2) * field)
                     for pair, field in zip(exchange, fields)]
        rates = [1j * f * term / reference for f, term in zip(freq, terms)]
        return [x for rate in rates for x in (rate.real, rate.imag)]

    solution = mp.odefun(derivative, 0, initial, tol=mp.mpf("1e-28"), degree=25)
    final = solution(case["length"])
    if abs(sum(x*x for x in initial) - sum(x*x for x in final)) > mp.mpf("1e-24"):
        raise ArithmeticError("Excess power drift in Taylor integration")
    return [mp.nstr(x, 22) for x in final]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Compare without writing")
    args = parser.parse_args()
    if mp.__version__ != "1.3.0":
        raise SystemExit("Use mpmath 1.3.0 to reproduce these values")
    with mp.workdps(36):
        data = {name: {"options": case, "expected": solve(case)} for name, case in CASES.items()}
    encoded = (json.dumps(data, indent=2, allow_nan=False) + "\n").encode()
    if args.check:
        if FIXTURE.read_bytes() != encoded:
            raise SystemExit("Nonlinear fixture differs from the generated values")
        print("Nonlinear fixture matches")
    else:
        FIXTURE.parent.mkdir(parents=True, exist_ok=True)
        FIXTURE.write_bytes(encoded)
        print(f"Wrote {FIXTURE.name}")


if __name__ == "__main__":
    main()

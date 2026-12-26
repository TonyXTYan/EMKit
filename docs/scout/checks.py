"""Replay two comparisons of third-party models for the December 2026 survey."""

from fractions import Fraction
from math import inf, isfinite

from magpylib.current import Circle
from mpmath import mp
from tmm import coh_tmm


def interfaces():
    """Compare tmm with exact boundary matching at normal incidence."""
    errors = []
    for n1, n2 in [(1, 1), (1, Fraction(3, 2)), (Fraction(3, 2), 1), (1, 10)]:
        # Continuity of tangential E and H, in one fixed Cartesian basis.
        r = Fraction(n1 - n2, n1 + n2)
        t = 1 + r
        for pol, sign in [('s', 1), ('p', -1)]:
            result = coh_tmm(pol, [float(n1), float(n2)], [inf, inf], 0, 500)
            expected = {'r': sign * r, 't': t, 'R': r**2, 'T': Fraction(n2, n1) * t**2}
            errors.extend(abs(result[k] - float(v)) for k, v in expected.items())
            print(f'{n1} to {n2} ({pol})  r={result["r"].real:.8g}  T={result["T"]:.8g}')
    return max(errors) if all(map(isfinite, errors)) else inf


def loop_reference(x, z):
    """H in A/m from Biot–Savart for a 1 A, 1 m radius loop in the xy plane."""
    if x == 0:
        return (0, 0, 1 / (2 * (1 + z**2) ** mp.mpf('1.5')))

    # dl × (observer − source) has components (z cos u, z sin u, 1 − x cos u).
    # The y component integrates to zero by reflection.
    def integrate(numerator):
        return mp.quad(
            lambda u: numerator(mp.cos(u)) / (1 + x*x + z*z - 2*x*mp.cos(u))**mp.mpf('1.5'),
            [0, mp.pi, 2*mp.pi],
        ) / (4*mp.pi)

    return (integrate(lambda c: z*c), 0, integrate(lambda c: 1 - x*c))


def loops():
    """Compare Magpylib with an axial formula and off-axis quadrature."""
    loop = Circle(current=1, diameter=2)
    errors = []
    with mp.workdps(60):
        for x, z in [(0, 0), (0, 1), (0, -1), (0.5, 0.25), (0.5, -0.25), (2, 0)]:
            field = loop.getH((x, 0, z))
            expected = loop_reference(mp.mpf(x), mp.mpf(z))
            errors.extend(abs(a - float(b)) for a, b in zip(field, expected, strict=True))
            print(f'({x}, 0, {z}) m  H={field} A/m')
    print('On the filament, excluded from the comparison:', loop.getH((1, 0, 0)))
    return max(errors) if all(map(isfinite, errors)) else inf


if __name__ == '__main__':
    for check, unit in [(interfaces, 'dimensionless'), (loops, 'A/m')]:
        error = check()
        print(f'{check.__name__} maximum absolute difference = {error:.3g} {unit}')
        if not error <= 1e-12:
            raise SystemExit(f'{check.__name__} exceeded the survey tolerance')

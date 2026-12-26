"""Generate the Kerr–Newman fixture from a clean GRKit checkout and its pinned SRKit."""

import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory


REVISION = "0a15a86d0ecf77301ef9a296c563d43b3a299236"
HERE = Path(__file__).resolve().parent
FIXTURE = HERE.parents[1] / "tests/reference/grkit.json"


def generate(grkit):
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=grkit, text=True).strip()

    if git("rev-parse", "HEAD") != REVISION:
        raise SystemExit(f"Expected GRKit at {REVISION}")
    if not (grkit / "srkit/crates/srkit-uncertain/Cargo.toml").is_file():
        raise SystemExit("Initialise the GRKit submodule with git submodule update --init")
    if git("status", "--porcelain", "--ignore-submodules=none", "--", "Cargo.toml",
           "Cargo.lock", "rust-toolchain.toml", "crates/grkit-metric", "crates/grkit-num", "srkit"):
        raise SystemExit("Use a clean GRKit checkout with its pinned SRKit submodule")

    # Build outside both checkouts. Running in GRKit selects its rust-toolchain.toml.
    with TemporaryDirectory() as temp:
        out = Path(temp) / "release"
        subprocess.run(["cargo", "build", "--release", "--locked", "-p", "grkit-metric",
                        "--target-dir", temp], cwd=grkit, check=True)
        binary = out / "reference"
        subprocess.run(["rustc", "--edition=2021", HERE / "reference.rs", "-o", binary,
                        "-L", f"dependency={out / 'deps'}",
                        "--extern", f"grkit_metric={out / 'libgrkit_metric.rlib'}"],
                       cwd=grkit, check=True)
        data = subprocess.check_output([binary])
    # Reject non-finite numbers before replacing any previous fixture.
    json.dumps(json.loads(data), allow_nan=False)
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("grkit", type=Path, help="Path to GRKit")
    parser.add_argument("--check", action="store_true", help="Compare without writing")
    args = parser.parse_args()
    data = generate(args.grkit.resolve())
    if args.check:
        if FIXTURE.read_bytes() != data:
            raise SystemExit("The GRKit fixture differs from the generated values")
        print("GRKit fixture matches")
    else:
        FIXTURE.parent.mkdir(parents=True, exist_ok=True)
        FIXTURE.write_bytes(data)
        print(f"Wrote {FIXTURE.name}")


if __name__ == "__main__":
    main()

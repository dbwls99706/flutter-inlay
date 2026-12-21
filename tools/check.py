"""Build the editor and test its public controls using the checked-in WASM."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--quick", action="store_true",
                      help="only test backgrounds, colors and exports")
    mode.add_argument("--area", action="store_true",
                      help="run all tests and verify geometry with Shapely 2")
    args = parser.parse_args()
    node = shutil.which("node")
    if not node:
        parser.error("Install Node.js 24.15 or later in the 24.x series.")
    if args.area and not __debug__:
        parser.error("Area checks require Python assertions. Disable -O and PYTHONOPTIMIZE.")

    env = dict(os.environ, PATHS="1", THREADS="1", PYTHONUTF8="1")
    # A local compiler checkout is not required to test the distributed binary.
    env.pop("RTKIT", None)
    env.pop("PREVIEW", None)

    def run(*cmd):
        print("+", *cmd, flush=True)
        subprocess.run(cmd, cwd=ROOT, env=env, check=True)

    run(sys.executable, "tools/pack.py")
    editor = ROOT / "Flutter_Inlay.html"
    site = ROOT / "docs/index.html"
    if editor.read_bytes() != site.read_bytes():
        raise SystemExit("The standalone editor and Pages build differ.")

    run(node, "test/background.cjs")
    run(node, "test/color.cjs")
    run(node, "test/animated.cjs")
    run(node, "test/editor.cjs")
    run(node, "test/language.cjs")
    run(node, "test/menu.cjs")
    if not args.quick:
        run(node, "test/flight.cjs")
        with tempfile.TemporaryDirectory(prefix="inlay-") as tmp:
            if args.area:
                env["PREVIEW"] = tmp
            run(node, "test/solid.cjs")
            if args.area:
                if not (Path(tmp) / "demo.json").is_file():
                    raise SystemExit("Missing geometry fixtures for the area check.")
                run(sys.executable, "test/area.py", tmp)
    print("All requested checks passed.")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as error:
        sys.exit(error.returncode)

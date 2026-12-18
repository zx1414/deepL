"""Build both self-contained Windows archives from an explicit file list.

Run with 64-bit CPython 3.13 on Windows. Wheels for that platform are pinned in
windows-wheels.txt. The user's Python installation and their workbook never ship.
"""

from __future__ import annotations

import argparse
import hashlib
import os
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import sys
import tempfile
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
VERSION = "1.0.0"
PY_VERSION = "3.13.17"
PY_ZIP = f"python-{PY_VERSION}-embed-amd64.zip"
PY_SHA = "9e35319bffedab8b36ad44d8f377cb4f1733bcec257a0b6d04d94f01486ddb38"
LOCK = ROOT / "tools/windows-wheels.txt"
FILES = (
    "开始学习.cmd", "开始学习.md", "LICENSE", "app.py", "course.py", "evaluator.py",
    "data/foraging.csv", "requirements.txt", "tests/test_lab.py", "web/index.html",
    "web/style.css", "web/graphics.js", "web/lessons.js", "web/experiments.js",
    "web/reading.js", "web/main.js", "web/mark.svg",
)


def sha256(path):
    with path.open("rb") as src:
        return hashlib.file_digest(src, "sha256").hexdigest()


def prepare(cache):
    py = cache / PY_ZIP
    if not py.exists():
        url = f"https://www.python.org/ftp/python/{PY_VERSION}/{PY_ZIP}"
        with urlopen(url, timeout=180) as response, py.open("xb") as target:
            shutil.copyfileobj(response, target)
    if sha256(py) != PY_SHA:
        raise ValueError(f"Check the Python download in {py}")
    wheels = cache / "wheels"
    wheels.mkdir(exist_ok=True)
    expected = [line.split("--hash=sha256:")[1] for line in LOCK.read_text("utf-8").splitlines() if line.strip()]

    def index():
        return {sha256(p): p for p in wheels.glob("*.whl")}

    found = index()
    if set(expected) - found.keys():
        subprocess.run([sys.executable, "-m", "pip", "download", "--disable-pip-version-check",
                        "--only-binary=:all:", "--require-hashes", "-r", str(LOCK), "-d", str(wheels)], check=True)
        found = index()
    if set(expected) - found.keys():
        raise ValueError("Missing or modified wheel. See tools/windows-wheels.txt.")
    return py, [found[digest] for digest in expected]


def add_file(archive, name, data):
    if PurePosixPath(name).is_absolute() or ".." in name.split("/") or "\\" in name or ":" in name:
        raise ValueError(name)
    if name in archive.NameToInfo:
        raise ValueError(f"Duplicate file {name}")
    info = ZipInfo(name, date_time=(2026, 12, 18, 0, 0, 0))
    info.create_system = 0
    info.external_attr = 32
    archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=6)


def build(out, py, wheels):
    lite = not wheels
    suffix = "-lite" if lite else ""
    name = f"deepL-win64{suffix}.zip"
    top = f"deepL-{VERSION}{suffix}/"
    target = out / name
    print(f"Building {name}", flush=True)
    with tempfile.TemporaryDirectory(dir=out) as temp:
        archive = Path(temp) / name
        with ZipFile(archive, "w") as dest:
            for filename in FILES:
                data = (ROOT / filename).read_bytes()
                if filename.endswith(".cmd"):
                    data = data.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
                add_file(dest, top + filename, data)
            with ZipFile(py) as runtime:
                for entry in runtime.infolist():
                    if entry.is_dir():
                        continue
                    data = runtime.read(entry)
                    if entry.filename == "python313._pth":
                        data = b"python313.zip\r\n.\r\nLib/site-packages\r\n..\r\n"
                    add_file(dest, top + "runtime/" + entry.filename, data)
            for filename in wheels:
                with ZipFile(filename) as wheel:
                    for entry in wheel.infolist():
                        if entry.is_dir():
                            continue
                        path = entry.filename
                        if ".data/data/" in path:
                            install = "runtime/" + path.split(".data/data/", 1)[1]
                        else:
                            install = "runtime/Lib/site-packages/" + path
                        add_file(dest, top + install, wheel.read(entry))
            if wheels:
                add_file(dest, top + "runtime/windows-wheels.txt", LOCK.read_bytes())
        with ZipFile(archive) as result:
            error = result.testzip()
            if error:
                raise RuntimeError(f"CRC failed on {error}")
        os.replace(archive, target)
    return target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=ROOT / "build/cache")
    parser.add_argument("--out", type=Path, default=ROOT / "dist")
    args = parser.parse_args()
    if sys.platform != "win32" or sys.version_info[:2] != (3, 13) or sys.maxsize <= 2**32:
        parser.error("Build with 64-bit Python 3.13 on Windows.")
    for path in (args.out, args.cache):
        path.mkdir(exist_ok=True, parents=True)
    runtime, wheels = prepare(args.cache)
    packages = [build(args.out, runtime, []), build(args.out, runtime, wheels)]
    sums = "".join(f"{sha256(p)}  {p.name}\n" for p in packages)
    (args.out / "SHA256SUMS.txt").write_text(sums, encoding="ascii", newline="\n")
    print(sums, end="")


if __name__ == "__main__":
    main()

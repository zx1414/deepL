"""deepL 的本地桌面入口。用 python app.py --no-open 可在终端查看访问地址。"""

from __future__ import annotations

import argparse
import contextlib
import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from course import ROOT, SAMPLES, TASKS, data_summary


def digest(data):
    return hashlib.sha256(data.encode("utf-8")).hexdigest()


def atomic_write(path, content):
    temp = path.with_name(f".{path.name}.{secrets.token_hex(5)}.tmp")
    try:
        temp.write_text(content, encoding="utf-8", newline="\n")
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


class Conflict(Exception):
    pass


def fresh():
    return dict(current=1, step=0, items=[dict(note="", seen=False, passed=False, reviewed=False,
        wrong=0, variant=0, attempts=0, trials=[], settings={}) for _ in TASKS])


def validate(state, *, writing=False):
    """Check a whole snapshot before committing any of its files."""
    if not (isinstance(state, dict) and type(state["current"]) is int
            and 1 <= state["current"] < len(TASKS) and type(state["step"]) is int
            and state["step"] in (0, 1, 2) and isinstance(state["items"], list)
            and len(state["items"]) == len(TASKS)):
        raise ValueError("进度格式不匹配。")
    sample = fresh()["items"][0]
    for i, item in enumerate(state["items"]):
        if not isinstance(item, dict) or any(type(item[k]) is not type(v) for k, v in sample.items()):
            raise ValueError("练习记录格式不匹配。")
        if (item["variant"] < 0 or item["attempts"] < 0 or item["wrong"] < 0 or
                any(not isinstance(t, dict) for t in item["trials"])):
            raise ValueError("实验记录格式不匹配。")
        pending = item.get("pending", [])
        if not isinstance(pending, list) or any(type(q) is not int or q not in range(3 if i == 1 else 2) for q in pending):
            raise ValueError("复做题编号不匹配。")
        if writing and (not isinstance(item["code"], str) or len(item["code"]) > 24000 or len(item["note"]) > 12000):
            raise ValueError("本课代码或笔记过长，请先另存一份。")
        s = item["settings"]
        if i == 1 and s.get("group", 0) not in range(len(SAMPLES)):
            raise ValueError("未知样本。")
        if i in (3, 13) and not isinstance(s.get("held" if i == 3 else "order", []), list):
            raise ValueError("选择记录格式不匹配。")
        if i in (10, 11) and (s.get("row", 0) not in range(3) or s.get("shape", 0) not in range(3)):
            raise ValueError("张量选项不匹配。")


def clear_result(item):
    item.pop("lastMessage", None)
    item.pop("run", None)


class Workbook:
    """Plain .py files are the source of truth, including edits made outside the GUI."""

    def __init__(self, directory):
        self.directory = directory
        directory.mkdir(parents=True, exist_ok=True)
        self.file = directory / "进度.json"
        self.lock = threading.RLock()
        with self.exclusive():
            for t in TASKS:
                path = directory / t["file"]
                if not path.exists():
                    atomic_write(path, t["starter"])

    @contextlib.contextmanager
    def exclusive(self):
        # A second double-click starts a different server. Serialize the compare-and-save across them.
        with self.lock, (self.directory / ".lock").open("a+b") as handle:
            if os.name == "nt":
                import msvcrt
                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_LOCK, 1)
            else:
                import fcntl
                fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
            yield  # Closing the file releases its lock.

    def load(self):
        with self.exclusive():
            return self._read()

    def _read(self):
        with self.lock:
            try:
                state = json.loads(self.file.read_text(encoding="utf-8-sig")) if self.file.exists() else fresh()
                validate(state)
            except (KeyError, TypeError, ValueError):
                copy = self.directory / ("进度备份-" + str(time.time_ns()) + ".json")
                os.replace(self.file, copy)
                state = fresh()
                state["notice"] = "进度文件格式异常，已保留备份。练习代码仍在。"
            for i, (item, t) in enumerate(zip(state["items"], TASKS)):
                path = self.directory / t["file"]
                code = path.read_text(encoding="utf-8-sig") if path.is_file() else t["starter"]
                if item.pop("stamp", None) != digest(code):
                    item["passed"] = False
                    clear_result(item)
                item["code"] = code
            if not state["items"][13]["passed"]:
                clear_result(state["items"][14])
            if not state["items"][13]["passed"] or not state["items"][14]["passed"]:
                state["items"][15]["passed"] = False
                clear_result(state["items"][15])
            version = digest(json.dumps({k:v for k,v in state.items() if k != "notice"},
                                        ensure_ascii=False, sort_keys=True))
            return state, version

    def save(self, state, version):
        with self.exclusive():
            previous, latest = self._read()
            if latest != version:
                raise Conflict("另一个窗口或编辑器修改了练习。先复制你的草稿，再重新载入。")
            validate(state, writing=True)
            state = copy.deepcopy(state)
            updates = []
            for i, (item, t) in enumerate(zip(state["items"], TASKS)):
                code = item.pop("code").replace("\r\n", "\n")
                path = self.directory / t["file"]
                if previous["items"][i]["code"] != code or not path.exists():
                    updates.append((path, code))
                item["stamp"] = digest(code)
            state.pop("notice", None)
            payload = json.dumps(state, ensure_ascii=False, indent=2, allow_nan=False)
            for path, code in updates:
                atomic_write(path, code)
            atomic_write(self.file, payload)
            return self._read()[1]


def interpreter():
    portable = ROOT / "runtime" / "python.exe"
    if os.name == "nt" and portable.is_file():
        return portable
    local = ROOT / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if local.is_file():
        return local
    exe = Path(sys.executable)
    return exe.with_name("python.exe") if exe.name.lower() == "pythonw.exe" else exe


def check(index, state, settings, timeout=None):
    items = state["items"]
    source = items[index]["code"]
    known = {str(j): items[j]["code"] for j in (13, 14) if j < index and items[j]["passed"]}
    payload = dict(code=source, index=index, settings=settings, previous=known)
    flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
    try:
        with tempfile.TemporaryDirectory(prefix="deepL-") as scratch:
            p = subprocess.run([str(interpreter()), "-I", "-B", "-X", "utf8", str(ROOT / "evaluator.py")],
                               cwd=scratch, input=json.dumps(payload), capture_output=True, encoding="utf-8",
                               timeout=timeout or (30 if index >= 11 else 4), creationflags=flags)
        result = json.loads(p.stdout)
        if p.returncode != 0 or not isinstance(result, dict):
            raise ValueError
        return result
    except subprocess.TimeoutExpired:
        return dict(ok=False, message="这次运行超时，已停止。检查循环能否结束，或先减小训练轮数。")
    except (ValueError, OSError):
        return dict(ok=False, message="这次运行没有正常结束。请检查 Python 环境、内存和代码输出。")


MIME = {".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml"}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def route(self):
        if self.headers.get("Host") != self.server.host or not self.path.startswith(self.server.prefix):
            return None
        self.server.last_use = time.monotonic()
        return self.path[len(self.server.prefix):].partition("?")[0] or "index.html"

    def reply(self, value, status=200, ctype="application/json"):
        content = value if isinstance(value, bytes) else json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; "
                         "script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
        self.end_headers()
        try:
            self.wfile.write(content)
        except (ConnectionResetError, BrokenPipeError, ConnectionAbortedError):
            pass

    def do_GET(self):
        page = self.route()
        if page == "ping":
            return self.reply({"ok": True})
        if page == "init":
            try:
                state, rev = self.server.book.load()
                return self.reply(dict(state=state, rev=rev, tasks=TASKS, data=self.server.summary,
                                       torch=self.server.has_torch))
            except OSError:
                return self.reply(dict(error="无法读取我的练习目录，请检查目录权限。"), 500)
        if page in self.server.assets:
            file = self.server.assets[page]
            return self.reply(file.read_bytes(), ctype=MIME[file.suffix])
        self.reply({}, 404)

    def do_POST(self):
        page = self.route()
        if (page not in ("save", "run") or self.headers.get("Origin") != "http://" + self.server.host
                or self.headers.get("X-DeepL") != "1" or self.headers.get_content_type() != "application/json"):
            return self.reply(dict(error="请从本机学习窗口发起操作。"), 403)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size < 2 or size > 1_500_000:
                return self.reply(dict(error="内容太长，请备份后缩短。"), 413)
            body = json.loads(self.rfile.read(size))
            if page == "save":
                new_rev = self.server.book.save(body["state"], body["rev"])
                return self.reply(dict(rev=new_rev))
            state, rev = self.server.book.load()
            if rev != body["rev"]:
                raise Conflict("练习已在别处修改，请先重新载入。")
            index = int(body["index"])
            if not 0 <= index < len(TASKS):
                raise ValueError
            if not self.server.runner.acquire(blocking=False):
                return self.reply(dict(error="还有一次运行没有结束。"), 409)
            try:
                return self.reply(check(index, state, body.get("settings", {})))
            finally:
                self.server.runner.release()
        except Conflict as exc:
            self.reply(dict(error=str(exc)), 409)
        except (ValueError, TypeError, IndexError, KeyError, AttributeError):
            self.reply(dict(error="提交的内容格式不正确。"), 400)
        except OSError:
            self.reply(dict(error="无法保存文件。请检查我的练习目录是否可写。"), 500)


def make_server(directory, port=0):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.host = f"127.0.0.1:{server.server_port}"
    server.prefix = "/" + secrets.token_urlsafe(24) + "/"
    server.url = "http://" + server.host + server.prefix
    server.book = Workbook(directory)
    server.summary = data_summary()
    server.runner = threading.Lock()
    server.assets = {p.name: p for p in (ROOT / "web").iterdir() if p.suffix in MIME}
    server.last_use = time.monotonic()
    exe = interpreter()
    if exe.parent == Path(sys.executable).parent:
        server.has_torch = importlib.util.find_spec("torch") is not None
    elif exe.parent == ROOT / "runtime":
        server.has_torch = (exe.parent / "Lib" / "site-packages" / "torch" / "__init__.py").is_file()
    else:
        server.has_torch = any((ROOT / ".venv").glob("**/site-packages/torch/__init__.py"))
    return server


def open_window(url):
    for key in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
        edge = Path(os.environ.get(key, ".")) / "Microsoft/Edge/Application/msedge.exe"
        if edge.is_file():
            subprocess.Popen([str(edge), "--app=" + url, "--window-size=1420,928",
                              "--user-data-dir=" + str(ROOT / ".browser"),
                              "--no-first-run", "--no-default-browser-check", "--disable-background-mode"],
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return
    webbrowser.open(url)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-open", action="store_true", help="只启动本地服务，不打开窗口")
    parser.add_argument("--port", default=0, type=int)
    parser.add_argument("--work", type=Path, default=ROOT / "我的练习", help="练习和进度文件的目录")
    args = parser.parse_args()
    with make_server(args.work.resolve(), args.port) as server:
        if sys.stdout:
            print(server.url, flush=True)
        if args.no_open:
            server.serve_forever()
        else:
            open_window(server.url)
            server.timeout = 2
            while time.monotonic() - server.last_use < 600:
                server.handle_request()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except Exception as exc:
        if sys.stderr is None and os.name == "nt":
            import ctypes
            ctypes.windll.user32.MessageBoxW(None, str(exc), "deepL 启动失败", 16)
        else:
            raise

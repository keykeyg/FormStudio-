"""Form Studio Lite for Windows. Only two loopback listeners, no online APIs."""
import contextlib
import ctypes
import hmac
import http.client
import json
import math
import os
from pathlib import Path
import re
import secrets
import socket
import subprocess
import sys
import tempfile
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

FROZEN = getattr(sys, "frozen", False)
ROOT = Path(sys.executable).resolve().parent if FROZEN else Path(__file__).resolve().parent.parent
LOOPBACK = "127.0.0.1"
QUIET = getattr(subprocess, "CREATE_NO_WINDOW", 0)
def trace(message):
    # Only the built-in smoke test writes diagnostics. No logs in a user's session.
    if "--self-test" in sys.argv:
        with (ROOT / "smoke-test.log").open("a", encoding="utf-8") as out:
            print(message, file=out, flush=True)


KINDS = ["heart", "tag", "coin", "plate", "star", "box"]
LIMITS = {"width": (32, 160), "height": (18, 120), "depth": (6, 65),
          "thickness": (1.6, 6), "hole": (0, 8)}
SCHEMA = {"type": "object", "additionalProperties": False, "properties": {
    "kind": {"type": "string", "enum": KINDS}, "label": {"type": "string"},
    **{key: {"type": "number"} for key in LIMITS}, "color": {"type": "string"}}}
INSTRUCTIONS = """Translate one design request into a JSON object containing ONLY requested changes.
The only fields are kind, label, width, height, depth, thickness, hole, color.
Use only supported kinds: heart (heart keychain), tag (rounded keychain), coin (round keychain),
plate (nameplate), star (star keychain), box (open tray). No other shapes. Return {} for unsupported requests.
Label is the lettering, use 0 to 14 uppercase letters A-Z, numbers, space or ! + - . & '.
All dimensions are in millimeters, including keyring hole diameter. Multiply inches by 25.4, cm by 10.
Height is front-to-back size of a box, tag or plate. Depth is the vertical wall height of a box.
Only set color when asked, as a #RRGGBB string. Do not repeat values from the current design.
Example input: {"current":{"width":64},"prompt":"Change the width to 85 mm."}
Example output: {"width":85}
Example input: A heart keychain that says Mia, 3 inches wide
Example output: {"kind":"heart","label":"MIA","width":76.2}
Example input: Make the hole 5 mm
Example output: {"hole":5}
Example input: Turn it into a purple five-point star
Example output: {"kind":"star","color":"#8457BD"}"""


def validate(values):
    """The model may only set these scalar parameters. No code, file names or markup."""
    if not isinstance(values, dict):
        raise ValueError("Expected a design object")
    safe = {}
    for k, v in values.items():
        if k == "kind" and v in KINDS:
            safe[k] = v
        elif k == "label" and isinstance(v, str) and re.fullmatch("[a-zA-Z0-9 !+.&'-]{0,14}", v):
            safe[k] = v.strip().upper()
        elif k == "color" and isinstance(v, str) and re.fullmatch("#[a-fA-F0-9]{6}", v):
            safe[k] = v
        elif k in LIMITS and type(v) in (float, int) and math.isfinite(v):
            low, high = LIMITS[k]
            safe[k] = 0 if k == "hole" and v == 0 else round(max(3 if k == "hole" else low, min(high, v)), 2)
        else:
            raise ValueError("Unsupported parameter")
    return safe


def failure(text):
    return {"ok": False, "message": text, "patch": {}}


class Engine:
    def __init__(self, root=ROOT):
        self.home = root / "runtime"
        self.path = next(self.home.glob("Qwen3.5-*-Q4_K_M.gguf"), None)
        self.model = self.path.stem.split("-Q4_")[0] if self.path else "Local assistant"
        self.port = None
        self.key = secrets.token_urlsafe(32)
        self.proc = None
        self.ready = False
        self.message = "Starting the local model…"
        self.busy = threading.Lock()
        self.quit = threading.Event()
        self.thread = threading.Thread(target=self.load, daemon=True)

    def request(self, route, data=None, timeout=2):
        # Explicit loopback connection avoids system proxies, DNS and redirects.
        conn = http.client.HTTPConnection(LOOPBACK, self.port, timeout=timeout)
        try:
            headers = {"Authorization": "Bearer " + self.key, "Content-Type": "application/json"}
            body = json.dumps(data).encode() if data is not None else None
            conn.request("POST" if body else "GET", route, body, headers)
            response = conn.getresponse()
            if response.status != 200:
                if route != "/health":
                    trace("HTTP %d: %s" % (response.status, response.read(1024)))
                raise OSError("Engine unavailable")
            return json.loads(response.read(65536))
        finally:
            conn.close()

    def load(self):
        try:
            exe = self.home / "llama-server.exe"
            if not self.path or not exe.is_file():
                raise FileNotFoundError()
            with socket.socket() as sock:
                sock.bind((LOOPBACK, 0))
                self.port = sock.getsockname()[1]
            threads = max(1, min(8, (os.cpu_count() or 4) // 2))
            args = [str(exe), "--model", str(self.path), "--host", LOOPBACK, "--port", str(self.port),
                    "--alias", "lite", "--ctx-size", "3072", "--threads", str(threads),
                    "--parallel", "1", "--cache-ram", "0", "--reasoning", "off",
                    "--offline", "--no-ui", "--no-warmup"]
            env = {k: v for k, v in os.environ.items() if not k.upper().startswith(("LLAMA_", "GGML_"))}
            env["LLAMA_API_KEY"] = self.key
            with contextlib.nullcontext() if "--self-test" not in sys.argv else (ROOT / "smoke-engine.log").open("wb") as err_file:
                self.proc = subprocess.Popen(args, cwd=self.home, env=env, stdin=subprocess.DEVNULL,
                                             stdout=subprocess.DEVNULL, stderr=err_file if "--self-test" in sys.argv else subprocess.DEVNULL, creationflags=QUIET)
            deadline = time.monotonic() + 150
            while not self.quit.is_set() and self.proc.poll() is None and time.monotonic() < deadline:
                try:
                    if self.request("/health").get("status") == "ok":
                        self.message = self.model + " is ready on this computer."
                        trace(self.message)
                        self.ready = True
                        return
                except (OSError, http.client.HTTPException, ValueError):
                    pass
                self.quit.wait(0.4)
        except OSError:
            trace(traceback.format_exc())
        self.message = "Local AI could not start. The built-in assistant and manual tools still work."

    def status(self):
        if self.ready and self.proc and self.proc.poll() is not None:
            self.ready = False
            self.message = "Local AI stopped. Reopen Form Studio Lite to try again."
        return {"ok": True, "ready": self.ready, "model": self.model, "message": self.message,
                "loading": not self.ready and self.thread.is_alive()}

    def design(self, data):
        if not self.status()["ready"]:
            return failure(self.message)
        if not isinstance(data, dict) or not isinstance(data.get("current"), dict):
            return failure("Please start a design first.")
        prompt = data.get("prompt")
        if not isinstance(prompt, str) or not 1 <= len(prompt.strip()) <= 512:
            return failure("Use a description of 1–512 characters.")
        if not self.busy.acquire(blocking=False):
            return failure("Please wait for the previous design to finish.")
        try:
            current = validate({k: v for k, v in data["current"].items()
                                if k in SCHEMA["properties"] and v is not None})
            user = json.dumps({"current": current, "prompt": prompt.strip()})
            payload = {"model": "lite", "temperature": 0, "stream": False, "max_tokens": 256,
                       "chat_template_kwargs": {"enable_thinking": False},
                       "messages": [{"role": "system", "content": INSTRUCTIONS},
                                    {"role": "user", "content": user}],
                       "response_format": {"type": "json_object", "schema": SCHEMA}}
            result = self.request("/v1/chat/completions", payload, 120)
            content = result["choices"][0]["message"]["content"]
            trace("Completion: " + str(content)[:1000])
            original = json.loads(content)
            patch = validate(original)
            if not patch:
                return failure("Try a heart, tag, coin, nameplate, star or tray and a size.")
            kind = patch.get("kind", current.get("kind"))
            if "width" in patch:
                low = 42 if kind in ("heart", "coin", "star") else 40 if kind == "box" else 32
                patch["width"] = max(low, patch["width"])
            if "height" in patch and kind == "box":
                patch["height"] = max(30, patch["height"])
            message = "Check the preview and dimensions before printing."
            if original != patch:
                message = "Size adjusted to fit this shape. Check the preview."
            return {"ok": True, "message": message, "patch": patch}
        except (OSError, http.client.HTTPException, ValueError, IndexError, KeyError, TypeError, OverflowError):
            trace(traceback.format_exc())
            return failure("I could not apply that edit. Try one change at a time.")
        finally:
            self.busy.release()

    def close(self):
        self.quit.set()
        if self.thread.is_alive():
            self.thread.join(4)
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(5)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def allowed(self):
        # No cross-origin reads, DNS rebinding or cross-site submissions.
        return (self.headers.get("Host") == self.server.address and
                self.headers.get("Origin", self.server.origin) == self.server.origin and
                self.headers.get("Sec-Fetch-Site", "none") in ("none", "same-origin"))

    def reply(self, status, obj):
        page = isinstance(obj, bytes)
        content = obj if page else json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8" if page else "application/json")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy",
                         "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; "
                         "script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; "
                         "img-src 'self' data: blob:; worker-src blob:; font-src data:; object-src 'none'")
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        if not self.allowed():
            return self.reply(403, failure("Forbidden"))
        if self.path == "/":
            return self.reply(200, self.server.page)
        if self.path == "/api/status":
            return self.reply(200, dict(self.server.engine.status(), token=self.server.token))
        return self.reply(404, failure("Unknown page"))

    def do_POST(self):
        token = self.headers.get("X-Form-Token", "")
        if (not self.allowed() or self.headers.get("Origin") != self.server.origin or
                not hmac.compare_digest(token.encode(), self.server.token.encode())):
            return self.reply(403, failure("Forbidden"))
        if self.path != "/api/design":
            return self.reply(404, failure("Unknown endpoint"))
        try:
            length = int(self.headers["Content-Length"])
            if not 0 < length <= 16384 or self.headers.get_content_type() != "application/json":
                raise ValueError()
            params = json.loads(self.rfile.read(length))
        except (ValueError, TypeError, RecursionError):
            return self.reply(400, failure("Invalid input"))
        self.reply(200, self.server.engine.design(params))


def listen(engine, page):
    server = ThreadingHTTPServer((LOOPBACK, 0), Handler)
    server.address = "%s:%d" % server.server_address
    server.origin = "http://" + server.address
    server.token = secrets.token_urlsafe(32)
    server.engine = engine
    server.page = page
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def open_app(server, smoke):
    browser = ROOT / "browser" / "chrome.exe"
    if not browser.is_file():
        raise FileNotFoundError("Bundled browser is missing.")
    with tempfile.TemporaryDirectory(prefix="FormStudioLite-", ignore_cleanup_errors=True) as profile:
        args = [str(browser), "--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check",
                "--disable-background-networking", "--disable-sync", "--disable-component-update",
                "--disable-extensions", "--disable-default-apps", "--disable-domain-reliability",
                "--disable-background-mode", "--no-pings", "--no-proxy-server",
                "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]
        if smoke:
            result = subprocess.run(args + ["--headless=new", "--dump-dom", server.origin + "/"],
                                    capture_output=True, timeout=90, creationflags=QUIET)
            trace("Browser status %d, DOM bytes %d" % (result.returncode, len(result.stdout)))
            if result.returncode or b"form studio" not in result.stdout.lower() or b'data-ready="true"' not in result.stdout or len(result.stdout) < 4096:
                raise RuntimeError("Browser smoke test failed")
        else:
            subprocess.run(args + ["--app=" + server.origin + "/", "--window-size=1280,870"],
                           check=True, creationflags=QUIET, cwd=browser.parent)


def main():
    if FROZEN and os.name == "nt":
        # External child processes must resolve their own DLLs, not PyInstaller's.
        ctypes.windll.kernel32.SetDllDirectoryW(None)
    testing = "--self-test" in sys.argv
    browser_test = "--browser-test" in sys.argv
    engine = Engine()
    server = listen(engine, (ROOT / "index.html").read_bytes())
    try:
        if testing or not browser_test:
            engine.thread.start()
        if testing:
            engine.thread.join(155)
            response = engine.design({"current": {"kind": "tag", "width": 57}, "prompt": "Set width to 72 mm."})
            trace(response)
            if response["patch"].get("width") != 72:
                raise RuntimeError("AI smoke test failed: " + response["message"])
        if browser_test or not testing:
            open_app(server, browser_test)
    finally:
        server.shutdown()
        server.server_close()
        engine.close()


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        trace(traceback.format_exc())
        if "--self-test" in sys.argv or "--browser-test" in sys.argv:
            if sys.stderr is not None:
                print(error, file=sys.stderr)
        elif os.name == "nt":
            ctypes.windll.user32.MessageBoxW(None, "Please reinstall the complete offline package.\n" + str(error),
                                            "Form Studio Lite", 16)
        else:
            raise
        sys.exit(1)

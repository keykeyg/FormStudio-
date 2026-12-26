"""Run with python -m unittest discover -s desktop. No model downloads."""
import http.client
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import threading
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import host


class ModelStub(BaseHTTPRequestHandler):
    def do_POST(self):
        self.server.input = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.server.auth = self.headers.get('Authorization')
        self.server.route = self.path
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps({"choices": [{"message": {"content": self.server.reply}}]}).encode())

    def log_message(self, *args):
        pass


class TestOfflineHost(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.backend = ThreadingHTTPServer((host.LOOPBACK, 0), ModelStub)
        threading.Thread(target=cls.backend.serve_forever, daemon=True).start()
        cls.engine = host.Engine()
        cls.engine.port = cls.backend.server_address[1]
        cls.engine.ready = True
        cls.api = host.listen(cls.engine, b'<!doctype html><title>Form Studio Lite</title>')
        cls.good = {"Origin": cls.api.origin, "Content-Type": "application/json",
                    "X-Form-Token": cls.api.token}
        cls.fixture = {"current": {"kind": "plate", "height": 31}, "prompt": "Give me a heart marked ANA"}

    @classmethod
    def tearDownClass(cls):
        for s in [cls.api, cls.backend]:
            s.shutdown()
            s.server_close()
        cls.engine.close()

    def ask(self, method='POST', path='/api/design', data=None, headers=None):
        conn = http.client.HTTPConnection(*self.api.server_address, timeout=5)
        try:
            body = json.dumps(self.fixture if data is None else data) if method == 'POST' else None
            conn.request(method, path, body, headers if headers is not None else self.good)
            r = conn.getresponse()
            self.assertEqual(r.getheader("Cache-Control"), "no-store")
            self.assertIsNone(r.getheader('Access-Control-Allow-Origin'))
            self.assertIn("frame-ancestors 'none'", r.getheader('Content-Security-Policy'))
            content = r.read()
            return r.status, json.loads(content) if 'json' in r.getheader("Content-Type") else content
        finally:
            conn.close()

    def test_page_and_handshake(self):
        self.assertIn(b'Form Studio Lite', self.ask("GET", "/", headers={})[1])
        status, result = self.ask("GET", "/api/status", headers={})
        self.assertEqual(status, 200)
        self.assertTrue(result['ready'])
        self.assertEqual(result['token'], self.api.token)
        self.assertNotEqual(result['token'], self.engine.key)

    def test_foreign_reads_and_posts(self):
        for k, v in [('Host', 'other.test'), ('Origin', 'https://example.org'), ('Sec-Fetch-Site', 'cross-site')]:
            self.assertEqual(self.ask("GET", '/api/status', headers={k: v})[0], 403)
            self.assertEqual(self.ask(headers={**self.good, k: v})[0], 403)
        for k in ['Origin', 'X-Form-Token']:
            self.assertEqual(self.ask(headers={x: y for x, y in self.good.items() if x != k})[0], 403)
        self.assertEqual(self.ask("GET", '/../../secret.txt')[0], 404)
        self.assertEqual(self.ask(path='/v1/chat/completions')[0], 404)

    def test_edit(self):
        self.backend.reply = '{"kind":"heart","label":"Ana","width":76.2}'
        code, reply = self.ask()
        self.assertEqual(code, 200)
        self.assertTrue(reply['ok'])
        self.assertEqual(reply["patch"], {"kind": "heart", "label": "ANA", "width": 76.2})
        self.assertEqual(self.backend.auth, 'Bearer ' + self.engine.key)
        self.assertEqual(self.backend.route, '/v1/chat/completions')
        self.assertEqual(self.backend.input['response_format']['schema'], host.SCHEMA)
        self.assertEqual(json.loads(self.backend.input['messages'][1]['content']), self.fixture)

    def test_reject_untrusted_or_invalid_edits(self):
        for value in ['{"label":"<img>"}', '{"kind":"other"}', '{"filename":"x"}', 'null', '{}',
                      '{"width":true}', '{"width":NaN}', '{"width":1e400}', 'not JSON']:
            self.backend.reply = value
            self.assertFalse(self.ask()[1]['ok'], value)

    def test_sizes(self):
        self.backend.reply = '{"kind":"box","height":20,"depth":101,"width":20,"thickness":0}'
        self.assertEqual(self.ask()[1]['patch'], {'kind':'box','height':30,'depth':65,'width':40,'thickness':1.6})
        self.assertEqual(host.validate({"hole": 1})["hole"], 3)
        self.assertEqual(host.validate({"hole": 0})["hole"], 0)

    def test_bad_input(self):
        self.assertEqual(self.ask(data="x" * 17000)[0], 400)
        self.assertEqual(self.ask(headers={**self.good, "Content-Type": "text/plain"})[0], 400)
        for data in [{}, [], {"prompt":"x"*513,"current":{}}, {"prompt": 7, "current":{}}]:
            self.assertFalse(self.ask(data=data)[1]['ok'])

    def test_missing_runtime(self):
        with tempfile.TemporaryDirectory() as tmp:
            engine = host.Engine(Path(tmp))
            engine.load()
            self.assertFalse(engine.status()['ready'])
            self.assertFalse(engine.design(self.fixture)['ok'])
            engine.close()

    def test_child_launch(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / "runtime"
            folder.mkdir()
            (folder / "llama-server.exe").touch()
            (folder / "Qwen3.5-2B-Q4_K_M.gguf").touch()
            engine = host.Engine(Path(tmp))
            with patch('host.subprocess.Popen') as proc, patch.object(engine, 'request', return_value={'status':'ok'}):
                proc.return_value.poll.return_value = None
                engine.load()
                self.assertTrue(engine.ready)
                args = proc.call_args.args[0]
                self.assertIn('--offline', args)
                self.assertIn('--no-ui', args)
                self.assertEqual(args[args.index('--host') + 1], '127.0.0.1')
                self.assertNotIn(engine.key, args)
                self.assertEqual(proc.call_args.kwargs['env']['LLAMA_API_KEY'], engine.key)
                engine.close()
                proc.return_value.terminate.assert_called_once()


if __name__ == '__main__':
    unittest.main()

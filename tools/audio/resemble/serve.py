#!/usr/bin/env python3
"""Keep the pinned Resemble model loaded while there is work, and enhance one trimmed take per request (cs #621).

POST /enhance  body: WAV  ->  200 WAV (44.1 kHz), header x-enhance-ms. GET /health -> JSON.
Same package, checkpoint and settings as run.py. The random state is rewound before every take to where a
fresh run.py process has it, so a take sounds the same whether it is the first or the thousandth.
Listens on localhost only. RESEMBLE_WORKERS processes, RESEMBLE_THREADS threads each. They load on the first take and
leave after RESEMBLE_IDLE_SECONDS without one, which gives back their 8 GB; /health says whether they are loaded (cs #864).
"""
import io
import json
import multiprocessing
import os
import random
import sys
import threading
import time
from concurrent.futures import ProcessPoolExecutor
from concurrent.futures.process import BrokenProcessPool
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

SETTINGS = dict(nfe=64, solver='midpoint', lambd=1.0, tau=0.5)
WORKERS = int(os.environ.get('RESEMBLE_WORKERS', '4'))
THREADS = int(os.environ.get('RESEMBLE_THREADS', '2'))
PORT = int(os.environ.get('RESEMBLE_PORT', '3491'))
MODEL = Path(os.environ.get('RESEMBLE_MODEL') or Path(sys.prefix).parent / 'model')
IDLE_SECONDS = int(os.environ.get('RESEMBLE_IDLE_SECONDS', '120'))
MAX_BYTES = 64 << 20
_state = None


def _load():
    global _state
    import numpy as np
    import torch
    from resemble_enhance.enhancer.inference import load_enhancer
    torch.set_num_threads(THREADS)
    random.seed(0)
    np.random.seed(0)
    torch.manual_seed(0)
    load_enhancer(MODEL, 'cpu')
    _state = (random.getstate(), np.random.get_state(), torch.get_rng_state())


def _enhance(body):
    import numpy as np
    import torch
    import torchaudio
    from resemble_enhance.enhancer.inference import enhance
    random.setstate(_state[0])
    np.random.set_state(_state[1])
    torch.set_rng_state(_state[2])
    started = time.perf_counter()
    with torch.inference_mode():
        wav, rate = torchaudio.load(io.BytesIO(body), format='wav')
        out, rate = enhance(dwav=wav.mean(0), sr=rate, device='cpu', run_dir=MODEL, **SETTINGS)
        buf = io.BytesIO()
        torchaudio.save(buf, out[None], rate, format='wav')
    return buf.getvalue(), round((time.perf_counter() - started) * 1000)


class Workers:
    """The model processes: started by the first take, stopped when none has come for a while."""

    def __init__(self):
        self.lock, self.pool, self.busy, self.used = threading.Lock(), None, 0, 0.0

    def run(self, body):
        with self.lock:
            if self.pool is None:
                self.pool = ProcessPoolExecutor(WORKERS, mp_context=multiprocessing.get_context('spawn'), initializer=_load)
            pool = self.pool
            self.busy += 1
        try:
            return pool.submit(_enhance, body).result()
        finally:
            with self.lock:
                self.busy -= 1
                self.used = time.monotonic()

    def release_when_idle(self):
        while True:
            time.sleep(10)
            with self.lock:
                if self.pool and not self.busy and time.monotonic() - self.used > IDLE_SECONDS:
                    self.pool.shutdown()
                    self.pool = None


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body, kind='application/json', **headers):
        self.send_response(code)
        self.send_header('content-type', kind)
        self.send_header('content-length', str(len(body)))
        for key, value in headers.items():
            self.send_header(key.replace('_', '-'), str(value))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._send(200, json.dumps({'ok': True, 'loaded': self.server.workers.pool is not None, 'workers': WORKERS, 'threads': THREADS, **SETTINGS}).encode())

    def do_POST(self):
        size = int(self.headers.get('content-length') or 0)
        if self.path != '/enhance' or not 44 < size <= MAX_BYTES:
            return self._send(400, b'{"error":"POST /enhance with one WAV"}')
        body = self.rfile.read(size)
        try:
            wav, ms = self.server.workers.run(body)
        except BrokenProcessPool:
            self._send(500, b'{"error":"enhancer process died"}')
            os._exit(1)  # systemd starts a fresh pool
        except Exception as error:  # one bad take must not stop the service
            return self._send(500, json.dumps({'error': str(error)[:500]}).encode())
        self._send(200, wav, 'audio/wav', x_enhance_ms=ms)

    def log_message(self, *_):
        pass


if __name__ == '__main__':
    server = ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    server.workers = Workers()
    threading.Thread(target=server.workers.release_when_idle, daemon=True).start()
    server.serve_forever()

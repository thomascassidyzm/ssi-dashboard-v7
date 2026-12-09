#!/usr/bin/env python3
"""One trimmed WAV over SSH. No database or object-store access on the worker.

Client configuration lives beside run.py in remote.json. The existing Popty
background invocation is identified by its explicit TORCH_NUM_THREADS=2; booth
calls retain the local runtime. Remove remote.json to roll back placement.
"""
import fcntl
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
LIMIT = 64 * 1024 * 1024
TIMEOUT = 840
SETTINGS = ['--device', 'cpu', '--lambd', '1', '--tau', '0.5',
            '--solver', 'midpoint', '--nfe', '64']


def configured(env, root=ROOT):
    file = root / 'remote.json'
    if env.get('TORCH_NUM_THREADS') != '2' or not file.exists():
        return None
    config = json.loads(file.read_text())
    if config.get('host') not in ('holmes', 'camberley'):
        raise ValueError('remote host must be holmes or camberley')
    return config


def client(argv, config):
    if argv[2:] != SETTINGS:
        raise ValueError('remote model settings must match the pinned Popty settings')
    source, destination = map(Path, argv[:2])
    if len(list(source.iterdir())) != 1 or not (source / 'take.wav').is_file():
        raise ValueError('remote enhancement accepts one take.wav only')
    data = (source / 'take.wav').read_bytes()
    if len(data) > LIMIT:
        raise ValueError('trimmed WAV exceeds 64 MiB')
    # Fixed remote command: neither caller paths nor model arguments enter a shell.
    result = subprocess.run([
        'ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10',
        '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=2',
        *(['-F', config['ssh_config']] if config.get('ssh_config') else []), config['host'],
        '~/.local/share/popty/resemble-enhance/0.0.1-cpu-v1/venv/bin/python '
        '~/.local/share/popty/resemble-enhance/0.0.1-cpu-v1/remote.py --worker',
    ], input=data, stdout=subprocess.PIPE, timeout=TIMEOUT + 30, check=True)
    if result.stdout[:4] not in (b'RIFF', b'RF64') or len(result.stdout) > LIMIT:
        raise ValueError('worker did not return a bounded WAV')
    destination.mkdir(parents=True, exist_ok=True)
    (destination / 'take.wav').write_bytes(result.stdout)


def worker():
    import psutil
    # One worker is below both machine job ceilings. A second request is deferred,
    # never queued behind another inference while consuming a Popty request slot.
    with (ROOT / 'worker.lock').open('w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if psutil.virtual_memory().available < 6 * 1024 ** 3:
            raise RuntimeError('Background enhancement yielded: remote RAM reserve below 6 GiB')
        if psutil.disk_usage(tempfile.gettempdir()).free < 2 * 1024 ** 3:
            raise RuntimeError('Background enhancement yielded: remote disk reserve below 2 GiB')
        data = sys.stdin.buffer.read(LIMIT + 1)
        if len(data) > LIMIT or data[:4] not in (b'RIFF', b'RF64'):
            raise ValueError('expected one bounded WAV')
        with tempfile.TemporaryDirectory(prefix='popty-enhance-') as tmp:
            source, destination = Path(tmp) / 'in', Path(tmp) / 'out'
            source.mkdir()
            (source / 'take.wav').write_bytes(data)
            env = {**os.environ, 'TORCH_NUM_THREADS': '2', 'OMP_NUM_THREADS': '2',
                   'MKL_NUM_THREADS': '2', 'POPTY_RESEMBLE_WORKER': '1'}
            subprocess.run([
                '/usr/bin/nice', '-n', '19', str(ROOT / 'venv/bin/python'),
                str(ROOT / 'run.py'), str(source), str(destination),
                *SETTINGS,
            ], env=env, stdout=sys.stderr, timeout=TIMEOUT, check=True)
            data = (destination / 'take.wav').read_bytes()
            if len(data) > LIMIT:
                raise ValueError('worker output exceeds 64 MiB')
            sys.stdout.buffer.write(data)


if __name__ == '__main__':
    worker()

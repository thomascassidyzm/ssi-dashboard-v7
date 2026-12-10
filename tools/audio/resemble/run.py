#!/usr/bin/env python3
"""Pinned, repeatable CPU inference; explicit model path disables runtime downloads."""
import os
import random
import runpy
import sys
from pathlib import Path

# Dispatch before importing torch: the API machine does no model work for a
# configured background take. Remote workers cannot recursively dispatch.
from remote import configured, client
if os.environ.get('POPTY_RESEMBLE_WORKER') != '1' and '--help' not in sys.argv:
    remote = configured(os.environ)
    if remote:
        client(sys.argv[1:], remote)
        raise SystemExit(0)

import numpy as np
import torch

random.seed(0)
np.random.seed(0)
torch.manual_seed(0)
torch.set_num_threads(int(os.environ.get('TORCH_NUM_THREADS', '8')))
model = Path(__file__).resolve().parent / 'model'
if '--run_dir' in sys.argv:
    raise SystemExit('model path is managed by the Popty installer')
sys.argv += ['--run_dir', str(model)]
runpy.run_module('resemble_enhance.enhancer', run_name='__main__')

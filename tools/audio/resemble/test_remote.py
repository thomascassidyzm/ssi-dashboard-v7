"""Run on Watson only: python3 -m unittest discover -s tools/audio/resemble."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import remote


class RemoteTests(unittest.TestCase):
    def test_foreground_stays_local_and_background_requires_known_host(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assertIsNone(remote.configured({'TORCH_NUM_THREADS': '2'}, root))
            (root / 'remote.json').write_text(json.dumps({'host': 'holmes'}))
            self.assertIsNone(remote.configured({'TORCH_NUM_THREADS': '8'}, root))
            self.assertEqual(remote.configured({'TORCH_NUM_THREADS': '2'}, root)['host'], 'holmes')
            (root / 'remote.json').write_text(json.dumps({'host': '-oProxyCommand=bad'}))
            with self.assertRaises(ValueError):
                remote.configured({'TORCH_NUM_THREADS': '2'}, root)

    def test_transfer_validates_reply_and_preserves_input_on_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            source, out = Path(tmp) / 'in', Path(tmp) / 'out'
            source.mkdir()
            wav = b'RIFFtest-wave'
            (source / 'take.wav').write_bytes(wav)
            argv = [str(source), str(out), *remote.SETTINGS]
            with patch.object(remote.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0, wav)) as run:
                remote.client(argv, {'host': 'holmes'})
                self.assertEqual(run.call_args.kwargs['input'], wav)
                self.assertEqual((out / 'take.wav').read_bytes(), wav)
                self.assertNotIn(str(source), run.call_args.args[0][-1])
            (out / 'take.wav').unlink()
            with patch.object(remote.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0, b'log output')):
                with self.assertRaises(ValueError):
                    remote.client(argv, {'host': 'holmes'})
            self.assertFalse((out / 'take.wav').exists())
            self.assertEqual((source / 'take.wav').read_bytes(), wav)
            with self.assertRaises(ValueError):
                remote.client([str(source), str(out), '--nfe', '1'], {'host': 'holmes'})

    def test_ssh_failure_does_not_create_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            source, out = Path(tmp) / 'in', Path(tmp) / 'out'
            source.mkdir()
            (source / 'take.wav').write_bytes(b'RIFFtest')
            with patch.object(remote.subprocess, 'run', side_effect=subprocess.CalledProcessError(255, 'ssh')):
                with self.assertRaises(subprocess.CalledProcessError):
                    remote.client([str(source), str(out), *remote.SETTINGS], {'host': 'holmes'})
            self.assertFalse(out.exists())

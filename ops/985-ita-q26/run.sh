#!/bin/bash
# cs #986·AN: wait (bounded ~3 h) for the SSi writer cap, then render → gate → apply → readback, then wake the job.
# Needs CS_CONV_TOKEN in the env (passed via --setenv, never argv).
cd "$(dirname "$0")"
JOB=3639138b-162c-4282-b245-5b28b57adfb6
waitgate() { for i in $(seq 1 360); do node q26.cjs gate && return 0; sleep 30; done; return 1; }
wake() { node ~/command-surface/tools/cs-wake-send.cjs $JOB "$1"; exit 0; }
waitgate || wake "TIMED OUT after 3h waiting on the SSi writer cap (q26): nothing rendered or applied"
node q26.cjs render || wake "WAKE q26: render refused or failed — see renders.jsonl; nothing applied"
waitgate || wake "TIMED OUT waiting on writer cap before apply (clips rendered, nothing applied)"
node q26.cjs batch --apply || wake "WAKE q26: edit-batch apply failed — see apply-result.json"
node q26.cjs readback > /dev/null
wake "WAKE q26: rendered + applied + read back — see ops/985-ita-q26/readback.json"

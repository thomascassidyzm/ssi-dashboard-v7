#!/usr/bin/env bash
# Run as Tom. Installation is readable by the popty service user. No database access.
set -euo pipefail
src=$(cd -- "$(dirname -- "$0")" && pwd)
root=${POPTY_RESEMBLE_ROOT:-/home/tomcassidy/.local/share/popty/resemble-enhance/0.0.1-cpu-v1}
uv=${UV_BIN:-/home/tomcassidy/.local/bin/uv}
model_source=${RESEMBLE_MODEL_SOURCE:-}
mkdir -p "$root"
export UV_PYTHON_INSTALL_DIR=/home/tomcassidy/.local/share/uv/python
"$uv" python install 3.11.17
"$uv" venv --allow-existing --python 3.11.17 "$root/venv"
DS_BUILD_OPS=0 "$uv" pip install --python "$root/venv/bin/python" --no-deps \
  --extra-index-url https://download.pytorch.org/whl/cpu --index-strategy unsafe-best-match -r "$src/requirements.lock"
"$uv" pip install --python "$root/venv/bin/python" --no-deps resemble-enhance==0.0.1
mkdir -p "$root/model/ds/G/default" "$root/bin"
fetch_model() {
  local rel=$1 digest=$2
  if ! test -f "$root/model/$rel"; then
    if test -n "$model_source"; then
      cp -- "$model_source/$rel" "$root/model/$rel.part"
    else
      curl --fail --location --retry 3 "https://huggingface.co/ResembleAI/resemble-enhance/resolve/main/enhancer_stage2/$rel" -o "$root/model/$rel.part"
    fi
    printf '%s  %s\n' "$digest" "$root/model/$rel.part" | sha256sum --check
    mv -- "$root/model/$rel.part" "$root/model/$rel"
  fi
  printf '%s  %s\n' "$digest" "$root/model/$rel" | sha256sum --check
}
fetch_model hparams.yaml 80c3f15bc5a5b2cacf2c698699a0f6599d62911c0d53e1d6dee895c0d7cbaeac
fetch_model ds/G/default/mp_rank_00_model_states.pt f9d035f318de3e6d919bc70cf7ad7d32b4fe92ec5cbe0b30029a27f5db07d9d6
cp -- "$src/run.py" "$root/run.py"
printf '#!/usr/bin/env bash\nexec "%s/venv/bin/python" "%s/run.py" "$@"\n' "$root" "$root" > "$root/bin/resemble-enhance"
chmod 755 "$root/bin/resemble-enhance"
"$root/bin/resemble-enhance" --help >/dev/null
cp -- "$src/requirements.lock" "$root/requirements.lock"
"$uv" pip freeze --python "$root/venv/bin/python" > "$root/installed.txt"
sha256sum "$src/requirements.lock" "$src/run.py" "$src/install.sh" > "$root/receipt.sha256"
printf 'Managed Resemble runtime: %s\n' "$root"

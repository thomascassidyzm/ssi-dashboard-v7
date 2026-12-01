# canolfan — Welsh for Adults (WfA) national-centre reporting bundle

Shared for a non-local agent. This is the full `canolfan` working folder from Kai's
Desktop, minus the Python virtualenv (`canolfan_env/`) and junk (`__pycache__`, `.DS_Store`).

## ⚠️ Data note
All learner-level data here is **anonymized**: `Email` and `Learner` columns are hashed
tokens (e.g. `d32fcabb66ee`), not real addresses or names. The PDF and Excel outputs are
aggregate reports (threshold counts / averages) sent to the national centre — no individual PII.
Re-create the venv locally; it is not shared.

## What reports to the national centre
Welsh for Adults project. Learner app-usage is processed **monthly** and an Excel is sent to
national-centre contacts **every 2 months**. Output is in Welsh. Two groups:
- **Pawb** = everyone
- **Iau** = 16–24 young people

## Folder map
| Path | What it is |
|------|------------|
| `anonymize.py` | Hashes `Email`/`Learner` columns → produces `*_anon.csv`. Run first on raw downloads. |
| `report_(N)_anon.csv` | Anonymized raw SSiW admin downloads (working scratch at root). |
| `reports_raw/` | Merged, cleaned per-group snapshots, named `report-iau-DD.MM.YYYY.csv` / `report-pawb-…`. The generator reads this folder. |
| `combined_data/` | Two-snapshot diffs (monthly usage = new usage between two dates). |
| `welsh_report_generator.py` | Main report builder. Reads `reports_raw/`, writes the Excel. |
| `find_joiners.py`, `emails_not_in_canolfan.py` | Helper analyses over the anonymized sets. |
| `taenlen_monitro/` | Excel templates + dated outputs (Taenlen Monitro, April–March financial year). |
| `taenlen_diweddaraf/` | Latest working template (`2026_2027 Taenlen Fonito_SSiW.xlsx`). |
| `Adroddiad_Data_2025-26.pdf` | Full-financial-year overview report. |
| `canolfan_data_handover.html` | Prior human-readable handover doc. |

## Workflow (how a monthly run goes)
1. **Download** CSVs from SSiW admin (downloads time out, so Pawb arrives in 2+ chunks;
   Iau is always a single file, the lowest-numbered download).
2. **Anonymize**: `python3 anonymize.py` → `*_anon.csv`.
3. **Merge Pawb chunks & clean**: strip interspersed "Group Averages" rows; users overlap
   across chunks (~300–400), so merge by email keeping the **max** minutes per person; save to
   `reports_raw/` with the `report-iau-` / `report-pawb-` naming convention.
4. **Generate**:
   ```bash
   python3 welsh_report_generator.py --three-month -y \
     -f reports_raw -t taenlen_monitro/LATEST_TEMPLATE.xlsx
   ```
   Flags: `--auto` (single-month), `--three-month` (two-period comparison), `-y` (skip prompts),
   `-t` template path, `-f` CSV folder. Auto-detects the 3 most recent files per group.
5. **Review & send** the dated Excel from `taenlen_monitro/`.

## Gotchas
- **Group detection is filename-based** ("iau"/"pawb") — keep the naming convention.
- **Pawb chunks overlap** — merge by email, don't concatenate.
- **"Group Averages" rows** are interspersed in each Pawb chunk and must be stripped.
- **Period lengths vary** — downloads aren't exactly 30 days apart; the script handles it.
- **Monthly = diff** between two snapshots; **cumulative = current snapshot** totals.

#!/usr/bin/env python3
# Authoring aid for template-heavy bands (cs #198). The AUTHOR supplies core.tsv: "english chunk<TAB>Sinhala" for every
# distinct core chunk (seed, LEGO, and the X inside "he said X"/"she knows X"/…), plus overrides.tsv "ID<TAB>Sinhala|-|=".
# This composes the frames the course uses with fixed Sinhala word order (X කියලා <subj> <verb>), and writes the band file.
# Rows whose English is a frame around a greeting/direct answer under know/think ("she knows yes, …") or "want <adverb>"
# are NOT composed: they are listed as English-side defects (left untouched, zero spend). "said X" fragments are deleted (template rows).
import sys, re, json, subprocess
a, b, core_f, ovr_f, out_f = sys.argv[1:6]
dump = subprocess.run(['node', __file__.replace('compose-band.py', 'dump-band.cjs'), a, b], capture_output=True, text=True).stdout
core = {}
for l in open(core_f, encoding='utf8'):
    if l.strip() and not l.startswith('#'):
        e, s = l.rstrip('\n').split('\t'); core[e.strip().lower().rstrip('.?!')] = s.strip()
ovr = {}
for l in open(ovr_f, encoding='utf8'):
    if l.strip() and not l.startswith('#'):
        i, s = l.rstrip('\n').split('\t'); ovr[i.strip()] = s.strip()
FR = [(r'^(he|she|i|you|we|they) said (that )?(.+)$', 'said'), (r'^(he|she|i|we|they) knows? (that )?(.+)$', 'know'),
      (r'^(i|we|they) think (that )?(.+)$', 'think'), (r'^said (.+)$', 'bare')]
SUBJ = {'he': 'ඔහු', 'she': 'ඇය', 'i': 'මම', 'you': 'ඔයා', 'we': 'අපි', 'they': 'ඒ අය'}
VERB = {'said': 'කිව්වා', 'know': 'දන්නවා', 'think': 'හිතනවා'}
SPEECH = re.compile(r'^(yes|no|thank|please|hello|sorry|okay|ok)\b')
lines, missing, defects = [], set(), []
def core_of(e):
    k = e.lower().strip().rstrip('.?!')
    if k in core: return core[k]
    missing.add(k); return None
for raw in dump.split('\n'):
    m = re.match(r'^\s*(S\d{4}(?:L\d\d(?:[A-Z]\d\d)?)?)(?: [AM])?(?: \(not new\))? \| (.*?) \| (.*)$', raw)
    if not m: continue
    rid, en, si = m.groups()
    if rid in ovr:
        if ovr[rid] != '=': lines.append(f'{rid} | {ovr[rid]}')
        continue
    e = en.strip(); el = e.lower().rstrip('.?!')
    q = '?' if e.endswith('?') else ''
    out = None
    if re.match(r'^want ', el) and len(re.findall(r'[A-Z]', rid)) > 1: defects.append(f'{rid} "{e}" (want + fragment)'); continue
    for rx, kind in FR:
        mm = re.match(rx, el)
        if not mm: continue
        if kind == 'bare':
            out = '-'
        else:
            x = mm.group(3)
            if kind in ('know', 'think') and SPEECH.match(x): defects.append(f'{rid} "{e}" (frame around direct speech)'); out = 'SKIP'; break
            cx = core_of(x)
            if cx is None: out = 'MISSING'; break
            subj = SUBJ[mm.group(1)]
            if kind == 'said' and SPEECH.match(x): out = f'{subj} {cx} කිව්වා'
            else: out = f'{cx} කියලා {subj} {VERB[kind]}'
        break
    if out == 'SKIP': continue
    if out is None:
        cx = core_of(e); out = cx if cx is not None else 'MISSING'
    if out == 'MISSING': continue
    if out != si: lines.append(f'{rid} | {out}{q if out != "-" and not out.endswith(("?", ".")) and q else ""}')
open(out_f, 'w', encoding='utf8').write(f'# composed by tools/compose-band.py from the author\'s core chunks (bands/{a.zfill(4)}-{b.zfill(4)}.core.tsv)\n' + '\n'.join(lines) + '\n')
print(json.dumps({'rows': len(lines), 'missing': len(missing), 'defects': len(defects)}))
open(out_f + '.missing', 'w', encoding='utf8').write('\n'.join(sorted(missing)) + '\n')
open(out_f + '.defects', 'w', encoding='utf8').write('\n'.join(defects) + '\n')

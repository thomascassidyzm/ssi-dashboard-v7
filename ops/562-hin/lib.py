import json,re,collections
D=json.load(open('live.json'));S={s['seed_number']:s for s in D['seeds']}
L=collections.OrderedDict((l['lego_id'],l) for l in D['legos'])
P=collections.OrderedDict((p.get('phrase_id') or p.get('id'),p) for p in D['phrases'])
def W(s): return re.findall(r"[\w\u0900-\u097F'’]+",re.sub('[।?!.,…]',' ',(s or '').lower()))
def N(s): return ' '.join(W(s))
R=collections.defaultdict(list)
for p in D['phrases']: R[f"S{p['seed_number']:04d}L{p['lego_index']:02d}"].append(p)
def sid(p): return p['id'].split(':')[-1]
def aud(p): return ''.join('x' if p.get(k) else '-' for k in('known_audio_id','target1_audio_id','target2_audio_id'))
def show(p): return f"{sid(p)} [{aud(p)}] {p['known_text']} = {p['target_text']}"

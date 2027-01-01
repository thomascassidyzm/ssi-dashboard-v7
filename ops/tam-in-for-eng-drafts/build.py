"""Renders and checks sentences.txt.  python3 build.py [--english canon.json]
choices.json: {"want": "B", ...}; anything not named is A. Changing one letter re-renders every affected sentence."""
import json,re,sys,unicodedata,collections,os
from roman import roman
H=os.path.dirname(os.path.abspath(__file__))
def P(f): return os.path.join(H,f)
def parse(s,i=0,stop=''):
    out=[];buf=''
    while i<len(s) and s[i] not in stop:
        if s[i]=='{':
            if buf: out.append(buf);buf=''
            j=s.index(':',i);name=s[i+1:j]
            a,i=parse(s,j+1,'/}'); assert s[i]=='/',s
            b,i=parse(s,i+1,'/}'); assert s[i]=='}',s
            out.append((name,a,b));i+=1
        else: buf+=s[i];i+=1
    if buf: out.append(buf)
    return out,i
def render(t,ch):
    s=''.join(x if isinstance(x,str) else render(x[2] if ch.get(x[0])=='B' else x[1],ch) for x in t)
    return re.sub(' +',' ',s).strip()
def names(t):
    r=[]
    for x in t:
        if not isinstance(x,str): r+=[x[0]]+names(x[1])+names(x[2])
    return list(dict.fromkeys(r))
def load():
    R={}
    for l in open(P('sentences.txt'),encoding='utf-8'):
        if not l.strip() or l[0]=='#': continue
        f=[x.strip() for x in l.rstrip('\n').split('|')]
        assert len(f) in(4,5),l
        t,i=parse(f[1]); assert i==len(f[1]),l
        R[int(f[0])]=dict(t=t,tags=[x for x in f[2].split(',') if x],note=f[3],alt=f[4] if len(f)>4 else '')
    return R
NEVER='இப்ப இப்பொழுது இன்னைக்கு இன்று நாளை நேற்று மிகவும் நன்றாக ஆம் இல்லை இல்லே எங்கே எப்பொழுது ஆனால் ஏனென்றால் பிறகு உங்களுடன் உங்களோடு உங்களிடம் தமிழில் ஒன்று இரண்டு மூன்று சொல் நினைவு மகிழ்ச்சி வேண்டும் எண்டு இண்டைக்கு நாங்கள் நீங்கள் எப்பிடி வசனம் மறுமொழி ஆரோ வேறை இன்னா கீது அவன் அவ நான்கு நாலைக்கு'.split()
NEVERIN=['கதைக்','கதைச்','விளங்','ோடை','ுடன்','ிடம் ']
def main():
    if '--english' in sys.argv:
        c=json.load(open(sys.argv[sys.argv.index('--english')+1]))['seeds']
        with open(P('english-001-279.txt'),'w') as o:
            for s in sorted(c,key=lambda s:s['seed_number']):
                if s['seed_number']<=279: o.write(f"{s['seed_number']} | {s['source'].replace('{target}','Tamil')}\n")
    en={int(a):b.strip() for a,b in (l.split(' | ',1) for l in open(P('english-001-279.txt')))}
    ch=json.load(open(P('choices.json'))); R=load(); bad=[]
    dec={s['n']:s['ta'] for s in json.load(open(P('seeds-001-033-14-dec.json')))['seeds']}
    miss=[n for n in range(1,280) if n not in R and n!=194]
    if miss: bad.append(f'missing {miss}')
    for n,t in dec.items():
        if render(R[n]['t'],{})!=t: bad.append(f'{n}: not the December text: {render(R[n]["t"],{})} / {t}')
    W=collections.defaultdict(set);out=[]
    allB={k:'B' for r in R.values() for k in names(r['t'])}
    for n,r in sorted(R.items()):
        for lab,c in(('A',{}),('B',allB),('now',ch)):
            s=render(r['t'],c)
            if s!=unicodedata.normalize('NFC',s): bad.append(f'{n}{lab}: not NFC')
            if re.search(r'[^\u0B80-\u0BFF ]',s): bad.append(f'{n}{lab}: stray character: {s}')
            for w in s.split():
                W[w].add(n)
                if w in NEVER: bad.append(f'{n}{lab}: {w}')
            for w in NEVERIN:
                if w in s+' ': bad.append(f'{n}{lab}: {w}')
        e=en[n].lower(); ns=names(r['t'])
        if re.search(r"\bwant(s|ed)?\b",e) and not {'want','wantyou','dontwant'}&set(ns) and 'வேணும்' not in render(r['t'],{}) and n!=97: bad.append(f'{n}: "want" in the English, no switch: {en[n]} / {render(r["t"],{})}')
        out.append(dict(n=n,en=en[n],ta=render(r['t'],ch),roman=roman(render(r['t'],ch)),questions=ns+r['tags'],**({'note':r['note']} if r['note'] else {}),**({'alt':r['alt']} if r['alt'] else {})))
    seen={}
    for o in out:
        k=re.sub(r'[^a-z ]','',o['en'].lower())
        if seen.setdefault(k,o['ta'])!=o['ta']: bad.append(f'{o["n"]}: same English, different Tamil')
    json.dump(dict(about='Made by build.py from sentences.txt and choices.json; edit those, not this. Draft: no native speaker has read it. 194 is dropped: it repeats 68.',choices=ch,seeds=out),open(P('seeds-001-279.json'),'w'),ensure_ascii=False,indent=1)
    # the pieces of 1-33 (14 December cut), with their English letters: they must join to the sentence's, in Tamil and in letters
    now={o['n']:o for o in out}; pc=[]
    for s in json.load(open(P('seeds-001-033-14-dec.json')))['seeds']:
        ls=[dict(ta=l['ta'],roman=roman(l['ta']),en=l['en']) for l in s['legos']]; o=now[s['n']]
        if ' '.join(l['roman'] for l in ls)!=roman(s['ta']) or ' '.join(l['ta'] for l in ls)!=s['ta']: bad.append(f'{s["n"]}: pieces do not join')
        if o['ta']!=s['ta']: bad.append(f'{s["n"]}: a switch has moved this sentence off its pieces; cut it again')
        pc.append(dict(n=s['n'],en=o['en'],ta=s['ta'],roman=roman(s['ta']),pieces=ls))
    json.dump(dict(about='Made by build.py. Pieces of 1-33 with their English letters (rules: english-letters.md).',seeds=pc),open(P('pieces-001-033.json'),'w'),ensure_ascii=False,indent=1)
    cnt=collections.Counter(q for o in out for q in o['questions'])
    print(len(out),'sentences;',len(bad),'to look at');print('\n'.join(bad));print(cnt)
    if '--words' in sys.argv: print(' '.join(f'{w}' for w in sorted(W)))
if __name__=='__main__': main()

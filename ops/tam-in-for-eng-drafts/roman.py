"""Tamil script -> English letters, by the rules in english-letters.md.
from roman import roman;  python3 roman.py 'தமிழ் பேசுறேன்'  |  python3 roman.py --words  (every word, to read by eye)
Word by word, so the pieces of a sentence always join to exactly the sentence's spelling."""
import re,sys,json,os
LONG='letters'   # how every long vowel is written: 'letters' (aa ee oo ay oh) or 'lines' (ā ī ū ē ō). One or the other, never both.
LONGS={'letters':'aa ee oo ay oh'.split(),'lines':'ā ī ū ē ō'.split()}
V=dict(zip('அஇஉஎஒஐஔ','a i u e o ai au'.split()));S=dict(zip('ிுெொைௌ','i u e o ai au'.split()))
def use(system):
    V.update(zip('ஆஈஊஏஓ',LONGS[system]));S.update(zip('ாீூேோ',LONGS[system]))
use(LONG)
HARD={'க':'k','ச':'s','ட':'t','த':'th','ப':'p'}
SOFT={'க':'g','ச':'s','ட':'d','த':'dh','ப':'b'}
DBL={'க':'kk','ச':'cch','ட':'tt','த':'tth','ப':'pp'}
NAS={'க':('ங','ng'),'ச':('ஞ','nj'),'ட':('ண','nd'),'த':('ந','ndh'),'ப':('ம','mb')}
C={'ங':'ng','ஞ':'ny','ண':'n','ந':'n','ன':'n','ம':'m','ய':'y','ர':'r','ற':'r','ல':'l','ள':'l','ழ':'zh','வ':'v','ஜ':'j','ஷ':'sh','ஸ':'s','ஹ':'h'}
FINAL_AI='e'   # ஐ after the first syllable. 'ai' gives the book spelling everywhere.
# English words: spelling kept, ending hyphenated. Keys have the last dot taken off, so endings attach.
ENG={'ட்ர':'try!','ப்ராக்டிஸ':'practice','சென்டென்ஸ':'sentence','மீட':'meet!','மீட்டிங':'meeting','ரெடி':'ready','யூஸ்ஃபுல்ல':'useful','யூஸ':'use','நைட்ட':'night','டயர்ட':'tired',
'ஃப்ரெண்ட்ஸ':'friends','ஃப்ரெண்ட':'friend','இன்ட்ரஸ்டிங்க':'interesting','லெட்டர':'letter','தேங்க்ஸ':'thanks','வெயிட':'wait','ஒர்க':'work','பஸ':'bus','ரிலாக்ஸ':'relax',
'பப':'pub','கார':'car','ஐடியா':'idea','சாரி':'sorry','ஹோட்டல':'hotel','புக்க':'book','டாக்டர':'doctor','ஆபீஸ':'office','பிஸி':'busy','டேபிள':'table','டீச்சர':'teacher',
'கார்ப்பரேஷன':'corporation','வீக்கெண்ட':'weekend','கிளாஸ':'glass','டிவி':'TV','ஃபுட்பால':'football','லேடி':'lady','ப்ளூ':'blue','கலர':'colour','இமெயில':'email','லேட':'late','ஜாலி':'jolly'}
WHOLE={'ட்ரை':'try'}
# borrowed words that start soft, and words where ai is still heard after the first syllable
START={'பதில':'b','துரதிர்ஷ்ட':'dh','தாராள':'dh'}
KEEPAI=('அமைதி',)
# a word joined on keeps its own first sound
JOIN=re.compile(r'(?<=[\u0B80-\u0BFF])(?=கூட|கிட்ட(?!த்த)|பிடி|பாக்க)')
def spell(w,first=True,keepai=False,start=None):
    o='';i=0;syl=0 if first else 1;n=len(w);prev='^' if first else 'v'
    while i<n:
        c=w[i]
        if c in V: o+=V[c] if c!='ஐ' or syl==0 or keepai else FINAL_AI; syl+=1;i+=1;prev='v';continue
        nxt=w[i+1] if i+1<n else ''
        dot=nxt=='்'
        if c in HARD:
            if dot and w[i+2:i+3]==c: o+=DBL[c];i+=2          # doubled: now on the second letter
            elif prev=='^': o+=start or HARD[c]
            elif prev in('ற','ட','ஸ','ஷ','க','ப','த','ச'): o+='ch' if c=='ச' else HARD[c]
            elif dot: o+=HARD[c]
            else: o+=SOFT[c]
        elif dot and i+2<n and any(c==a and w[i+2]==k for k,(a,_) in NAS.items()):
            o+=NAS[w[i+2]][1];i+=2
        elif c=='ற' and dot and w[i+2:i+3]=='ற': o+='ttr';i+=2
        elif c=='ற' and prev in('ன','ண'): o+='dr'            # nandri, pandrayn
        elif c in C: o+=C[c]
        else: raise ValueError(f'{c!r} in {w}')
        c=w[i];nxt=w[i+1] if i+1<n else ''
        if nxt=='்': prev=c;i+=2
        elif nxt in S:
            v=S[nxt]
            if nxt=='ை' and syl>0 and not keepai: v=FINAL_AI
            o+=v;syl+=1;prev='v';i+=2
        else: o+='a';syl+=1;prev='v';i+=1
    return o
def native(w,first=True):
    st=next((v for k,v in START.items() if w.startswith(k)),None); ka=w.startswith(KEEPAI)
    ps=JOIN.sub('|',w).split('|'); out=''
    for j,p in enumerate(ps):
        r=spell(p,first and j==0,ka,st if j==0 else None)
        if j: r=HARD[p[0]]+r[len(SOFT[p[0]]):]
        out+=r
    return out
def word(w):
    if w in WHOLE: return WHOLE[w]
    for k in sorted(ENG,key=len,reverse=True):
        if not w.startswith(k): continue
        e=ENG[k];rest=w[len(k):]
        whole=e.endswith('!');e=e.rstrip('!')
        if rest in('','்'):
            if rest=='' and k[-1] in HARD|C: break    # a bare last letter carries an a: not this word
            return e
        if whole: break
        if rest[0]=='்': rest=rest[1:]
        elif rest[0] in S:                            # vowel sign left behind: give it back as a vowel
            return e+'-'+native({b:a for a,b in zip('ஆஇஈஉஊஎஏஐஒஓஔ','ாிீுூெேைொோௌ')}[rest[0]]+rest[1:],False)
        elif k[-1] in HARD|C: break
        r=native(rest,False)
        if rest[0] in HARD and rest[1:2]!='்': r=HARD[rest[0]]+r[len(SOFT[rest[0]]):]
        return e+'-'+r
    return native(w)
def roman(s): return ' '.join(word(w) for w in s.split())
if __name__=='__main__':
    if '--words' in sys.argv:
        import build
        W={w for r in build.load().values() for c in({}, {k:'B' for k in build.names(r['t'])}) for w in build.render(r['t'],c).split()}
        print('  '.join(f'{w}={word(w)}' for w in sorted(W)))
    else: print(roman(' '.join(sys.argv[1:])))

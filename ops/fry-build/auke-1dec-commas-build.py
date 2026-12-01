# cs #444 (1 Dec 2026): Auke's 1 Dec fix 3 on fry_for_eng — "In Frisian there should be a comma before sadat, om't,
# as, wylst and dat when they start a new clause, and after a sub-clause that opens the sentence. This only affects
# the text, not the audio."
#
# This file FINDS candidates and CLASSIFIES them by rules decided by hand per word group (R0.13: the regex only finds;
# every proposed row is then read back by hand before apply, and the read-back verdicts live in
# auke-1dec-commas-review.json). Where a word may not open a clause the row is listed AMBIGUOUS and skipped (Kai's brief):
#   * "dat" opens a clause only as the conjunction "that": demonstrative ("dat is", "fan dat boek") and relative
#     ("it boek dat ik lês") uses are not. Conjunction = the word before it is a verb/adjective/adverb that takes a
#     that-clause (DAT_PREV) AND the word after it is a subject (SUBJ). Anything else is ambiguous.
#   * "as"/"astû" open a clause as if/when/once; as "than"/"as"/"like" they do not. Conjunction = no comparative or
#     "like" marker earlier in the sentence (COMPAR), the word before is not a "like" verb (LIKE_PREV) or a noun
#     ("de kear astû" = relative), and the word after is a subject (as) — astû carries its own subject.
#   * "sa gau as(tû)" = as soon as: the clause opens at "sa", so the comma goes before "sa".
#   * "sadat", "om't(stû)", "wylst(û)", "datstû" (always a clause; datstû also relative after a noun) — comma unless the
#     word before is a coordinator (en/mar/of/want/dan: the comma, if any, belongs before that) or a noun.
# Second half — a sub-clause that OPENS the sentence takes a comma where the main clause starts. Those are authored by
# hand, row by row, in OPENING below (the clause end cannot be found by rule).
# Output: auke-1dec-commas-plan.json {rows:[{key, old, new, where}], ambiguous:[{key, text, word, why}]}.
# No database access; reads live through Popty.
import importlib.util, json, os, re, sys, collections
HERE = os.path.dirname(os.path.abspath(__file__))
_s = importlib.util.spec_from_file_location('lib', os.path.join(HERE, 'auke-1dec-lib.py')); lib = importlib.util.module_from_spec(_s); _s.loader.exec_module(lib)

SUBJ = set('ik dû hy sy se er wy jo jim jimme it der de in dy myn dyn syn har ús ús minsken alle immen nimmen elkenien eltsenien dizze ien guon mem heit hja'.split())
COORD = set('en mar of want dan'.split())
# Words that take a that-clause ("ik tink dat …", "ik bin der wis fan dat …", "it is wichtich dat …"). Decided by hand
# from every distinct word that stands before "dat"/"datstû" in the course (census 1 Dec).
DAT_PREV = set("""tink tinkst tinkstû tinkt tinke tocht tochten tochtst sei seit seistû seine sein sizze sizzen fertelle
fertellen ferteld hoopje hope hopen hoopje heard hearde wit witst witte wist woe woene wol wolle wolstû woestû graach leau
leaust leauwe leauwen fan foarstelle benaud bliid fernuvere wichtich wierskynlik wier oertsjûge fyn fynst fynstû fûn moai
ûngewoan fermoed seach sjoen sjoch slim soargje bedoele bedoel ûnthjitte fergetten noflik nijsgjirrich tankber hearlik
better mooglik dreech iens begripe begryp ferwachtsje rekkenje tastean net goed gewoan geweldich aaklik grif echt
miskien eartiids lyn tank""".split())
DAT_PREV_NOTE = {'net': 'ik tink net dat …', 'eartiids': "it is eartiids dat …", 'lyn': "it is lang lyn dat …"}
COMPAR = re.compile(r"\b(mear|minder|better|bêst\w*|leaver|earder|faker|langer|koarter|fluger|stadiger|grutter|lytser|âlder|jonger|mooier|makliker|lokkiger|dreger|wichtiger|swierder|heger|leger|letter|itselde|deselde|oars|like|krekt|sels|sa|safolle|net\s+sa)\b")
LIKE_PREV = set('klinkt klinke fielt fiel fielen liket lykje bedoeld wurkje wurket sjocht krekt sels itselde utsein útsein'.split())
ALWAYS = {"sadat", "om't", "om'tstû", "wylst", "wylstû", "datstû"}
NOUNISH = set("""gefoel antwurd bedoeling kear ding ferhaal studinten boek wurd wurden idee probleem jild doarp bern famke iten
spul wykein middei dei moandei hûs kantoar tal petear sin tiid manier koffer suster muzyk drokte flaters aansichtkaarten
moarn juster justerjûn""".split())

# Read-back verdicts (1 Dec, every distinct comma context read by hand): these are NOT clause openers here.
#  * relative "dat" after "it wurd … fergetten" ("the word that I wanted to say"): SEED205, S0205L03U06, S0250L01U03
#  * "om sa gau as ik kin better te praten": "sa gau as" sits INSIDE an om…te clause; a comma before sa splits it (seed 29)
HOLD = {'SEED205': 'relative dat (it wurd … dat ik sizze woe)', 'S0205L03U06': 'relative dat (it wurd … dat ik sizze woe)',
        'S0250L01U03': 'relative dat (it wurd … dat ik sizze woe)', 'SEED29': 'sa gau as inside om…te', 'S0029L04U03': 'sa gau as inside om…te'}
# "it wie om't …" / "miskien om't …" / "wie dat om't …": the om't-clause is the complement ("it was because"), so a comma
# would split the predicate. Ambiguous.
OMT_PRED = {'wie', 'is', 'miskien', 'dat'}

# THE SECOND HALF: a sub-clause that OPENS the sentence takes a comma where the main clause begins (its finite verb).
# Authored row by row from the 513 rows that open with a subordinator (read 1 Dec); rows that are only the
# sub-clause (BUILD fragments), demonstrative "dat …" openings and "sûnt + noun" phrases are not in this list.
OPENING_SPEC = """S0011L03B04 S0011L03U01 S0012L04U03 S0014L02U04 S0019L03U05 S0020L04U04 S0022L02U05 S0025L02U05 S0025L03U08 S0027L03U05 S0027L04U03 S0037L04U04 S0051L04U07=nei'tstû útpraat bist
S0022L03U01=om't ik minsken moetsje wol
S0025L04U06=foar't ik gean moat
S0029L03U03=sa gau as ik kin
S0034L04B04 S0034L04U01 S0034L04U02 S0035L03U05=as hjir oare minsken binne
S0046L03B01=dat ik flaters meitsje
S0070L03U01 S0070L03U02=wêr't it wie
S0097L03B02=sa gau astû wolst
S0100L03B02=datstû wat ferlykbers dochst
S0110L02U02 S0118L03U03 S0150L02B02 S0150L02U02=nei't wy klear binne
S0118L04B04 S0118L04U01=doe't wy yn 'e kroech wiene
S0126L03U05=as wy wat nijs leare
S0130L03B03=om't er myn freon is
S0150L02B04 S0150L02U03=astû it witst
S0177L02B03=wêr't se hinne gean wol
S0251L02B02 S0316L01U04=as wy klear binne
S0281L02B04=as ik myn kofje opdrink
S0303L03B04=dat er sitten gean wol
S0304L03U04=dat se net thús wurkje wol
S0352L02B01 S0407L01U03=as se woe
S0362L04B03 S0362L04U01 S0372L01U01 S0382L01U02 S0385L01U01 S0428L03U03=nei'tstû fuortgien wiest
S0366L01U01=foar'tstû begjinst
S0366L01U07 S0372L01U02 S0397L01U02 S0397L02U01 S0400L01U02 S0405L01U01 S0417L01U06 S0423L01U01=foar'tstû giest
S0382L02U01=wêr't er it hinne sette woe
S0396L03U01 S0396L03U05 S0405L01U04 S0407L01U01 S0428L01U01 S0434L01U02 S0512L01U02=as alle oaren klear binne
S0415L02U01 S0522L01B02 S0522L01U03=astû it my fregest
S0423L01U02 S0428L01U02=as wy komme
S0434L01U01 S0447L01U02 S0490L01B01=as se wolle
S0447L01U01=wylst se noch jong binne
S0470L03U03 S0470L03U04 S0522L01B01=foar't wy stopje
S0496L03U01 S0496L03U05 S0562L02U04=as it der echt op oankomt
S0506L04U01=foar't wy ferhuzen
S0522L01U01=as it derop oankomt
S0531L03U03=dat elkenien winne kin
S0572L04U02=dat se by ús op besite kamen"""
OPENING = {k: v for line in OPENING_SPEC.splitlines() for v in [line.split('=', 1)[1]] for k in line.split('=', 1)[0].split()}


def add_opening(key, text):
    clause = OPENING.get(key)
    if not clause: return text
    if text.lower().startswith(clause.lower() + ','): return text  # already applied
    if not text.lower().startswith(clause.lower() + ' '): sys.exit(f'{key}: does not open with {clause!r}: {text!r}')
    return text[:len(clause)] + ',' + text[len(clause):]


TOK = re.compile(r"[^\s,]+|,")


def classify(text):
    """-> (new_text_or_None, [ (word, why) ambiguous ])"""
    toks = TOK.findall(text)
    words = [re.sub(r"[.?!;:]+$", '', t).lower() for t in toks]
    ins, amb = set(), []
    for i, w in enumerate(words):
        if i == 0 or toks[i - 1] == ',' or toks[i - 1][-1] in ',;:': continue
        prev = words[i - 1]
        nxt = words[i + 1] if i + 1 < len(words) else ''
        before = ' '.join(words[:i])
        if w in ALWAYS:
            if w.startswith("om't") and prev in OMT_PRED: amb.append((w, f'"{prev} {w}" = it was because')); continue
            if prev in COORD: amb.append((w, f'after "{prev}"')); continue
            if prev in NOUNISH and w == 'datstû': amb.append((w, f'after noun "{prev}" (relative?)')); continue
            if w == 'datstû' and prev not in DAT_PREV: amb.append((w, f'after "{prev}"')); continue
            ins.add(i)
        elif w == 'dat':
            if prev in DAT_PREV and nxt in SUBJ: ins.add(i)
            elif prev in DAT_PREV or nxt in SUBJ: amb.append((w, f'"{prev} dat {nxt}"'))
        elif w in ('as', 'astû'):
            if prev == 'gau' and i >= 2 and words[i - 2] == 'sa':
                # Only where "sa gau as ik kin / astû wolst" ENDS the sentence (or meets a comma): an embedded one
                # ("ik wol sa gau as ik kin gean") would need a closing comma too — ambiguous, skipped.
                rest = words[i + 1:]
                j = next((x for x, r in enumerate(rest) if r in ('kin', 'kinst', 'wolst', 'wol', 'koe')), None)
                final = j is not None and (j == len(rest) - 1 or toks[i + 2 + j] == ',')
                if not final: amb.append((w, 'sa gau as … embedded mid-sentence')); continue
                if i >= 3 and toks[i - 3] != ',' and toks[i - 3][-1] not in ',;:' and words[i - 3] not in COORD: ins.add(i - 2)
                continue
            if COMPAR.search(before): amb.append((w, 'comparative/like earlier')); continue
            if prev in LIKE_PREV or prev in NOUNISH or prev in COORD: amb.append((w, f'after "{prev}"')); continue
            if w == 'as' and nxt == 'in': amb.append((w, '"as in" = as a / than a')); continue
            if w == 'astû' or nxt in SUBJ: ins.add(i)
            else: amb.append((w, f'"{prev} as {nxt}"'))
    if not ins: return None, amb
    out = []
    for i, t in enumerate(toks):
        if i in ins and out: out[-1] = out[-1] + ','
        out.append(t)
    return re.sub(r'\s+,', ',', ' '.join(out)), amb


if __name__ == '__main__':
    L = json.load(open(sys.argv[sys.argv.index('--from') + 1])) if '--from' in sys.argv else lib.live()
    plan, ambiguous = [], []
    for key, lv in sorted(L.items()):
        if key in HOLD:
            ambiguous.append({'key': key, 'text': lv['t'], 'word': '*', 'why': HOLD[key]}); continue
        new, amb = classify(lv['t'])
        if key in OPENING: new = add_opening(key, new or lv['t'])
        if new and new.replace(',', '') != lv['t'].replace(',', ''): sys.exit(f'{key}: words moved: {new!r}')
        if new and new != lv['t']: plan.append({'key': key, 'old': lv['t'], 'new': new, 'ta': lv['ta']})
        for w, why in amb: ambiguous.append({'key': key, 'text': lv['t'], 'word': w, 'why': why})
    json.dump({'rows': plan, 'ambiguous': ambiguous}, open(os.path.join(HERE, 'auke-1dec-commas-plan.json'), 'w'), ensure_ascii=False, indent=0)
    print(len(plan), 'rows to comma;', len(ambiguous), 'ambiguous;', collections.Counter(a['word'] for a in ambiguous))

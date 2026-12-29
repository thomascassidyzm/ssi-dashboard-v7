import json,re,sys
P='/home/tomcassidy/.tmpbig/963-popty2/ops/pod-drill/small-pieces/'
R='''You are checking how lines in a language course were split into short listening clips. Another person wrote the splits; you did not. Learners hear each target piece ALONE next to its English piece ALONE, so a piece that does not match teaches a wrong meaning.
For every turn, for every piece, check:
1 SAME SENSE: heard alone, the target piece and the English piece say the same thing. Natural idiomatic equivalents are fine; a word of one side whose meaning sits in a neighbouring piece is a FAULT.
2 SAME ORDER: the pieces run in the same order in both languages.
3 NO FRAGMENT: a piece is a real chunk a person could say or hold in mind; a stranded "a", "of", "or", "the" is a fault.
4 REASONS: a piece marked LONG has a reason it was not cut smaller; say if the reason is false, or if a smaller cut keeps rules 1-3.
SIZE RULES. Scenes 1-10: usually 2-6 syllables. Scenes 11 and over: different - full sentences are RIGHT there. One sentence per piece, never two; only a sentence over 12 syllables in English is cut further, at the ends of its phrases. Do NOT ask for smaller cuts in scenes 11+ unless a long sentence was left whole with a false reason, or a piece runs on past a clear phrase end.
If the two sides differ in meaning as TRANSLATIONS (no cut could cure it), write WORDING instead of FAULT.
Be strict on 1 and 2, sensible on 3. Output one line per problem and nothing for good turns:
FAULT <turn id> piece <n>: <what is wrong> | FIX: <the pieces you would use, "target / target" = "english / english">
WORDING <turn id> piece <n>: <the difference>
Last line: READ <number of turns read>, <number of turns with a fault>.
'''
for c in sys.argv[1:]:
  n=c+'_for_eng'; ids=set()
  try: ids=set(re.findall(r'^SC\d\d-S\d+',open(f'dropped.bak/{n}.txt').read(),re.M))
  except FileNotFoundError: pass
  if c=='jpn': ids|={'SC06-S008','SC10-S007'}
  early=[t for t in json.load(open(P+n+'.json'))['turns'] if (t['id'] in ids or c=='spa_mx')]
  late=json.load(open(f'late/{n}.json'))['turns']; ts=early+late
  o=R+f'\nCourse {n}, {len(ts)} turns\n'
  for t in ts:
    o+='\n'+t['id']+'\n'+''.join(f' {i+1}. {p[0]} = {p[1]}'+(f'   LONG: {p[2]}' if len(p)>2 else '')+'\n' for i,p in enumerate(t['pieces']))
  open(f'reads2/{n}.in','w').write(o); print(n,len(early),len(late),len(o))

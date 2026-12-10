"""Render frozen Popty API responses. No network or database access."""
import json
from pathlib import Path
from itertools import zip_longest

ROOT = Path(__file__).resolve().parent
COURSES = ('eng_for_zho', 'eng_v5_for_zho')


def clean(text):
    return str(text).replace('|', ' / ').replace('\n', ' ').strip()


def render(root=ROOT):
    snapshots = root / 'snapshots'
    old_audio = json.loads((root.parent / 'item2/audio.json').read_text())
    resolved_audio = json.loads((snapshots / 'audio-urls.json').read_text())
    audio = {}
    roles = {}
    counts = {}
    for course in COURSES:
        journey = json.loads((snapshots / f'{course}.journey.json').read_text())
        for item in journey['allItems']:
            lid = item.get('legoId')
            pair = (item.get('known_text'), item.get('target_text'))
            pid = item.get('phrase_id', '')
            if pid:
                import re
                match = re.search(r'L\d+([A-Z])', pid)
                if match:
                    roles[(course, lid, *pair)] = {'B': 'BUILD', 'U': 'USE'}.get(match[1], 'Practice')
            for field, role, text_field in [('known_audio_uuid', 'known', 'known_text'), ('target1_audio_uuid', 'target1', 'target_text')]:
                uid = item.get(field)
                if uid in resolved_audio:
                    url = resolved_audio[uid]
                    audio[(course, role, item[text_field])] = url
    # The earlier look-ahead rendered these exact words. Do not infer a clip for changed text.
    for key, url in old_audio.items():
        course, role, text = key.split('|', 2)
        if course == 'eng_v5_for_zho' and url:
            audio.setdefault((course, role, text), url)
    seeds = {c: [json.loads((snapshots / f'{c}.S{n:04d}.json').read_text()) for n in range(1, 31)] for c in COURSES}
    for c, ss in seeds.items():
        counts[c] = {'seeds': len(ss), 'baskets': sum(len(s['baskets']) for s in ss), 'phrases': sum(len(b['practice_phrases']) for s in ss for b in s['baskets'].values())}

    lines = [
        'The L1 trial reached 30 rebuilt seeds for Chinese speakers and 30 for Italian speakers on 9 December. The look-ahead was published afterwards. It stopped short of proving that an unchanged rebuild stays identical and costs no new model calls.',
        '**My judgement:** keep the Chinese-first path, but prove replay before extending it. The opening now helps a learner manage a conversation they cannot follow. That is a meaningful change; it is not yet evidence that the whole course is easier.',
        '**Next link:** fix deterministic replay and prove two unchanged builds of both 30-seed shadow courses have identical content fingerprints and zero new model calls on the second pass.',
        'Nothing here changes the live course. This compares the current Popty course eng_for_zho with its experimental replacement eng_v5_for_zho, fetched on 10 December 2026. Positions are compared, not matched meanings: the sentences and their order deliberately differ.',
        f"Current: 30 seeds, {counts[COURSES[0]]['baskets']} returned LEGO baskets and {counts[COURSES[0]]['phrases']} practice rows. Rebuilt: 30 seeds, {counts[COURSES[1]]['baskets']} returned LEGO baskets and {counts[COURSES[1]]['phrases']} practice rows. Basket counts describe this read route, not every stored LEGO row.",
        'The rebuilt first 25 seeds are level 0, managing the conversation; seeds 26–30 begin level 1, immediate needs. No level 2 appears in this sample.',
        'Each seed below has the current course on the left and the rebuild on the right, followed by every returned LEGO basket and phrase. Swipe a table sideways on a phone. English and Chinese audio players use existing clips; no audio was generated for this page. A dash means no corresponding entry, not missing course data. Rows line up by position only.',
        '**Gaps:** identical replay and the planned blind L1 ease comparison remain unproved. Rendered review clips do not mean the shadow course has all player audio roles linked. Audio without a player was not available in the fetched journey or the earlier look-ahead.',
        '## The first 30 seeds',
        '| Position | Current course | L1 rebuild |', '|---|---|---|',
    ]
    for n in range(30):
        lines.append(f"| {n+1} | {clean(seeds[COURSES[0]][n]['seed_pair']['target'])} | {clean(seeds[COURSES[1]][n]['seed_pair']['target'])} |")
    lines.append('')

    def audio_cell(c, role, text):
        url = audio.get((c, role, text))
        return f'[{"English" if role == "target1" else "中文"}]({url})' if url else '—'

    def pair_rows(pairs, labels=None):
        labels = labels or ('', '')
        rows = []
        for lang, role in [('target', 'target1'), ('known', 'known')]:
            cells = [f'{labels[i]}{clean(p[lang])}' if p else '—' for i,p in enumerate(pairs)]
            rows.append('| ' + ' | '.join(cells) + ' |')
            cells = [audio_cell(c, role, p[lang]) if p else '—' for c,p in zip(COURSES,pairs)]
            if any(cell != '—' for cell in cells):
                rows.append('| ' + ' | '.join(cells) + ' |')
        return rows

    for n in range(30):
        ss = [seeds[c][n] for c in COURSES]
        lines += [f'## Seed {n+1}', '', '| Current course | L1 rebuild |', '|---|---|']
        lines += pair_rows([s['seed_pair'] for s in ss])
        baskets = [sorted(s['baskets'].items()) for s in ss]
        for pair in zip_longest(*baskets):
            labels = [f"**LEGO {b[0]}** ({'new' if b[1]['is_new'] else 'reused'}, {b[1]['type']})" if b else '—' for b in pair]
            lines += ['', '| ' + ' | '.join(labels) + ' |', '|---|---|']
            lines += pair_rows([b[1]['lego'] if b else None for b in pair])
            phrases = [sorted(b[1]['practice_phrases'], key=lambda p:p.get('position', 0)) if b else [] for b in pair]
            for idx, ps in enumerate(zip_longest(*phrases), 1):
                tags = [f"{roles.get((c, b[0], p['known'], p['target']), 'Practice')} {idx}: " if p else '' for c,b,p in zip(COURSES,pair,ps)]
                lines += pair_rows(ps,tags)
        lines.append('')
    page='\n\n'.join(lines[:8])+'\n\n'+'\n'.join(lines[8:]).rstrip()+'\n'
    return page, counts, audio


if __name__ == '__main__':
    page, counts, audio = render()
    (ROOT / 'comparison.md').write_text(page)
    (ROOT / 'counts.json').write_text(json.dumps(counts, indent=2)+'\n')
    print(json.dumps({'counts': counts, 'bytes': len(page.encode()), 'audio_mappings': len(audio)}, indent=2))

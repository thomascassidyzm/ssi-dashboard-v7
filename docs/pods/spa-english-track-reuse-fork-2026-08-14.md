# The English half of the Spanish render is a cast question, not a render question

*Live database, 2026-08-14. The Spanish half is running; the English half is held pending one decision.*

## What the reuse constraint turned up

You asked me not to mint fresh per-course English clips where a reusable Olivia or Tom-clone clip already exists. I measured every one of the 332 pending English lines against the estate. The answer is much starker than "a few duplicates":

| | lines |
|---|---:|
| already exist on **Tom's own voice clone** (`gfzdpspr5fdp`) | **318** |
| already exist on the voice the cast actually names | 2 |
| no English clip anywhere | 12 |
| **total pending English lines** | **332** |

Broken down by who speaks:

| pod | speaker | cast says | already exists as | lines |
|---|---|---|---|---:|
| music | Dani | Leo | **Tom-clone** | 238 |
| travel-situations | Pablo | Leo | **Tom-clone** | 29 |
| travel-situations | Ana | Sonia (Azure) | **Tom-clone** | 28 |
| music | Dani | Leo | *nothing* | 12 |
| travel-situations | Agente | Olivia | **Tom-clone** | 6 |
| travel-situations | Conductor | Libby (Azure) | **Tom-clone** | 6 |
| travel-situations | Guardia | Hollie (Azure) | **Tom-clone** | 3 |
| music | Elena | Olivia | Olivia (+Tom-clone) | 2 |
| — remainder, mixed | | | | 8 |

Those Tom-clone clips date from **2026-06-01**, carry real durations of five to six seconds, and are mastered and stored — they are not stubs.

## Why the renderer cannot simply take them

Two separate gates, and only the second one matters:

1. **Cross-course canon reuse doesn't apply.** Phase 8 will reuse a sibling course's clip only for lines that are byte-identical canonical pod-0 English, and only from a pod aligned end to end (`POD0_CANON_SLUGS`). `music` and `travel-situations` are choice pods, so they never qualify. This turns out to be irrelevant — the clips in question belong to **spa_for_eng itself**, so it is not a cross-course lookup at all.

2. **The identity key includes the voice, and the voice disagrees.** The existing clips are Tom-clone; the cast names Leo, Sonia, Libby, Hollie. `findAudioRowForClip` matches on (text, language, role, **voice**), so it correctly refuses to hand back a Tom-clone clip when the cast asked for Leo.

**That second gate is right, and I am not going to route around it.** Reusing a clip recorded on a different voice is not deduplication — it silently changes who the learner hears. That is a cast decision, and it is yours.

## So the honest statement the constraint asked for

**Reuse is not possible without changing the English cast.** If the render proceeds as cast, the count of forced duplicates is **318** — every one of them a fresh synthesis of a line your own voice clone has already said.

I have not rendered them. The Spanish target track (600 clips, $0.49) is running now and is untouched by any of this.

## What I already spent before I knew

Of the 113 English clips rendered before the hold, **105 duplicate an existing Tom-clone or Olivia clip**. That is roughly $0.05 of duplicate English audio, already linked into the pods. It is reversible — the links can be repointed and the new rows dropped — but not by me without your word, and make-before-break says nothing gets deleted before a verified replacement is in place anyway.

## The decision, one line

**A — render English as cast.** 332 clips, $0.25, Dani speaks as Leo. Adds 318 rows to the duplicate pile that #526 is waiting to clean up.

**B — relink the English track to the existing Tom-clone clips.** 318 lines cost nothing, 14 still need rendering (~$0.01). Zero new duplicates. But Dani, Pablo, Ana, Agente, Conductor and Guardia all become **your voice** on the English side, which is a real change to what the pod sounds like.

**C — hold the English track entirely** until #526's cleanup is approved, and ship the pods with Spanish audio and the English already linked.

**My read: C, then B.** B is the cheaper and cleaner end state and it is where the existing audio already points — but six characters collapsing into one narrator voice is a thing to hear before it is a thing to commit, and you have not listened to that. C costs nothing, blocks nothing, and keeps the option open. A is the only one I would argue against: it spends money to deepen a pile someone is already queuing to clear.

The Spanish render finishing is not blocked on any of this.

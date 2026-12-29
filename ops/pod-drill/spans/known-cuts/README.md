# Known sides cut to match (cs #963, 29 Dec 2026)

Empty on purpose. The first 130 cuts followed the pauses already in the recordings, so the pieces were far too long; Tom
refused them and they are deleted (git holds them). `node tools/pods/pod-drill/known-cuts.cjs <course>` still makes this kind
of cut from a `<course>.plan.json` here, and now refuses a piece over the limit in `pieces/size.cjs` that gives no reason.

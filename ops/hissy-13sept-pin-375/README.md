# cs #375·AP: pin the nine 13 Sept hissy lines back on Aran's booth

`pin_cym.json` is an edit-door body: nine `audio.update` ops. Each one puts a named re-queue grant
(`requeue_for: human_aran_cym_n`, `pin_top: true`) on the clip that the pod row serves now. The pod row's line
then goes back on Aran's North booth. His next take regenerates the same course_audio row in place, and the
pod serves it without a repoint. Nothing is unlinked or deleted.

The worker could not apply it. `/api/admin/course-edit/:course/edit-batch` needs an admin:all key, and the
standing agent key lacks it. To apply it, an admin:all holder runs this dry run, then repeats it with `"apply": true` added to the body:

    node tools/agent-admin/call.cjs --agent <id> POST /api/admin/course-edit/cym_n_for_eng/edit-batch --body-file ops/hissy-13sept-pin-375/pin_cym.json

Each op REPLACES the clip's 13 Sept (job #590) want wholesale. Check the dry run's before-state first.

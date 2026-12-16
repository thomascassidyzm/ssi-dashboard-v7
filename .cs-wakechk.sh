for v in human_aran_cym_n human_catrinlliar_cym_n; do curl -sf http://localhost:3470/api/recording/voice/$v | grep -q 'ai’r hynaf ydy o' || exit 1; done

for v in human_aran_cym_n human_catrinlliar_cym_n; do curl -sf http://localhost:3470/api/recording/voice/$v | grep -q 'gweithio gormod' || exit 1; done
curl -sf http://localhost:3470/api/recording/voice/human_aran_eng | grep -q 'he works too much'

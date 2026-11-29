"""Transcribe all clips in the manifest with local openai-whisper (turbo = large-v3-turbo).
One process, model loaded once. Default Whisper decoding (temperature fallback on). Language hint = the case's language (Sarvam saaras detects it in the real app).
Output: eval/speech/transcripts.json  {id: text}.  Resumable."""
import json, os, sys, whisper, torch
root = os.path.join(os.path.dirname(__file__), '..', '..')
dev = len(sys.argv) > 1 and sys.argv[1] == 'dev'  # python3 transcribe.py dev -> eval/speech-dev/transcripts.json
scratch = os.path.join(os.environ.get('SPEECH_SCRATCH', '/tmp/acuity-speech'), 'dev' if dev else '')
manifest = json.load(open(os.path.join(scratch, 'manifest.json')))
out_path = os.path.join(root, 'eval/speech-dev/transcripts.json' if dev else 'eval/speech/transcripts.json')
out = json.load(open(out_path)) if os.path.exists(out_path) else {}
device = os.environ.get('WHISPER_DEVICE', 'cpu')
model = whisper.load_model('turbo', device=device)
for i, m in enumerate(manifest):
    if m['id'] in out: continue
    r = model.transcribe(m['wav'], language=m['lang'], fp16=False, condition_on_previous_text=False)
    out[m['id']] = r['text'].strip()
    if i % 20 == 0:
        json.dump(out, open(out_path, 'w'), ensure_ascii=False, indent=1); print(i, len(manifest), flush=True)
json.dump(out, open(out_path, 'w'), ensure_ascii=False, indent=1)
print('done', len(out))

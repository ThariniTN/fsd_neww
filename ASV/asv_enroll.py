# asv_enroll.py
# Usage: python asv_enroll.py <audio_path> <output_embedding.pt>

import os
import sys
import torch
from speechbrain.inference import EncoderClassifier

# Load the ECAPA-TDNN model (downloads on first run)
ecapa = EncoderClassifier.from_hparams(source="speechbrain/spkrec-ecapa-voxceleb")

def enroll(audio_path, out_path):
    # Load audio (SpeechBrain handles WAV/FLAC/MP3 if backend supports it)
    signal = ecapa.load_audio(audio_path)

    # Extract embedding (shape: (192,))
    emb = ecapa.encode_batch(signal.unsqueeze(0)).squeeze(0)

    # Always save CPU tensor (safer & portable)
    emb = emb.detach().cpu()

    # Ensure folder exists
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)

    # Save embedding
    torch.save(emb, out_path)

    print(f"[✓] Enrollment complete.\nSaved embedding → {out_path}")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python asv_enroll.py <input_audio> <output_embedding.pt>")
        sys.exit(1)

    audio = sys.argv[1]
    out = sys.argv[2]

    enroll(audio, out)

import os
import sys
import json
import torch
import torch.nn.functional as F
import numpy as np
from importlib import import_module
from speechbrain.inference import EncoderClassifier
import librosa



#  FIX 1: ENSURE AASIST FOLDER IS IN PYTHONPATH

PROJECT_ROOT = r"D:\academia_tt\AASIST_fsd"
if PROJECT_ROOT not in sys.path:
    sys.path.append(PROJECT_ROOT)

# Now Python can see: models/, config/, etc.



#  AASIST PREPROCESSING (FINAL VERSION)


def preprocess_for_aasist(path):
    x, sr = librosa.load(path, sr=16000, mono=True)

    # Trim silence (helps reduce false positives)
    x, _ = librosa.effects.trim(x, top_db=30)

    # Normalize volume
    x = x / (np.max(np.abs(x)) + 1e-6)

    # AASIST expects exactly 64600 samples
    target_len = 64600  
    if len(x) < target_len:
        x = np.pad(x, (0, target_len - len(x)), mode="constant")
    else:
        x = x[:target_len]

    return torch.tensor(x, dtype=torch.float32).unsqueeze(0)



#  LOAD AASIST MODEL


AASIST_CONFIG = os.path.join(PROJECT_ROOT, "config/AASIST-L.conf")
AASIST_WEIGHTS = os.path.join(PROJECT_ROOT, "models/weights/AASIST-L.pth")

def load_aasist(config_path, weight_path, device):
    with open(config_path, "r") as f:
        cfg = json.load(f)

    architecture = cfg["model_config"]["architecture"]

    # This import now works because we added PROJECT_ROOT to sys.path
    module = import_module(f"models.{architecture}")
    ModelClass = getattr(module, "Model")

    model = ModelClass(cfg["model_config"]).to(device)
    model.load_state_dict(torch.load(weight_path, map_location=device))
    model.eval()
    return model


def aasist_infer(model, wav, device):
    wav = wav.to(device)
    with torch.no_grad():
        _, out = model(wav)
        out = F.softmax(out, dim=1)
        genuine = out[0][0].item()
        spoof = out[0][1].item()
    return genuine, spoof



#  ASV (ECAPA-TDNN)


ecapa = EncoderClassifier.from_hparams(source="speechbrain/spkrec-ecapa-voxceleb")

def speaker_verify(enroll_emb_path, test_audio_path):
    enroll_emb = torch.load(enroll_emb_path).flatten().unsqueeze(0)

    signal = ecapa.load_audio(test_audio_path)
    test_emb = ecapa.encode_batch(signal.unsqueeze(0)).squeeze(0)
    test_emb = test_emb.flatten().unsqueeze(0)

    cos = F.cosine_similarity(enroll_emb, test_emb).item()
    score = (cos + 1) / 2  
    return score



#  CASCADE 


def cascade(enroll_emb_path, test_audio, aasist_model, device):

    # Step 1 — Spoof Detection
    wav = preprocess_for_aasist(test_audio)
    gen, spf = aasist_infer(aasist_model, wav, device)

    print(f"\n[AASIST] Genuine: {gen:.4f}, Spoof: {spf:.4f}")

    if spf > 0.50:
        print("\n ❌ FINAL DECISION: REJECT (Spoof detected!)")
        return

    print("\n[AASIST] Passed. Proceeding to ASV...")

    # Step 2 — Acoustic Speaker Verification
    asv_score = speaker_verify(enroll_emb_path, test_audio)

    print(f"[ASV] Similarity score: {asv_score:.4f}")

    if asv_score > 0.70:
        print("\n  FINAL DECISION: ACCEPT (Speaker Verified!)")
    else:
        print("\n  FINAL DECISION: REJECT (Speaker Mismatch)")



#  MAIN ENTRY


if __name__ == "__main__":

    if len(sys.argv) < 4:
        print("Usage: python cascade.py <enroll.pt> <test_audio.wav> <username>")
        sys.exit(1)

    enroll_emb = sys.argv[1]
    test_audio = sys.argv[2]
    username = sys.argv[3]

    device = "cuda" if torch.cuda.is_available() else "cpu"

    print("Device:", device)

    aasist_model = load_aasist(AASIST_CONFIG, AASIST_WEIGHTS, device)

    cascade(enroll_emb, test_audio, aasist_model, device)

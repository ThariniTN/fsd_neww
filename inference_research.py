import json
import warnings
from importlib import import_module

import numpy as np
import torch
from torch import Tensor
import torch.nn.functional as F
import librosa
warnings.filterwarnings("ignore", category=FutureWarning)

# ----------- Audio preprocessing -------------
def preprocess_for_aasist(path):
    import numpy as np
    import torch
    import librosa

    # Load at 16k mono
    x, sr = librosa.load(path, sr=16000, mono=True)

    # Trim silence
    x, _ = librosa.effects.trim(x, top_db=30)

    # Normalize amplitude
    x = x / (np.max(np.abs(x)) + 1e-6)

    # Target length for AASIST
    target_len = 64600  # 4.0375 seconds

    if len(x) < target_len:
        # Zero-pad at end
        x = np.pad(x, (0, target_len - len(x)), mode='constant')
    else:
        x = x[:target_len]

    # Convert to tensor
    return torch.tensor(x, dtype=torch.float32).unsqueeze(0)



# ----------- Model loading -------------------
def get_model(model_config, device, model_path):
    module = import_module("models.{}".format(model_config["architecture"]))
    _model = getattr(module, "Model")
    model = _model(model_config).to(device)
    nb_params = sum([param.view(-1).size()[0] for param in model.parameters()])
    print("no. model params:", nb_params)
    model.load_state_dict(torch.load(model_path, map_location=device))
    print("Model loaded:", model_path)
    model.eval()
    return model

# ----------- AASIST inference -------------
def aasist_infer(model, wav, device):
    """Run AASIST and return bona fide & spoof probabilities."""
    wav = wav.to(device)
    with torch.no_grad():
        _, scores = model(wav)  # scores shape: (1, 2)
    probs = F.softmax(scores, dim=1)  # Convert logits → probabilities
    cm_genuine_score = probs[0, 0].item()  # bona fide prob
    cm_spoof_score = probs[0, 1].item()    # spoof prob
    return cm_genuine_score, cm_spoof_score

# ----------- Main entry -------------
if __name__ == "__main__":
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print("Device:", device)

    # Load AASIST config
    config_path = "config/AASIST-L.conf"
    with open(config_path, "r") as f_json:
        config = json.loads(f_json.read()) 
    model_config = config["model_config"]

    # Load model
    model_path = "models/weights/AASIST-L.pth"
    model = get_model(model_config, device, model_path)

    # Input audio path
    audio_path = "D:/academia_tt/ya_audio.wav"
   
    # Use correct preprocessing
    wav = preprocess_for_aasist(audio_path)

    # Inference
    cm_genuine_score, cm_spoof_score = aasist_infer(model, wav, device)

    print(f"Genuine probability: {cm_genuine_score:.4f}")
    print(f"Spoof probability:   {cm_spoof_score:.4f}")

    # Optional label for logging
    label = 0 if cm_genuine_score > cm_spoof_score else 1
    print("Predicted Label:", label)

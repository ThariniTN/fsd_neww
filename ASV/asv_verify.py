from speechbrain.inference import EncoderClassifier
import torch
import torch.nn.functional as F
import sys

ecapa = EncoderClassifier.from_hparams(
    source="speechbrain/spkrec-ecapa-voxceleb"
)

def verify(enroll_emb_path, test_audio_path, threshold=0.7):
    """
    Verify speaker identity by comparing enrollments and test audio.
    
    Args:
        enroll_emb_path: Path to enrollment embedding (.pt file)
        test_audio_path: Path to test audio file
        threshold: Decision threshold (default: 0.7)
    
    Returns:
        Tuple of (cosine_similarity, normalized_score, match_decision)
    """
    # Load saved embedding
    enroll_emb = torch.load(enroll_emb_path).flatten().unsqueeze(0)

    # Load test audio (IMPORTANT: this must match SpeechBrain API)
    signal = ecapa.load_audio(test_audio_path)

    # Extract embedding for test audio
    test_emb = ecapa.encode_batch(signal.unsqueeze(0)).squeeze(0)
    test_emb = test_emb.flatten().unsqueeze(0)

    # Cosine similarity
    cos = F.cosine_similarity(enroll_emb, test_emb).item()
    
    # Normalize to [0, 1] range: (cos + 1) / 2
    # This maps [-1, 1] to [0, 1]
    score = (cos + 1) / 2

    # Decision: True if score > threshold
    match_decision = score > threshold

    if __name__ == "__main__":
        print("Cosine similarity:", cos)
        print("ASV score [0..1]:", score)
        print("Decision:", "MATCH" if match_decision else "NO MATCH")
    
    return cos, score, match_decision

        
if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python asv_verify.py <enroll.pt> <test_audio.wav>")
        sys.exit(1)

    verify(sys.argv[1], sys.argv[2])

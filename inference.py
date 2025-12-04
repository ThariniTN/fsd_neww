import json
import warnings
import os
import sys
from importlib import import_module

import numpy as np
import torch
from torch import Tensor
import torch.nn.functional as F
import librosa
from flask import Flask, request, jsonify
from flask_cors import CORS
from speechbrain.inference import EncoderClassifier

# Add project root to path for cascade imports
PROJECT_ROOT = os.path.dirname(os.path.abspath(__file__))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from ASV.cascade import (
    load_aasist, 
    preprocess_for_aasist, 
    aasist_infer, 
    speaker_verify,
    AASIST_CONFIG,
    AASIST_WEIGHTS
)

warnings.filterwarnings("ignore", category=FutureWarning)

app = Flask(__name__)
CORS(app)

# Initialize AASIST model globally
device = "cuda" if torch.cuda.is_available() else "cpu"
print(f"Device: {device}")

# Load AASIST model
aasist_model = load_aasist(AASIST_CONFIG, AASIST_WEIGHTS, device)
print("✓ AASIST model loaded")

# Load ECAPA for ASV
try:
    ecapa = EncoderClassifier.from_hparams(source="speechbrain/spkrec-ecapa-voxceleb")
    print("✓ ECAPA-VoxCeleb loaded for ASV")
except Exception as e:
    print(f"Warning: ECAPA loading had issues: {e}")
    ecapa = None

def find_audio_file(filename):
    """Find audio file in audios folder"""
    filepath = os.path.join('audios', filename)
    if os.path.exists(filepath):
        return filepath
    return None

def find_embedding_file(filename):
    """Find embedding file in embeddings folder"""
    filepath = os.path.join('embeddings', filename)
    if os.path.exists(filepath):
        return filepath
    return None

@app.route('/')
def home():
    return jsonify({"message": "Cascade Verification API (AASIST + ASV)"})

@app.route('/list-audio-files', methods=['GET'])
def list_audio_files():
    """List all audio files from audios folder"""
    audios_dir = 'audios'
    files = []
    
    try:
        if os.path.exists(audios_dir):
            files = [f for f in os.listdir(audios_dir) if f.endswith(('.flac', '.wav', '.mp3', '.ogg'))]
            files.sort()
    except Exception as e:
        print(f"Error listing audio files: {e}")
    
    return jsonify({'files': files, 'count': len(files)})

@app.route('/list-embeddings', methods=['GET'])
def list_embeddings():
    """List all embedding files from embeddings folder"""
    embeddings_dir = 'embeddings'
    files = []
    
    try:
        if os.path.exists(embeddings_dir):
            files = [f for f in os.listdir(embeddings_dir) if f.endswith('.pt')]
            files.sort()
    except Exception as e:
        print(f"Error listing embeddings: {e}")
    
    return jsonify({'files': files, 'count': len(files)})

@app.route('/cascade', methods=['POST'])
def cascade_verification():
    """
    Cascade verification: AASIST → ASV
    Request JSON: {
        'audio_file': 'va_audio.wav',
        'embedding_file': 'va.pt'
    }
    """
    try:
        data = request.get_json()
        
        if not data or 'audio_file' not in data or 'embedding_file' not in data:
            return jsonify({'error': 'Missing audio_file or embedding_file'}), 400
        
        audio_filename = data['audio_file']
        embedding_filename = data['embedding_file']
        
        # Find files
        audio_path = find_audio_file(audio_filename)
        embedding_path = find_embedding_file(embedding_filename)
        
        if not audio_path:
            return jsonify({'error': f'Audio file not found: {audio_filename}'}), 404
        
        if not embedding_path:
            return jsonify({'error': f'Embedding file not found: {embedding_filename}'}), 404
        
        # Step 1: AASIST Spoof Detection
        try:
            wav_tensor = preprocess_for_aasist(audio_path)
            wav_tensor = wav_tensor.to(device)
            
            genuine_score, spoof_score = aasist_infer(aasist_model, wav_tensor, device)
            
            aasist_result = {
                'genuine_score': float(genuine_score),
                'spoof_score': float(spoof_score),
                'label': 1 if genuine_score > spoof_score else 0,
                'prediction': 'Genuine' if genuine_score > spoof_score else 'Spoofed'
            }
            
            # Step 2: ASV Speaker Verification (only if genuine)
            asv_result = None
            cascade_decision = None
            
            if aasist_result['label'] == 1:  # Genuine audio
                try:
                    asv_score = speaker_verify(embedding_path, audio_path)
                    
                    asv_result = {
                        'similarity_score': float(asv_score),
                        'threshold': 0.70,
                        'match': asv_score > 0.70,
                        'decision': 'MATCH' if asv_score > 0.70 else 'NO MATCH'
                    }
                    
                    # Final cascade decision
                    if asv_score > 0.70:
                        cascade_decision = 'ACCEPT (Genuine + Speaker Verified)'
                    else:
                        cascade_decision = 'REJECT (Genuine but Speaker Mismatch)'
                        
                except Exception as e:
                    print(f"ASV Error: {e}")
                    asv_result = {'error': str(e)}
                    cascade_decision = 'ERROR (ASV failed)'
            else:
                # Spoof detected - reject immediately
                cascade_decision = 'REJECT (Spoof Detected - ASV Skipped)'
            
            # Return combined results
            result = {
                'audio_file': audio_filename,
                'embedding_file': embedding_filename,
                'aasist': aasist_result,
                'asv': asv_result,
                'cascade_decision': cascade_decision,
                'pipeline_stages': ['AASIST (Spoof Detection)', 'ASV (Speaker Verification)'] if aasist_result['label'] == 1 else ['AASIST (Spoof Detection)']
            }
            
            return jsonify(result)
            
        except Exception as e:
            return jsonify({'error': f'Cascade analysis failed: {str(e)}'}), 500
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description='Cascade Audio Verification')
    parser.add_argument('--port', type=int, default=5000, help='Port for the API server')
    
    args = parser.parse_args()
    app.run(debug=False, port=args.port)





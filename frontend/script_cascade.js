// Cascade Verification Frontend

// Load dropdowns on page load
window.addEventListener('DOMContentLoaded', () => {
    loadAudioFiles();
    loadEmbeddings();
});

// Load audio files dropdown
async function loadAudioFiles() {
    const select = document.getElementById('audioSelect');
    select.innerHTML = '<option value="">Loading audio files...</option>';
    
    try {
        const response = await fetch('http://localhost:5000/list-audio-files');
        const data = await response.json();
        
        select.innerHTML = '<option value="">Select an audio file...</option>';
        
        if (data.files && data.files.length > 0) {
            data.files.forEach(file => {
                const option = document.createElement('option');
                option.value = file;
                option.textContent = file;
                select.appendChild(option);
            });
        } else {
            select.innerHTML += '<option disabled>No audio files found</option>';
        }
    } catch (error) {
        console.error('Error loading audio files:', error);
        select.innerHTML = '<option>Error loading files</option>';
    }
}

// Load embeddings dropdown
async function loadEmbeddings() {
    const select = document.getElementById('embeddingSelect');
    select.innerHTML = '<option value="">Loading embeddings...</option>';
    
    try {
        const response = await fetch('http://localhost:5000/list-embeddings');
        const data = await response.json();
        
        select.innerHTML = '<option value="">Select enrollment speaker...</option>';
        
        if (data.files && data.files.length > 0) {
            data.files.forEach(file => {
                const option = document.createElement('option');
                option.value = file;
                // Clean filename for display (va.pt → VA Speaker)
                const displayName = file.replace('.pt', '').toUpperCase() + ' Speaker';
                option.textContent = displayName;
                select.appendChild(option);
            });
        } else {
            select.innerHTML += '<option disabled>No embeddings found</option>';
        }
    } catch (error) {
        console.error('Error loading embeddings:', error);
        select.innerHTML = '<option>Error loading embeddings</option>';
    }
}

// Run cascade verification
async function runCascadeVerification() {
    const audioFile = document.getElementById('audioSelect').value;
    const embeddingFile = document.getElementById('embeddingSelect').value;
    
    if (!audioFile) {
        showNotification('Please select an audio file', 'error');
        return;
    }
    
    if (!embeddingFile) {
        showNotification('Please select an enrollment speaker', 'error');
        return;
    }
    
    // Show loading, hide results
    document.getElementById('loading').classList.remove('hidden');
    document.getElementById('results').classList.add('hidden');
    document.getElementById('downloadBtn').classList.add('hidden');
    
    // Disable button
    document.getElementById('cascadeBtn').disabled = true;
    document.getElementById('cascadeBtn').opacity = 0.5;
    
    try {
        // Show AASIST status
        updateStatus('aasistStatus', 'Analyzing audio for spoof detection...');
        
        const response = await fetch('http://localhost:5000/cascade', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                audio_file: audioFile,
                embedding_file: embeddingFile
            })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Cascade verification failed');
        }
        
        // Wait for AASIST animation
        await sleep(2000);
        
        // Display results
        displayCascadeResults(data);
        
    } catch (error) {
        console.error('Error:', error);
        showNotification('Verification failed: ' + error.message, 'error');
        document.getElementById('loading').classList.add('hidden');
    } finally {
        document.getElementById('cascadeBtn').disabled = false;
    }
}

// Display cascade results
function displayCascadeResults(data) {
    // Hide loading
    document.getElementById('loading').classList.add('hidden');
    document.getElementById('results').classList.remove('hidden');
    
    // AASIST Results
    const aasist = data.aasist;
    displayAASignificantResults(aasist);
    
    // ASV Results (only if genuine)
    if (data.asv) {
        displayASVResults(data.asv, data.embedding_file);
    }
    
    // Final Decision
    displayFinalDecision(data.cascade_decision);
    
    // Show download button
    document.getElementById('downloadBtn').classList.remove('hidden');
}

// Display AASIST results
function displayAASignificantResults(aasist) {
    // Prediction
    const prediction = aasist.prediction;
    const genuineScore = aasist.genuine_score;
    const spoofScore = aasist.spoof_score;
    
    // Update prediction text and color
    const predElement = document.getElementById('aasistPrediction');
    predElement.textContent = prediction;
    
    if (prediction === 'Genuine') {
        predElement.className = 'font-bold text-lg text-green-600';
        document.getElementById('aasistIcon').className = 'w-12 h-12 rounded-full bg-green-500 flex items-center justify-center text-white';
    } else {
        predElement.className = 'font-bold text-lg text-red-600';
        document.getElementById('aasistIcon').className = 'w-12 h-12 rounded-full bg-red-500 flex items-center justify-center text-white';
    }
    
    // Scores
    const genuinePercent = (genuineScore * 100).toFixed(1);
    const spoofPercent = (spoofScore * 100).toFixed(1);
    
    document.getElementById('genuineScore').textContent = `${genuinePercent}%`;
    document.getElementById('spoofScore').textContent = `${spoofPercent}%`;
    
    // Progress bars
    document.getElementById('genuineBar').style.width = `${Math.max(genuinePercent, 10)}%`;
    document.getElementById('spoofBar').style.width = `${Math.max(spoofPercent, 10)}%`;
    
    // Animation
    setTimeout(() => {
        document.getElementById('genuineBar').style.transition = 'width 0.5s ease-out';
        document.getElementById('spoofBar').style.transition = 'width 0.5s ease-out';
        document.getElementById('genuineBar').style.width = `${genuinePercent}%`;
        document.getElementById('spoofBar').style.width = `${spoofPercent}%`;
    }, 100);
}

// Display ASV results
function displayASVResults(asv, enrollmentFile) {
    document.getElementById('asvContainer').classList.remove('hidden');
    
    // Enrollment name
    const displayName = enrollmentFile.replace('.pt', '').toUpperCase() + ' Speaker';
    document.getElementById('enrollmentName').textContent = `Verifying against ${displayName}`;
    
    // Decision
    const decision = asv.decision;
    const decisionElement = document.getElementById('asvDecision');
    decisionElement.textContent = decision;
    
    if (decision === 'MATCH') {
        decisionElement.className = 'font-bold text-lg text-green-600';
        document.getElementById('asvIcon').className = 'w-12 h-12 rounded-full bg-green-500 flex items-center justify-center text-white';
    } else {
        decisionElement.className = 'font-bold text-lg text-red-600';
        document.getElementById('asvIcon').className = 'w-12 h-12 rounded-full bg-red-500 flex items-center justify-center text-white';
    }
    
    // Similarity score
    const score = asv.similarity_score;
    const scorePercent = (score * 100).toFixed(2);
    
    document.getElementById('similarityScore').textContent = `${scorePercent}%`;
    document.getElementById('rawScore').textContent = score.toFixed(4);
    
    // Progress bar
    setTimeout(() => {
        document.getElementById('similarityBar').style.transition = 'width 0.5s ease-out';
        document.getElementById('similarityBar').style.width = `${Math.max(score * 100, 10)}%`;
    }, 100);
}

// Display final decision
function displayFinalDecision(decision) {
    document.getElementById('decisionContainer').classList.remove('hidden');
    
    const decisionElement = document.getElementById('decisionText');
    const reasonElement = document.getElementById('decisionReason');
    const iconElement = document.getElementById('decisionIcon');
    const containerElement = document.getElementById('decisionContainer');
    
    decisionElement.textContent = decision;
    
    if (decision.includes('ACCEPT')) {
        containerElement.className = 'hidden p-6 rounded-lg border-2 border-green-500 bg-green-50';
        iconElement.className = 'w-12 h-12 rounded-full bg-green-500 flex items-center justify-center text-white';
        reasonElement.textContent = '✓ Audio is genuine and speaker is verified';
        reasonElement.className = 'text-sm text-green-700';
    } else {
        containerElement.className = 'hidden p-6 rounded-lg border-2 border-red-500 bg-red-50';
        iconElement.className = 'w-12 h-12 rounded-full bg-red-500 flex items-center justify-center text-white';
        reasonElement.className = 'text-sm text-red-700';
        
        if (decision.includes('Spoof')) {
            reasonElement.textContent = '✗ Audio detected as spoofed';
        } else if (decision.includes('Mismatch')) {
            reasonElement.textContent = '✗ Speaker mismatch detected';
        }
    }
    
    containerElement.classList.remove('hidden');
}

// Update status messages
function updateStatus(elementId, text) {
    const element = document.getElementById(elementId);
    if (element) {
        element.textContent = text;
    }
}

// Sleep utility
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Show notification
function showNotification(message, type) {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `fixed top-4 right-4 px-6 py-3 rounded-lg text-white font-medium shadow-lg z-50 ${
        type === 'error' ? 'bg-red-500' : 'bg-green-500'
    }`;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    // Auto remove after 4 seconds
    setTimeout(() => {
        notification.remove();
    }, 4000);
}

// Reset all
function resetAll() {
    document.getElementById('loading').classList.add('hidden');
    document.getElementById('results').classList.add('hidden');
    document.getElementById('downloadBtn').classList.add('hidden');
    document.getElementById('asvContainer').classList.add('hidden');
    document.getElementById('decisionContainer').classList.add('hidden');
    
    // Reset selects
    document.getElementById('audioSelect').value = '';
    document.getElementById('embeddingSelect').value = '';
}

// Download results
function downloadResults() {
    const audioFile = document.getElementById('audioSelect').value;
    const embeddingFile = document.getElementById('embeddingSelect').value;
    
    const aasistPrediction = document.getElementById('aasistPrediction').textContent;
    const genuineScore = document.getElementById('genuineScore').textContent;
    const spoofScore = document.getElementById('spoofScore').textContent;
    
    const asvDecision = document.getElementById('asvDecision').textContent || 'N/A';
    const similarityScore = document.getElementById('similarityScore').textContent || 'N/A';
    
    const finalDecision = document.getElementById('decisionText').textContent;
    
    const timestamp = new Date().toLocaleString();
    
    const report = `AUDIO CASCADE VERIFICATION REPORT
================================
Timestamp: ${timestamp}

CONFIGURATION
- Audio File: ${audioFile}
- Enrollment Speaker: ${embeddingFile}

AASIST ANALYSIS (Spoof Detection)
- Prediction: ${aasistPrediction}
- Genuine Score: ${genuineScore}
- Spoof Score: ${spoofScore}

ASV VERIFICATION (Speaker Verification)
- Decision: ${asvDecision}
- Similarity Score: ${similarityScore}

FINAL DECISION
- Result: ${finalDecision}

================================
Generated by Audio Cascade Verification System
    `;
    
    // Download as text file
    const element = document.createElement('a');
    element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(report));
    element.setAttribute('download', `cascade_report_${Date.now()}.txt`);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
}

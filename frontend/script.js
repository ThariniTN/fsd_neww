// Professional Audio Spoofing Detection Frontend

// Load audio files when the page loads
window.addEventListener('DOMContentLoaded', () => {
    const select = document.getElementById('audioSelect');
    select.innerHTML = '<option value="">Loading audio files...</option>';
    
    // Fetch audio files from backend
    fetch('http://localhost:5000/list-files')
        .then(response => response.json())
        .then(data => {
            const files = data.files || [];
            select.innerHTML = '<option value="">Select an audio file...</option>';
            
            // Add files to dropdown
            files.forEach(file => {
                const option = document.createElement('option');
                option.value = file;
                option.textContent = file;
                select.appendChild(option);
            });
            
            console.log(`Loaded ${files.length} audio files`);
        })
        .catch(error => {
            console.error('Error loading audio files:', error);
            select.innerHTML = '<option value="">Error loading files</option>';
        });

    // Add subtle hover effect to select
    select.addEventListener('mouseenter', () => {
        select.style.borderColor = '#3b82f6';
    });

    select.addEventListener('mouseleave', () => {
        if (select !== document.activeElement) {
            select.style.borderColor = '#d1d5db';
        }
    });
});

// Analyze selected audio
async function analyzeSelectedAudio() {
    const select = document.getElementById('audioSelect');
    const selectedFile = select.value;
    
    if (!selectedFile) {
        showNotification('Please select an audio file', 'warning');
        return;
    }

    // Show loading state
    showLoadingState();

    try {
        const response = await fetch('http://localhost:5000/analyze', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                filename: selectedFile
            })
        });

        const data = await response.json();
        
        if (response.ok) {
            // Add filename to data if not present (fallback)
            if (!data.filename) {
                data.filename = selectedFile;
            }
            
            // Wait for ALL animation steps to complete before showing results
            // Total animation time: 800 + 1000 + 1500 + 700 = 4000ms
            // Add 300ms buffer for smooth transition
            const TOTAL_ANIMATION_TIME = 4300;
            
            setTimeout(() => {
                // Hide loading screen
                document.getElementById('loading').classList.add('hidden');
                // Display results
                displayResults(data);
            }, TOTAL_ANIMATION_TIME);
        } else {
            // Hide loading immediately on error
            document.getElementById('loading').classList.add('hidden');
            showNotification('Error analyzing audio: ' + (data.error || 'Unknown error'), 'error');
        }
    } catch (error) {
        // Hide loading immediately on error
        document.getElementById('loading').classList.add('hidden');
        showNotification('Error connecting to server: ' + error.message, 'error');
    }
}

// Show loading state with animated steps
function showLoadingState() {
    const loading = document.getElementById('loading');
    const result = document.getElementById('result');
    
    // Hide result and show loading
    result.classList.add('hidden');
    loading.classList.remove('hidden');
    loading.classList.add('fade-in');
    
    // Reset all steps
    for (let i = 1; i <= 4; i++) {
        const step = document.getElementById(`step${i}`);
        step.classList.remove('active', 'completed');
        step.classList.add('opacity-50');
        const status = step.querySelector('.step-status');
        status.textContent = 'Waiting...';
    }
    
    // Reset progress
    document.getElementById('progressBar').style.width = '0%';
    document.getElementById('loadingPercentage').textContent = '0%';
    
    // Start step animations
    animateAnalysisSteps();
}

// Animate analysis steps with realistic timing
function animateAnalysisSteps() {
    const steps = [
        { id: 1, name: 'Loading Audio File', duration: 800, progress: 25 },
        { id: 2, name: 'Preprocessing Audio', duration: 1000, progress: 50 },
        { id: 3, name: 'AI Model Inference', duration: 1500, progress: 85 },
        { id: 4, name: 'Generating Results', duration: 700, progress: 100 }
    ];
    
    let currentTime = 0;
    
    steps.forEach((stepInfo, index) => {
        // Activate step
        setTimeout(() => {
            const step = document.getElementById(`step${stepInfo.id}`);
            const status = step.querySelector('.step-status');
            
            // Remove opacity and add active class
            step.classList.remove('opacity-50');
            step.classList.add('active');
            status.textContent = 'Processing...';
            
            // Update progress bar
            document.getElementById('progressBar').style.width = `${stepInfo.progress}%`;
            document.getElementById('loadingPercentage').textContent = `${stepInfo.progress}%`;
            
        }, currentTime);
        
        // Complete step
        currentTime += stepInfo.duration;
        setTimeout(() => {
            const step = document.getElementById(`step${stepInfo.id}`);
            const status = step.querySelector('.step-status');
            
            // Mark as completed
            step.classList.remove('active');
            step.classList.add('completed');
            status.textContent = 'Completed ✓';
            
        }, currentTime);
    });
}

// Store current audio filename for ASV verification
let currentAudioFilename = null;

// Display results with professional styling
function displayResults(data) {
    const resultDiv = document.getElementById('result');
    const resultBox = document.getElementById('result-box');
    const prediction = document.getElementById('prediction');
    const predictionIcon = document.getElementById('prediction-icon');
    const genuineScore = document.getElementById('genuineScore');
    const spoofScore = document.getElementById('spoofScore');
    const genuineScoreBar = document.getElementById('genuineScoreBar');
    const spoofScoreBar = document.getElementById('spoofScoreBar');
    const analyzedFilename = document.getElementById('analyzed-filename');
    const confidenceBadge = document.getElementById('confidence-badge');
    const asvButtonContainer = document.getElementById('asv-button-container');

    // Store filename for ASV verification
    currentAudioFilename = data.filename;

    // Show result section
    resultDiv.classList.remove('hidden');
    resultDiv.classList.add('slide-up');

    // Display filename
    if (data.filename) {
        analyzedFilename.textContent = data.filename;
    }

    // Convert raw scores to probabilities using softmax
    // Model convention: scores[0]=Spoof, scores[1]=Genuine (bonafide)
    const scores = data.scores;
    const expScores = scores.map(score => Math.exp(score));
    const sumExpScores = expScores.reduce((sum, exp) => sum + exp, 0);
    const probabilities = expScores.map(exp => exp / sumExpScores);
    
    // Convert to percentages - swap indices to match labels
    const spoofScoreValue = (probabilities[0] * 100).toFixed(2);    // scores[0] = Spoof
    const genuineScoreValue = (probabilities[1] * 100).toFixed(2);  // scores[1] = Genuine

    // Determine confidence level based on the winning score
    const maxConfidence = Math.max(parseFloat(genuineScoreValue), parseFloat(spoofScoreValue));
    let confidenceLevel, confidenceClass;
    
    if (maxConfidence >= 95) {
        confidenceLevel = 'Very High Confidence';
        confidenceClass = 'bg-green-100 text-green-800';
    } else if (maxConfidence >= 85) {
        confidenceLevel = 'High Confidence';
        confidenceClass = 'bg-blue-100 text-blue-800';
    } else if (maxConfidence >= 70) {
        confidenceLevel = 'Moderate Confidence';
        confidenceClass = 'bg-yellow-100 text-yellow-800';
    } else {
        confidenceLevel = 'Low Confidence';
        confidenceClass = 'bg-orange-100 text-orange-800';
    }

    // Update prediction
    prediction.textContent = data.prediction;
    
    // Update confidence badge
    confidenceBadge.textContent = confidenceLevel;
    confidenceBadge.className = `mt-3 inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${confidenceClass}`;
    
    // Update prediction icon and styling
    // Model convention: label 1=Genuine (bonafide), label 0=Spoofed
    if (data.label === 1) {
        console.log('Audio is Genuine - showing ASV button');
        predictionIcon.className = 'w-12 h-12 rounded-full flex items-center justify-center prediction-icon';
        predictionIcon.style.backgroundColor = '#dcfce7';
        predictionIcon.style.color = '#059669';
        predictionIcon.innerHTML = '<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>';
        resultBox.className = 'space-y-6 result-genuine';
        
        // Show ASV button only for genuine audio
        asvButtonContainer.classList.remove('hidden');
        console.log('ASV button container classes:', asvButtonContainer.className);
    } else {
        predictionIcon.className = 'w-12 h-12 rounded-full flex items-center justify-center prediction-icon';
        predictionIcon.style.backgroundColor = '#fee2e2';
        predictionIcon.style.color = '#dc2626';
        predictionIcon.innerHTML = '<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"></path></svg>';
        resultBox.className = 'space-y-6 result-spoofed';
        
        // Hide ASV button for spoofed audio
        asvButtonContainer.classList.add('hidden');
    }

    // Update scores with both percentage and raw values
    genuineScore.textContent = `${genuineScoreValue}%`;
    spoofScore.textContent = `${spoofScoreValue}%`;

    // Update raw scores display
    document.getElementById('rawSpoofScore').textContent = scores[0].toFixed(4);    // scores[0] = Spoof
    document.getElementById('rawGenuineScore').textContent = scores[1].toFixed(4);  // scores[1] = Genuine
    
    // Calculate and display score difference (margin)
    const scoreDiff = Math.abs(scores[0] - scores[1]).toFixed(4);
    document.getElementById('scoreMargin').textContent = scoreDiff;
    
    // Display label
    document.getElementById('labelValue').textContent = data.label;
    
    // Display timestamp
    const timestamp = new Date().toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
    document.getElementById('analysisTimestamp').textContent = timestamp;

    // Animate score bars
    setTimeout(() => {
        genuineScoreBar.style.width = `${genuineScoreValue}%`;
        genuineScoreBar.classList.add('score-bar');
    }, 200);

    setTimeout(() => {
        spoofScoreBar.style.width = `${spoofScoreValue}%`;
        spoofScoreBar.classList.add('score-bar');
    }, 400);
}


// Reset analysis
function resetAnalysis() {
    const result = document.getElementById('result');
    const select = document.getElementById('audioSelect');
    
    // Hide result
    result.classList.add('hidden');
    result.classList.remove('slide-up');
    
    // Reset select
    select.value = '';
    
    // Reset score bars
    const genuineScoreBar = document.getElementById('genuineScoreBar');
    const spoofScoreBar = document.getElementById('spoofScoreBar');
    genuineScoreBar.style.width = '0%';
    spoofScoreBar.style.width = '0%';
    genuineScoreBar.classList.remove('score-bar');
    spoofScoreBar.classList.remove('score-bar');
}

// Professional notification system
function showNotification(message, type = 'info') {
    // Remove existing notifications
    const existingNotification = document.querySelector('.notification');
    if (existingNotification) {
        existingNotification.remove();
    }
    
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    
    const icons = {
        success: '<svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>',
        error: '<svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>',
        warning: '<svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"></path></svg>',
        info: '<svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>'
    };
    
    notification.innerHTML = `
        <div class="flex items-center">
            ${icons[type]}
            <span class="font-medium">${message}</span>
        </div>
    `;
    
    document.body.appendChild(notification);
    
    // Show notification
    setTimeout(() => {
        notification.classList.add('show');
    }, 100);
    
    // Auto remove after 4 seconds
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => {
            notification.remove();
        }, 300);
    }, 4000);
}

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    // Enter key to analyze
    if (e.key === 'Enter' && document.getElementById('audioSelect').value) {
        analyzeSelectedAudio();
    }
    
    // Escape key to reset
    if (e.key === 'Escape') {
        resetAnalysis();
    }
});

// Add loading state to buttons
document.addEventListener('click', (e) => {
    if (e.target.matches('button[onclick="analyzeSelectedAudio()"]')) {
        e.target.classList.add('loading');
        e.target.disabled = true;
        
        setTimeout(() => {
            e.target.classList.remove('loading');
            e.target.disabled = false;
        }, 2000);
    }
});

// Form validation
document.getElementById('audioSelect').addEventListener('change', (e) => {
    const button = document.querySelector('button[onclick="analyzeSelectedAudio()"]');
    if (e.target.value) {
        button.disabled = false;
        button.style.opacity = '1';
    } else {
        button.disabled = true;
        button.style.opacity = '0.6';
    }
});

// Initialize button state
document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('button[onclick="analyzeSelectedAudio()"]');
    button.disabled = true;
    button.style.opacity = '0.6';
});

// ASV Verification Functions
async function startASVVerification() {
    if (!currentAudioFilename) {
        showNotification('No audio file selected for verification', 'warning');
        return;
    }

    // Show ASV result container and loading state
    const asvResult = document.getElementById('asvResult');
    const asvLoading = document.getElementById('asv-loading');
    const asvDisplay = document.getElementById('asv-display');
    
    asvResult.classList.remove('hidden');
    asvLoading.classList.remove('hidden');
    asvDisplay.classList.add('hidden');
    
    // Hide AASIST result
    document.getElementById('result').classList.add('hidden');

    try {
        const response = await fetch('http://localhost:5000/verify', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                filename: currentAudioFilename,
                enrollment_path: 'embeddings/va.pt'  // Default enrollment speaker
            })
        });

        const data = await response.json();
        
        if (response.ok) {
            // Wait for loading animation then show results
            setTimeout(() => {
                asvLoading.classList.add('hidden');
                displayASVResults(data);
                asvDisplay.classList.remove('hidden');
            }, 2000);
        } else {
            asvLoading.classList.add('hidden');
            showNotification('Error during ASV verification: ' + (data.error || 'Unknown error'), 'error');
            asvResult.classList.add('hidden');
        }
    } catch (error) {
        asvLoading.classList.add('hidden');
        showNotification('Error connecting to ASV server: ' + error.message, 'error');
        asvResult.classList.add('hidden');
    }
}

function displayASVResults(data) {
    const decision = document.getElementById('asv-decision');
    const decisionIcon = document.getElementById('asv-decision-icon');
    const confidenceBadge = document.getElementById('asv-confidence-badge');
    const scoreValue = document.getElementById('asv-score-value');
    const scoreBar = document.getElementById('asv-score-bar');
    const rawScore = document.getElementById('asv-raw-score');
    const normScore = document.getElementById('asv-norm-score');
    const enrollFile = document.getElementById('asv-enroll-file');
    const timestamp = document.getElementById('asv-timestamp');

    // Extract scores
    const normalizedScore = data.normalized_score;
    const cosineScore = data.cosine_similarity;
    const isMatch = data.match;

    // Set decision text and styling
    decision.textContent = data.decision;
    
    if (isMatch) {
        // Match - Green styling
        decisionIcon.className = 'w-12 h-12 rounded-full flex items-center justify-center';
        decisionIcon.style.backgroundColor = '#dcfce7';
        decisionIcon.style.color = '#059669';
        decisionIcon.innerHTML = '<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>';
        decision.className = 'text-2xl font-bold text-green-700';
        confidenceBadge.className = 'mt-3 inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800';
        confidenceBadge.textContent = 'Speaker Match';
    } else {
        // No Match - Red styling
        decisionIcon.className = 'w-12 h-12 rounded-full flex items-center justify-center';
        decisionIcon.style.backgroundColor = '#fee2e2';
        decisionIcon.style.color = '#dc2626';
        decisionIcon.innerHTML = '<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"></path></svg>';
        decision.className = 'text-2xl font-bold text-red-700';
        confidenceBadge.className = 'mt-3 inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800';
        confidenceBadge.textContent = 'Different Speaker';
    }

    // Update score display
    scoreValue.textContent = `${(normalizedScore * 100).toFixed(2)}%`;
    
    // Animate score bar
    setTimeout(() => {
        scoreBar.style.width = `${normalizedScore * 100}%`;
    }, 200);

    // Update technical details
    rawScore.textContent = cosineScore.toFixed(4);
    normScore.textContent = normalizedScore.toFixed(4);
    enrollFile.textContent = data.enrollment_file;
    
    // Display timestamp
    const ts = new Date().toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
    timestamp.textContent = ts;
}

function resetASVVerification() {
    // Hide ASV result and show AASIST result
    document.getElementById('asvResult').classList.add('hidden');
    document.getElementById('result').classList.remove('hidden');
    
    // Reset ASV display
    document.getElementById('asv-display').classList.add('hidden');
    document.getElementById('asv-loading').classList.remove('hidden');
    document.getElementById('asv-score-bar').style.width = '0%';
}
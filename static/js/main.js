// State Management
let releaseNotesData = [];
let currentFilterType = 'all';
let currentSearchQuery = '';
let activeTweetData = null;

// DOM Elements
const loadingState = document.getElementById('loading-state');
const errorState = document.getElementById('error-state');
const errorMessage = document.getElementById('error-message');
const emptyState = document.getElementById('empty-state');
const timelineContainer = document.getElementById('timeline-container');
const syncStatus = document.getElementById('sync-status');
const btnRefresh = document.getElementById('btn-refresh');
const refreshIcon = document.getElementById('refresh-icon');
const btnRetry = document.getElementById('btn-retry');
const searchInput = document.getElementById('search-input');
const btnClearSearch = document.getElementById('btn-clear-search');
const btnResetFilters = document.getElementById('btn-reset-filters');
const filterPills = document.querySelectorAll('.filter-pills .pill');

// Counts
const countAll = document.getElementById('count-all');
const countFeature = document.getElementById('count-feature');
const countIssue = document.getElementById('count-issue');
const countDeprecation = document.getElementById('count-deprecation');
const countGeneral = document.getElementById('count-general');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const tweetText = document.getElementById('tweet-text');
const tweetWarning = document.getElementById('tweet-warning');
const warningMessage = document.getElementById('warning-message');
const charCount = document.getElementById('char-count');
const progressCircle = document.getElementById('progress-circle');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnTweetSubmit = document.getElementById('btn-tweet-submit');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    btnRefresh.addEventListener('click', () => fetchReleaseNotes(true));
    btnRetry.addEventListener('click', () => fetchReleaseNotes(true));
    
    // Search input handlers
    searchInput.addEventListener('input', (e) => {
        currentSearchQuery = e.target.value.toLowerCase().trim();
        btnClearSearch.style.display = currentSearchQuery ? 'block' : 'none';
        renderFeed();
    });
    
    btnClearSearch.addEventListener('click', () => {
        searchInput.value = '';
        currentSearchQuery = '';
        btnClearSearch.style.display = 'none';
        renderFeed();
        searchInput.focus();
    });
    
    // Filter pills
    filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            filterPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            currentFilterType = pill.getAttribute('data-type');
            renderFeed();
        });
    });
    
    // Reset buttons
    btnResetFilters.addEventListener('click', resetAllFilters);
    
    // Modal actions
    btnCloseModal.addEventListener('click', closeTweetModal);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) closeTweetModal();
    });
    
    tweetText.addEventListener('input', handleTweetInput);
    
    btnTweetSubmit.addEventListener('click', () => {
        const text = tweetText.value;
        const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(url, '_blank');
        closeTweetModal();
    });
}

// Reset Search & Filters
function resetAllFilters() {
    searchInput.value = '';
    currentSearchQuery = '';
    btnClearSearch.style.display = 'none';
    
    filterPills.forEach(p => p.classList.remove('active'));
    document.querySelector('.filter-pills [data-type="all"]').classList.add('active');
    currentFilterType = 'all';
    
    renderFeed();
}

// Fetch Data from API
async function fetchReleaseNotes(forceRefresh = false) {
    showLoading();
    refreshIcon.classList.add('spinning');
    btnRefresh.disabled = true;
    
    const url = forceRefresh ? '/api/release-notes?refresh=true' : '/api/release-notes';
    
    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.error) {
            throw new Error(data.error);
        }
        
        releaseNotesData = data.entries || [];
        
        // Format last updated timestamp
        if (data.last_updated) {
            const date = new Date(data.last_updated);
            syncStatus.textContent = `Synced: ${date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
        }
        
        updateStats();
        renderFeed();
        
    } catch (e) {
        console.error('Fetch error:', e);
        showError(e.message);
    } finally {
        refreshIcon.classList.remove('spinning');
        btnRefresh.disabled = false;
    }
}

// Show states
function showLoading() {
    loadingState.style.display = 'flex';
    errorState.style.display = 'none';
    emptyState.style.display = 'none';
    timelineContainer.style.display = 'none';
}

function showError(msg) {
    errorMessage.textContent = msg || 'Failed to connect to backend server.';
    loadingState.style.display = 'none';
    errorState.style.display = 'flex';
    emptyState.style.display = 'none';
    timelineContainer.style.display = 'none';
}

// Calculate Stats and Display Counts
function updateStats() {
    let totals = {
        all: 0,
        Feature: 0,
        Issue: 0,
        Deprecation: 0,
        General: 0
    };
    
    releaseNotesData.forEach(entry => {
        entry.updates.forEach(update => {
            totals.all++;
            const type = update.type || 'General';
            if (totals.hasOwnProperty(type)) {
                totals[type]++;
            } else {
                totals.General++;
            }
        });
    });
    
    countAll.textContent = totals.all;
    countFeature.textContent = totals.Feature;
    countIssue.textContent = totals.Issue;
    countDeprecation.textContent = totals.Deprecation;
    countGeneral.textContent = totals.General;
}

// Render release notes to feed
function renderFeed() {
    timelineContainer.innerHTML = '';
    let matchCount = 0;
    
    releaseNotesData.forEach(entry => {
        // Filter sub-updates
        const filteredUpdates = entry.updates.filter(update => {
            const typeMatch = currentFilterType === 'all' || update.type === currentFilterType;
            
            // Search match in body or type or date
            const textContent = stripHtml(update.description).toLowerCase();
            const typeText = (update.type || '').toLowerCase();
            const dateText = entry.date.toLowerCase();
            const searchMatch = !currentSearchQuery || 
                                textContent.includes(currentSearchQuery) || 
                                typeText.includes(currentSearchQuery) ||
                                dateText.includes(currentSearchQuery);
            
            return typeMatch && searchMatch;
        });
        
        if (filteredUpdates.length > 0) {
            matchCount += filteredUpdates.length;
            
            // Create group for this date
            const dateGroup = document.createElement('div');
            dateGroup.className = 'date-group';
            
            // Header
            const dateHeader = document.createElement('div');
            dateHeader.className = 'date-header';
            dateHeader.innerHTML = `
                <div class="date-title">
                    <i class="fa-regular fa-calendar-days"></i>
                    <span>${entry.date}</span>
                </div>
            `;
            dateGroup.appendChild(dateHeader);
            
            // List of cards
            const list = document.createElement('div');
            list.className = 'updates-list';
            
            filteredUpdates.forEach(update => {
                const card = document.createElement('div');
                card.className = 'update-card';
                
                const typeClass = (update.type || 'General').toLowerCase();
                const displayType = update.type || 'General';
                
                card.innerHTML = `
                    <div class="card-header">
                        <span class="update-badge ${typeClass}">${displayType}</span>
                        <div class="card-actions-top">
                            <a href="${entry.link}" target="_blank" class="btn-card-link" title="Open official release notes page">
                                <i class="fa-solid fa-arrow-up-right-from-square"></i>
                            </a>
                        </div>
                    </div>
                    <div class="card-content">
                        ${update.description}
                    </div>
                    <div class="card-footer">
                        <button class="btn-tweet-card">
                            <i class="fa-brands fa-x-twitter"></i>
                            <span>Share Update</span>
                        </button>
                    </div>
                `;
                
                // Add event listener to tweet button
                const btnTweet = card.querySelector('.btn-tweet-card');
                btnTweet.addEventListener('click', () => {
                    openTweetComposer(entry.date, displayType, update.description, entry.link);
                });
                
                list.appendChild(card);
            });
            
            dateGroup.appendChild(list);
            timelineContainer.appendChild(dateGroup);
        }
    });
    
    loadingState.style.display = 'none';
    errorState.style.display = 'none';
    
    if (matchCount === 0) {
        emptyState.style.display = 'flex';
        timelineContainer.style.display = 'none';
    } else {
        emptyState.style.display = 'none';
        timelineContainer.style.display = 'block';
    }
}

// Utility: Strip HTML
function stripHtml(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return doc.body.textContent || "";
}

// Setup Tweet Composer Modal
function openTweetComposer(date, type, descriptionHtml, link) {
    const plainDescription = stripHtml(descriptionHtml)
        .replace(/\s+/g, ' ')
        .trim();
        
    // Build initial tweet text
    // Format: 📢 Google BigQuery Release (June 15, 2026) - Feature: Use Gemini Cloud Assist... Details: <link>
    const header = `📢 BigQuery [${type}] (${date}): `;
    const footer = `\n\nDetails: ${link}`;
    
    // Total character count allowed is 280
    const overhead = header.length + footer.length;
    const availableSpace = 280 - overhead;
    
    let draftText = plainDescription;
    if (plainDescription.length > availableSpace) {
        // Truncate and add ellipsis
        draftText = plainDescription.substring(0, availableSpace - 3) + '...';
    }
    
    const initialTweet = `${header}${draftText}${footer}`;
    
    tweetText.value = initialTweet;
    activeTweetData = { date, type, plainDescription, link, header, footer };
    
    updateTweetProgress();
    
    // Open Modal
    tweetModal.style.display = 'flex';
    // Small timeout for CSS transition
    setTimeout(() => {
        tweetModal.classList.add('open');
        tweetText.focus();
        tweetText.setSelectionRange(header.length, header.length + draftText.length); // highlight the description part
    }, 10);
}

function closeTweetModal() {
    tweetModal.classList.remove('open');
    setTimeout(() => {
        tweetModal.style.display = 'none';
        activeTweetData = null;
    }, 300);
}

// Handle real-time tweet validation
function handleTweetInput() {
    updateTweetProgress();
}

function updateTweetProgress() {
    const text = tweetText.value;
    const len = text.length;
    const limit = 280;
    const remaining = limit - len;
    
    charCount.textContent = remaining;
    
    // Progress Ring calculations
    const radius = 14;
    const circumference = 2 * Math.PI * radius; // 87.964
    
    // Percentage filled
    const percentage = Math.min(len, limit) / limit;
    const offset = circumference - (percentage * circumference);
    progressCircle.style.strokeDashoffset = offset;
    
    // Theme colors & warning triggers
    if (remaining < 0) {
        progressCircle.style.stroke = '#ef4444'; // Red
        charCount.style.color = '#ef4444';
        tweetWarning.style.display = 'flex';
        warningMessage.textContent = `Exceeds X limit by ${Math.abs(remaining)} character(s).`;
        btnTweetSubmit.disabled = true;
    } else if (remaining <= 20) {
        progressCircle.style.stroke = '#f59e0b'; // Amber
        charCount.style.color = '#f59e0b';
        tweetWarning.style.display = 'none';
        btnTweetSubmit.disabled = false;
    } else {
        progressCircle.style.stroke = '#1d9bf0'; // Twitter Blue
        charCount.style.color = 'var(--text-muted)';
        tweetWarning.style.display = 'none';
        btnTweetSubmit.disabled = false;
    }
}

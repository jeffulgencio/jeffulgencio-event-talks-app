document.addEventListener('DOMContentLoaded', () => {
    // State Variables
    let allReleases = [];
    let activeFilter = 'all';
    let searchQuery = '';
    let sortOrder = 'desc'; // 'desc' = newest first, 'asc' = oldest first
    let selectedUpdate = null;

    // Elements
    const feedContainer = document.getElementById('feed-container');
    const loadingSpinner = document.getElementById('loading-spinner');
    const errorState = document.getElementById('error-state');
    const errorMessage = document.getElementById('error-message');
    const emptyState = document.getElementById('empty-state');
    
    const refreshBtn = document.getElementById('refresh-btn');
    const retryBtn = document.getElementById('retry-btn');
    const refreshIcon = document.getElementById('refresh-icon');
    const lastUpdatedText = document.getElementById('last-updated-text');
    
    // Stats Elements
    const statTotal = document.getElementById('stat-total');
    const statFeatures = document.getElementById('stat-features');
    const statChanges = document.getElementById('stat-changes');
    const statDeprecations = document.getElementById('stat-deprecations');
    const statCards = document.querySelectorAll('.stat-card');

    // Filter Controls
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search');
    const typeFilter = document.getElementById('type-filter');
    const sortFilter = document.getElementById('sort-filter');

    // Tweet Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const closeModalBtn = document.getElementById('close-modal');
    const modalCancelBtn = document.getElementById('modal-cancel-btn');
    const modalTweetBtn = document.getElementById('modal-tweet-btn');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCounter = document.getElementById('char-counter');
    const modalPreviewText = document.getElementById('modal-preview-text');

    // Toast
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toast-message');

    // Init
    fetchReleases();

    // Event Listeners
    refreshBtn.addEventListener('click', () => fetchReleases(true));
    retryBtn.addEventListener('click', () => fetchReleases(true));
    
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        clearSearchBtn.style.display = searchQuery ? 'block' : 'none';
        applyFilters();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        applyFilters();
    });

    typeFilter.addEventListener('change', (e) => {
        activeFilter = e.target.value;
        updateStatCardHighlight(activeFilter);
        applyFilters();
    });

    sortFilter.addEventListener('change', (e) => {
        sortOrder = e.target.value;
        applyFilters();
    });

    // Stat cards trigger filter action
    statCards.forEach(card => {
        card.addEventListener('click', () => {
            const filterType = card.getAttribute('data-filter');
            activeFilter = filterType;
            typeFilter.value = filterType;
            updateStatCardHighlight(filterType);
            applyFilters();
        });
    });

    // Modal Events
    closeModalBtn.addEventListener('click', closeTweetModal);
    modalCancelBtn.addEventListener('click', closeTweetModal);
    tweetTextarea.addEventListener('input', updateCharCounter);
    modalTweetBtn.addEventListener('click', handleTweetSubmit);

    // Fetch releases from API
    async function fetchReleases(forceRefresh = false) {
        setLoadingState(true);
        refreshIcon.classList.add('rotating');
        refreshBtn.disabled = true;

        const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const result = await response.json();
            
            if (result.success) {
                allReleases = result.data;
                lastUpdatedText.textContent = `Updated: ${result.last_updated}`;
                
                calculateStats();
                applyFilters();
                
                if (forceRefresh) {
                    showToast('Feed refreshed successfully');
                }
            } else {
                throw new Error(result.error || 'Failed to fetch release notes');
            }
        } catch (error) {
            console.error('Error fetching release notes:', error);
            showErrorState(error.message);
        } finally {
            setLoadingState(false);
            refreshIcon.classList.remove('rotating');
            refreshBtn.disabled = false;
        }
    }

    function setLoadingState(isLoading) {
        if (isLoading) {
            loadingSpinner.style.display = 'flex';
            feedContainer.style.display = 'none';
            errorState.style.display = 'none';
            emptyState.style.display = 'none';
        } else {
            loadingSpinner.style.display = 'none';
        }
    }

    function showErrorState(msg) {
        loadingSpinner.style.display = 'none';
        feedContainer.style.display = 'none';
        emptyState.style.display = 'none';
        errorState.style.display = 'flex';
        errorMessage.textContent = msg;
    }

    // Stats Calculation
    function calculateStats() {
        let total = 0;
        let features = 0;
        let changes = 0;
        let deprecations = 0;

        allReleases.forEach(entry => {
            entry.updates.forEach(up => {
                total++;
                const type = up.type.toLowerCase();
                if (type.includes('feature')) {
                    features++;
                } else if (type.includes('deprecat')) {
                    deprecations++;
                } else {
                    changes++;
                }
            });
        });

        statTotal.textContent = total;
        statFeatures.textContent = features;
        statChanges.textContent = changes;
        statDeprecations.textContent = deprecations;
    }

    function updateStatCardHighlight(filter) {
        statCards.forEach(card => {
            if (card.getAttribute('data-filter') === filter) {
                card.style.borderColor = 'var(--primary)';
                card.style.backgroundColor = 'var(--card-hover-bg)';
            } else {
                card.style.borderColor = '';
                card.style.backgroundColor = '';
            }
        });
    }

    // Apply Filter & Search & Sort logic
    function applyFilters() {
        let filteredData = [];

        // Clone and filter structure
        allReleases.forEach(entry => {
            const entryCopy = { ...entry, updates: [] };
            
            entry.updates.forEach(update => {
                // Type Filter Check
                const upType = update.type.toLowerCase();
                let typeMatches = false;
                
                if (activeFilter === 'all') {
                    typeMatches = true;
                } else if (activeFilter === 'feature' && upType.includes('feature')) {
                    typeMatches = true;
                } else if (activeFilter === 'deprecated' && upType.includes('deprecat')) {
                    typeMatches = true;
                } else if (activeFilter === 'changed' && !upType.includes('feature') && !upType.includes('deprecat')) {
                    typeMatches = true;
                }

                // Search Query Check
                const queryMatches = !searchQuery || 
                                     update.text.toLowerCase().includes(searchQuery) || 
                                     update.type.toLowerCase().includes(searchQuery) ||
                                     entry.date.toLowerCase().includes(searchQuery);

                if (typeMatches && queryMatches) {
                    entryCopy.updates.push(update);
                }
            });

            if (entryCopy.updates.length > 0) {
                filteredData.push(entryCopy);
            }
        });

        // Sorting (Dates are typically in sequence already, but let's sort properly by date strings)
        // Since Google feeds titles are like "June 17, 2026", standard sorting is easier with standard timestamp parsing
        filteredData.sort((a, b) => {
            const dateA = new Date(a.updated || a.date);
            const dateB = new Date(b.updated || b.date);
            return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
        });

        renderFeed(filteredData);
    }

    // Render feed items on screen
    function renderFeed(data) {
        feedContainer.innerHTML = '';
        
        if (data.length === 0) {
            emptyState.style.display = 'flex';
            feedContainer.style.display = 'none';
            return;
        }

        emptyState.style.display = 'none';
        feedContainer.style.display = 'flex';

        data.forEach(entry => {
            const groupEl = document.createElement('article');
            groupEl.className = 'release-group';

            // Safe alternative link
            const docLink = entry.link || 'https://cloud.google.com/bigquery/docs/release-notes';

            groupEl.innerHTML = `
                <div class="release-header">
                    <div class="release-date-wrapper">
                        <i class="fa-regular fa-calendar-days"></i>
                        <h2 class="release-date">${entry.date}</h2>
                    </div>
                    <a href="${docLink}" target="_blank" class="release-link" title="Open official release notes page">
                        <span>Official Docs</span>
                        <i class="fa-solid fa-arrow-up-right-from-square"></i>
                    </a>
                </div>
                <div class="release-items"></div>
            `;

            const itemsContainer = groupEl.querySelector('.release-items');

            entry.updates.forEach(update => {
                const itemEl = document.createElement('div');
                itemEl.className = 'update-item';
                
                // Get Badge CSS Type
                const badgeClass = getBadgeClass(update.type);

                itemEl.innerHTML = `
                    <div class="update-meta">
                        <span class="badge ${badgeClass}">${update.type}</span>
                    </div>
                    <div class="update-content">
                        ${update.html}
                    </div>
                    <div class="update-actions">
                        <button class="btn btn-twitter btn-sm tweet-btn" data-id="${update.id}">
                            <i class="fa-brands fa-x-twitter"></i>
                            <span>Tweet Update</span>
                        </button>
                    </div>
                `;

                // Add tweet listener
                const tweetButton = itemEl.querySelector('.tweet-btn');
                tweetButton.addEventListener('click', () => {
                    openTweetComposer(entry, update);
                });

                itemsContainer.appendChild(itemEl);
            });

            feedContainer.appendChild(groupEl);
        });
    }

    function getBadgeClass(type) {
        const t = type.toLowerCase();
        if (t.includes('feature')) return 'badge-feature';
        if (t.includes('beta')) return 'badge-beta';
        if (t.includes('change')) return 'badge-changed';
        if (t.includes('deprecat')) return 'badge-deprecated';
        return 'badge-general';
    }

    // Tweet Composer Handlers
    function openTweetComposer(entry, update) {
        selectedUpdate = { entry, update };
        
        // Generate draft text
        const typeLabel = update.type.toUpperCase();
        const dateStr = entry.date;
        const mainText = update.text;
        const link = entry.link || 'https://cloud.google.com/bigquery/docs/release-notes';
        
        // Draft format: 
        // BigQuery Update [FEATURE] (June 17, 2026): Autonomous embedding generation is now available... #BigQuery #GoogleCloud
        let header = `BigQuery [${typeLabel}] (${dateStr}): `;
        let hashtags = `\n\n#BigQuery #GoogleCloud`;
        let linkPart = `\n🔗 ${link}`;
        
        // Calculate maximum space left for the description text
        // Twitter limit is 280. We need to budget: 280 - header.length - hashtags.length - linkPart.length
        // NOTE: Twitter counts URLs as 23 characters regardless of length, but in textarea we can just fit it nicely
        const twitterUrlLength = 23;
        const nonTextLength = header.length + hashtags.length + 3 + twitterUrlLength; // 3 for emoji + space
        const allowedDescLength = 280 - nonTextLength;
        
        let descExcerpt = mainText;
        if (descExcerpt.length > allowedDescLength) {
            descExcerpt = descExcerpt.substring(0, allowedDescLength - 3) + '...';
        }
        
        const initialTweetText = `${header}${descExcerpt}${linkPart}${hashtags}`;
        
        // Populate modal
        modalPreviewText.textContent = mainText;
        tweetTextarea.value = initialTweetText;
        updateCharCounter();
        
        // Show Modal
        tweetModal.classList.add('active');
    }

    function closeTweetModal() {
        tweetModal.classList.remove('active');
        selectedUpdate = null;
    }

    function updateCharCounter() {
        const text = tweetTextarea.value;
        
        // Calculate character count accurately mimicking Twitter URL parsing
        // Twitter replaces links with 23 chars for the sake of counting.
        let calculatedLength = text.length;
        
        // Simple URL regex to match links in the text
        const urlRegex = /https?:\/\/[^\s]+/g;
        const urls = text.match(urlRegex) || [];
        
        urls.forEach(url => {
            calculatedLength = calculatedLength - url.length + 23;
        });

        charCounter.textContent = `${calculatedLength} / 280`;

        // Style based on limits
        charCounter.className = 'char-counter';
        if (calculatedLength > 280) {
            charCounter.classList.add('danger');
            modalTweetBtn.disabled = true;
        } else {
            modalTweetBtn.disabled = false;
            if (calculatedLength > 250) {
                charCounter.classList.add('warning');
            }
        }
    }

    function handleTweetSubmit() {
        if (!tweetTextarea.value.trim()) return;
        
        const tweetText = tweetTextarea.value;
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
        
        window.open(twitterIntentUrl, '_blank', 'width=550,height=420');
        closeTweetModal();
        showToast('Opened Tweet Intent');
    }

    // Toast Messages
    function showToast(msg) {
        toastMessage.textContent = msg;
        toast.classList.add('active');
        setTimeout(() => {
            toast.classList.remove('active');
        }, 3000);
    }
});

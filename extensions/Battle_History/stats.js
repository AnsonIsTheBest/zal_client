let battles = [];
let initialized = false;
let chart = null;
let lastPlayedFormat = null;
let currentPage = 1;
let currentFormat = null; // Add this to track current format
let currentUsername = null;
const rowsPerPage = 10;
let settingsMenuVisible = false;
let isLoading = true;

// Add this variable at the top with other global variables
let currentTimeframe = 'all-time'; // Default to all-time

// Add at the top of the file with the other globals
let initializationInProgress = false;

// Helper function to check if a format should be treated like a Random battle
function isRandomLikeFormat(format) {
    return format.includes('Random') || 
           format.includes('[Gen 1] OU') ||
           format.includes('[Gen 2] OU') ||
           format.includes('[Gen 3] OU') ||
           format.includes('[Gen 4] OU');
}

// Add chart type definitions
const chartTypes = {
    rating: {
        label: 'Rating',
        color: 'rgb(75, 192, 192)',
        getData: (battles) => {
            // Filter out battles with invalid ratings and return corresponding data
            const validBattles = battles.filter(battle => battle.userrating_new !== 'N/A');
            return validBattles.map(battle => battle.userrating_new);
        }
    },
    winrate: {
        label: 'Win Rate',
        color: 'rgb(153, 102, 255)',
        getData: (battles) => {
            let wins = 0;
            // Calculate win rate for all battles, but only return data from 5th battle onwards
            return battles.slice(4).map((_, index) => {
                // Count wins up to current battle (including first 4)
                wins = battles.slice(0, index + 5).reduce((total, battle) => 
                    total + (parseInt(battle.ratingdiff) > 0 ? 1 : 0), 0);
                return (wins / (index + 5)) * 100;
            });
        }
    }
};

// Function to fetch battles from the background script
function fetchBattles() {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({action: 'fetchBattles'}, (response) => {
            if (response.success) {
                resolve(response.battles);
            } else {
                reject(new Error(response.error));
            }
        });
    });
}

function parseTimestamp(timestamp) {
    const userLocale = navigator.language;

    // Grouped parsing logic based on date format patterns
    const formatGroups = {
        // Day.Month.Year (e.g., 12.01.2025, 15:47)
        'DMY_DOTS': (timestamp) => {
            const [datePart, timePart] = timestamp.split(/[, ]+/);
            const [day, month, year] = datePart.split('.');
            const [hour, minute] = timePart.split(':');
            return new Date(year, month - 1, day, hour, minute);
        },

        // Month/Day/Year (e.g., 01/12/2025, 15:47) - US format
        'MDY_SLASHES': (timestamp) => {
            const [datePart, timePart] = timestamp.split(', ');
            const [month, day, year] = datePart.split('/');
            const [hour, minute] = timePart.split(':');
            return new Date(year, month - 1, day, hour, minute);
        },

        // Day/Month/Year (e.g., 12/01/2025, 15:47) - UK and others
        'DMY_SLASHES': (timestamp) => {
            const [datePart, timePart] = timestamp.split(/[, ]+/);
            const [day, month, year] = datePart.split('/');
            const [hour, minute] = timePart.split(':');
            return new Date(year, month - 1, day, hour, minute);
        },

        // Year-Month-Day (e.g., 2025-01-12, 15:47) - ISO-like format
        'YMD_DASHES': (timestamp) => {
            const [datePart, timePart] = timestamp.split(/[, ]+/);
            const [year, month, day] = datePart.split('-');
            const [hour, minute] = timePart.split(':');
            return new Date(year, month - 1, day, hour, minute);
        },

        // Year/Month/Day (e.g., 2025/01/12, 15:47)
        'YMD_SLASHES': (timestamp) => {
            const [datePart, timePart] = timestamp.split(/[, ]+/);
            const [year, month, day] = datePart.split('/');
            const [hour, minute] = timePart.split(':');
            return new Date(year, month - 1, day, hour, minute);
        },

        // Day-Month-Year (e.g., 12-01-2025, 15:47)
        'DMY_DASHES': (timestamp) => {
            const [datePart, timePart] = timestamp.split(/[, ]+/);
            const [day, month, year] = datePart.split('-');
            const [hour, minute] = timePart.split(':');
            return new Date(year, month - 1, day, hour, minute);
        }
    };

    // Map language codes to their corresponding format group
    const languageFormatMap = {
        'de': 'DMY_DOTS',
        'ru': 'DMY_DOTS',
        'hu': 'DMY_DOTS',
        'it': 'DMY_DOTS',
        'nb': 'DMY_DOTS',
        'is': 'DMY_DOTS',
        'he': 'DMY_DOTS',
        'pl': 'DMY_DOTS',
        'ro': 'DMY_DOTS',
        'uk': 'DMY_DOTS',
        'yo': 'DMY_DOTS',
        'zu': 'DMY_DOTS',
        'mi': 'DMY_DOTS',
        'haw': 'DMY_DOTS',
        'gd': 'DMY_DOTS',
        'fr': 'DMY_SLASHES',
        'tr': 'DMY_DOTS',
        
        'en': 'MDY_SLASHES', // Changed from DMY_SLASHES to MDY_SLASHES to match en-US format
        'tl': 'MDY_SLASHES',
        
        'es': 'DMY_SLASHES',
        'pt': 'DMY_SLASHES',
        'hi': 'DMY_SLASHES',
        'ta': 'DMY_SLASHES',
        'nl': 'DMY_SLASHES',
        'el': 'DMY_SLASHES',
        'ms': 'DMY_SLASHES',
        'id': 'DMY_SLASHES',
        'sw': 'DMY_SLASHES',
        'am': 'DMY_SLASHES',
        
        'sv': 'YMD_DASHES',
        'af': 'YMD_DASHES',
        
        'zh': 'YMD_SLASHES',
        'ja': 'YMD_SLASHES',
        
        'te': 'DMY_DASHES'
    };

    // Map locales to their corresponding format group
    const localeFormatMap = {
        // DMY with dots
        'de-DE': 'DMY_DOTS',
        'de-AT': 'DMY_DOTS',
        'de-CH': 'DMY_DOTS',
        'de-LU': 'DMY_DOTS',
        'ru-RU': 'DMY_DOTS',
        'ru-UA': 'DMY_DOTS',
        'ru-KZ': 'DMY_DOTS',
        'hu-HU': 'DMY_DOTS',
        'it-CH': 'DMY_DOTS',
        'nb-NO': 'DMY_DOTS',
        'is-IS': 'DMY_DOTS',
        'he-IL': 'DMY_DOTS',
        'pl-PL': 'DMY_DOTS',
        'ro-RO': 'DMY_DOTS',
        'uk-UA': 'DMY_DOTS',
        'yo-NG': 'DMY_DOTS',
        'zu-ZA': 'DMY_DOTS',
        'mi-NZ': 'DMY_DOTS',
        'haw-US': 'DMY_DOTS',
        'gd-GB': 'DMY_DOTS',
        'fr-CH': 'DMY_DOTS',
        'tr-TR': 'DMY_DOTS',

        // MDY with slashes
        'en-US': 'MDY_SLASHES',
        'tl-PH': 'MDY_SLASHES',

        // DMY with slashes
        'en-GB': 'DMY_SLASHES',
        'fr-FR': 'DMY_SLASHES',
        'es-ES': 'DMY_SLASHES',
        'it-IT': 'DMY_SLASHES',
        'pt-PT': 'DMY_SLASHES',
        'en-AU': 'DMY_SLASHES',
        'en-IN': 'DMY_SLASHES',
        'en-SG': 'DMY_SLASHES',
        'en-NZ': 'DMY_SLASHES',
        'en-IE': 'DMY_SLASHES',
        'es-MX': 'DMY_SLASHES',
        'es-AR': 'DMY_SLASHES',
        'es-CO': 'DMY_SLASHES',
        'es-PE': 'DMY_SLASHES',
        'es-VE': 'DMY_SLASHES',
        'es-US': 'DMY_SLASHES',
        'fr-BE': 'DMY_SLASHES',
        'fr-LU': 'DMY_SLASHES',
        'pt-BR': 'DMY_SLASHES',
        'zh-HK': 'DMY_SLASHES',
        'hi-IN': 'DMY_SLASHES',
        'ta-IN': 'DMY_SLASHES',
        'nl-BE': 'DMY_SLASHES',
        'el-GR': 'DMY_SLASHES',
        'ms-MY': 'DMY_SLASHES',
        'id-ID': 'DMY_SLASHES',
        'sw-KE': 'DMY_SLASHES',
        'am-ET': 'DMY_SLASHES',

        // YMD with dashes
        'en-CA': 'YMD_DASHES',
        'fr-CA': 'YMD_DASHES',
        'sv-SE': 'YMD_DASHES',
        'af-ZA': 'YMD_DASHES',

        // YMD with slashes
        'en-ZA': 'YMD_SLASHES',
        'zh-CN': 'YMD_SLASHES',
        'zh-TW': 'YMD_SLASHES',
        'ja-JP': 'YMD_SLASHES',

        // DMY with dashes
        'nl-NL': 'DMY_DASHES',
        'es-CL': 'DMY_DASHES',
        'te-IN': 'DMY_DASHES'
    };

    // Special cases for specific locales that differ from their language default
    const specialCases = {
        'en-US': 'MDY_SLASHES',
        'en-CA': 'YMD_DASHES',
        'en-ZA': 'YMD_SLASHES'
    };

    // First check if we have a direct match in the locale map
    let formatKey = localeFormatMap[userLocale];
    
    // If no direct match, check if it's a special case
    if (!formatKey && specialCases[userLocale]) {
        formatKey = specialCases[userLocale];
    }
    
    // If still no match, try to match just the language part
    if (!formatKey) {
        const languageCode = userLocale.split('-')[0];
        formatKey = languageFormatMap[languageCode];
    }
    
    // Default to US format if all else fails
    formatKey = formatKey || 'MDY_SLASHES';
    
    const parser = formatGroups[formatKey];
    
    try {
        return parser(timestamp);
    } catch (error) {
        console.error(`Error parsing timestamp "${timestamp}" with format ${formatKey}:`, error);
        // Fallback to a simple date parsing as last resort
        return new Date(timestamp);
    }
}

// Function to sort battles
function sortBattles(battles) {
    return battles.sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp));
}

// Add this function to check if enough battles are available
function hasEnoughBattles(battles, minBattles = 5) {
    return battles && battles.length >= minBattles;
}

// Function to create the chart
function createChart(battles, format, type = 'rating') {
    if (chart) {
        chart.destroy();
    }

    // If win rate is selected but not enough battles
    if (type === 'winrate' && !hasEnoughBattles(battles)) {
        // Create notice overlay
        const chartContainer = document.getElementById('chartContainer');
        let notice = chartContainer.querySelector('.not-enough-battles');
        
        if (!notice) {
            notice = document.createElement('div');
            notice.className = 'not-enough-battles';
            notice.innerHTML = `
                <div class="notice-content">
                    <h3>Not Enough Battles</h3>
                    <p>You need at least 5 battles to view the win rate chart.</p>
                </div>`;
            chartContainer.appendChild(notice);
        }
        notice.style.display = 'flex';
        return;
    }

    // Remove notice if it exists
    const notice = document.querySelector('.not-enough-battles');
    if (notice) {
        notice.style.display = 'none';
    }

    const ctx = document.getElementById('ratingChart').getContext('2d');
    
    // Sort battles from oldest to newest for the chart
    const sortedBattles = [...battles].sort((a, b) => 
        parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp)
    );
    
    // Apply timeframe filtering
    const now = new Date();
    let timeframeFilteredBattles = sortedBattles;
    
    if (currentTimeframe === 'last-week') {
        const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        timeframeFilteredBattles = sortedBattles.filter(battle => 
            parseTimestamp(battle.timestamp) >= oneWeekAgo
        );
    } else if (currentTimeframe === 'last-month') {
        const oneMonthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
        timeframeFilteredBattles = sortedBattles.filter(battle => 
            parseTimestamp(battle.timestamp) >= oneMonthAgo
        );
    }
    
    // If no battles in the selected timeframe, show a message
    if (timeframeFilteredBattles.length === 0) {
        const chartContainer = document.getElementById('chartContainer');
        let notice = chartContainer.querySelector('.no-battles-timeframe');
        
        if (!notice) {
            notice = document.createElement('div');
            notice.className = 'no-battles-timeframe';
            notice.innerHTML = `
                <div class="notice-content">
                    <h3>No Battles in Selected Timeframe</h3>
                    <p>There are no battles available for the selected time period.</p>
                </div>`;
            chartContainer.appendChild(notice);
        }
        notice.style.display = 'flex';
        
        // Hide the canvas to make room for the notice
        document.getElementById('ratingChart').style.display = 'none';
        return;
    }
    
    // Remove the no battles notice if it exists
    const noTimeframeBattles = document.querySelector('.no-battles-timeframe');
    if (noTimeframeBattles) {
        noTimeframeBattles.style.display = 'none';
    }
    
    // Make sure the chart canvas is visible
    document.getElementById('ratingChart').style.display = 'block';
    
    // Filter out battles with invalid ratings for the rating chart
    const validBattles = type === 'rating' 
        ? timeframeFilteredBattles.filter(battle => battle.userrating_new !== 'N/A')
        : timeframeFilteredBattles;
    
    const labels = validBattles.map(battle => battle.timestamp);
    const data = chartTypes[type].getData(validBattles);
    
    // Check if dark mode is active
    const isDarkMode = document.body.classList.contains('dark-mode');
    const gridColor = isDarkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)';
    const textColor = isDarkMode ? '#bbb' : '#666';

    // Create chart title based on format and timeframe
    let chartTitle = `${format} - Rating`;
    if (currentTimeframe === 'last-week') {
        chartTitle += ' (Last Week)';
    } else if (currentTimeframe === 'last-month') {
        chartTitle += ' (Last Month)';
    }

    chart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: type === 'winrate' ? labels.slice(4) : labels,
            datasets: [{
                label: chartTitle,
                data: data,
                borderColor: chartTypes[type].color,
                tension: 0.1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const value = context.parsed.y;
                            return type === 'rating' 
                                ? `Rating: ${Math.round(value)}`
                                : `Win Rate: ${value.toFixed(1)}%`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    display: true,
                    title: {
                        display: true
                    },
                    grid: {
                        color: gridColor,
                        drawOnChartArea: false,  // This hides all grid lines by default
                        drawTicks: false,  // This removes the small tick marks on the axis
                    },
                    ticks: {
                        color: textColor,
                        callback: function(value, index, values) {
                            if (!labels[index]) return '';

                            const timestampStr = labels[index];
                            const dateObj = parseTimestamp(timestampStr); // Use your existing parser

                            // Check if parsing was successful
                            if (isNaN(dateObj.getTime())) {
                                console.warn("Failed to parse timestamp for chart tick:", timestampStr);
                                return ''; // Avoid showing "undefined/undefined"
                            }

                            const tickDisplayMonth = (dateObj.getMonth() + 1).toString().padStart(2, '0'); // getMonth() is 0-indexed
                            const tickDisplayYear = dateObj.getFullYear().toString();

                            // Get all indices for this month/year to show only one label per month/year
                            const monthIndices = [];
                            labels.forEach((labelStr, i) => {
                                const d = parseTimestamp(labelStr);
                                if (!isNaN(d.getTime())) {
                                    const m = (d.getMonth() + 1).toString().padStart(2, '0');
                                    const y = d.getFullYear().toString();
                                    if (m === tickDisplayMonth && y === tickDisplayYear) {
                                        monthIndices.push(i);
                                    }
                                }
                            });

                            if (monthIndices.length === 0) return ''; // Should ideally not happen

                            const middleIndex = monthIndices[Math.floor(monthIndices.length / 2)];

                            // Return the label if this is the middle index for that month/year
                            if (index === middleIndex) {
                                return `${tickDisplayMonth}/${tickDisplayYear}`;
                            }
                            return '';
                        },
                        autoSkip: false,
                        maxRotation: 0,
                        minRotation: 0
                    }
                },
                y: {
                    beginAtZero: type === 'winrate',
                    max: type === 'winrate' ? 100 : undefined,
                    grid: {
                        color: gridColor
                    },
                    ticks: {
                        color: textColor,
                        callback: function(value) {
                            return type === 'winrate' ? value + '%' : value;
                        }
                    }
                }
            }
        }
    });
}

// Add this function to get unique usernames
function getUniqueUsernames(battles) {
    return [...new Set(battles.map(battle => battle.user))];
}

// Add this function to create the username dropdown
function createUsernameFilter(usernames) {
    const filterContainer = document.createElement('div');
    filterContainer.className = 'username-filter';
    
    const label = document.createElement('label');
    label.textContent = 'Select Username:';
    label.htmlFor = 'username-select';
    
    const select = document.createElement('select');
    select.id = 'username-select';
    
    usernames.forEach(username => {
        const option = document.createElement('option');
        option.value = username;
        option.textContent = username;
        select.appendChild(option);
    });
    
    // Set the most recent username as default
    const lastBattle = battles.sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp))[0];
    if (lastBattle) {
        currentUsername = lastBattle.user;
        select.value = currentUsername;
    }
    
    select.addEventListener('change', (e) => {
        currentUsername = e.target.value;
        currentFormat = null; // Reset current format so updateFormatList will select the last played format
        updateFormatList();
    });
    
    filterContainer.appendChild(label);
    filterContainer.appendChild(select);
    return filterContainer;
}

// Update the format list
function updateFormatList() {
    // Change this guard to handle user switches appropriately
    let shouldCreateChart = !chart || currentFormat === null;
    
    // Filter out battles with unknown format before processing
    const userBattles = battles
        .filter(battle => battle.user === currentUsername)
        .filter(battle => battle.format !== 'Unknown Format');
    
    const formatList = document.getElementById('format-list');
    formatList.innerHTML = '';
    
    // Create "All Formats" button
    const allFormatsButton = document.createElement('button');
    allFormatsButton.className = 'format-button';
    allFormatsButton.textContent = 'All Formats';
    allFormatsButton.dataset.format = 'all';
    allFormatsButton.addEventListener('click', () => filterBattles('all'));
    formatList.appendChild(allFormatsButton);

    // Get unique formats and their last played timestamps
    const formatData = userBattles.reduce((acc, battle) => {
        if (!acc[battle.format]) {
            acc[battle.format] = {
                format: battle.format,
                lastPlayed: parseTimestamp(battle.timestamp)
            };
        } else {
            const timestamp = parseTimestamp(battle.timestamp);
            if (timestamp > acc[battle.format].lastPlayed) {
                acc[battle.format].lastPlayed = timestamp;
            }
        }
        return acc;
    }, {});

    // Convert to array and sort by last played date
    const sortedFormats = Object.values(formatData)
        .sort((a, b) => b.lastPlayed - a.lastPlayed);

    // Store the most recently played format
    const lastPlayedFormat = sortedFormats[0]?.format;

    // Create "Last Played" section
    const lastPlayedHeading = document.createElement('h3');
    lastPlayedHeading.textContent = 'Last Played';
    lastPlayedHeading.style.marginTop = '20px';
    formatList.appendChild(lastPlayedHeading);

    // Add the three most recently played formats
    sortedFormats.slice(0, 3).forEach(formatInfo => {
        const button = document.createElement('button');
        button.className = 'format-button';
        button.textContent = formatInfo.format;
        button.dataset.format = formatInfo.format;
        button.addEventListener('click', () => filterBattles(formatInfo.format));
        formatList.appendChild(button);
    });

    // Create "Other Formats" section if there are more formats
    if (sortedFormats.length > 3) {
        const otherHeading = document.createElement('h3');
        otherHeading.textContent = 'Other Formats';
        otherHeading.style.marginTop = '20px';
        formatList.appendChild(otherHeading);

        // Add remaining formats
        sortedFormats.slice(3).forEach(formatInfo => {
            const button = document.createElement('button');
            button.className = 'format-button';
            button.textContent = formatInfo.format;
            button.dataset.format = formatInfo.format;
            button.addEventListener('click', () => filterBattles(formatInfo.format));
            formatList.appendChild(button);
        });
    }

    // Always select the last played format when updating the format list
    if (lastPlayedFormat) {
        // Create chart if it's first load or we're switching users
        filterBattles(lastPlayedFormat, !shouldCreateChart);
    } else {
        filterBattles('all', !shouldCreateChart); // Fallback to 'all'
    }
}

function filterBattles(format, skipChartCreation = false) {
    currentFormat = format;
    let filteredBattles = battles
        .filter(battle => battle.user === currentUsername)
        .filter(battle => battle.format !== 'Unknown Format');
    
    if (format !== 'all') {
        filteredBattles = filteredBattles.filter(battle => battle.format === format);
    }
    
    filteredBattles.sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp));
    
    // Update chart and chart controls visibility
    const chartControls = document.querySelector('.chart-controls');
    const shouldHideChart = format === 'all' || format.toLowerCase().includes('unrated');
    if (shouldHideChart) {
        if (chart) {
            chart.destroy();
            chart = null;
        }
        document.getElementById('chartContainer').style.display = 'none';
        chartControls.style.display = 'none'; // Hide chart controls
        document.getElementById('battle-history-heading').textContent = format === 'all' ? 'Battle History' : `Battle History - ${format}`;
    } else {
        document.getElementById('chartContainer').style.display = 'block';
        chartControls.style.display = 'block'; // Show chart controls for timeframe selection
        document.getElementById('battle-history-heading').textContent = `Battle History - ${format}`;
        
        // Skip chart creation if specified (during initial page load)
        if (!skipChartCreation) {
            // Create chart with the current timeframe
            createChart(filteredBattles, format, 'rating');
        }
    }
    
    currentPage = 1;
    updateTable(filteredBattles);
    
    // Update active format button
    document.querySelectorAll('.format-button').forEach(btn => btn.classList.remove('active'));
    const activeButton = document.querySelector(`.format-button[data-format="${format}"]`);
    if (activeButton) {
        activeButton.classList.add('active');
    }
}

// Add this helper function to format the battle log text
function formatBattleLog(content) {
    if (!content) return '';
    
    const lines = content.split('\n');
    let formattedHtml = '';

    lines.forEach(line => {
        // Skip empty lines
        if (!line.trim()) return;

        // Format turn headers with larger text
        if (line.startsWith('Turn ')) {
            formattedHtml += `<h2 style="color: #222222; font-size: 1.5em; margin: 1em 0 0.5em 0;">${line}</h2>`;
            return;
        }

        // Format "Go! Pokemon!" lines (removed bold)
        if (line.startsWith('Go! ')) {
            formattedHtml += `<div style="color: #222222;">${line}!</div>`;
            return;
        }

        // Format battle timer warning
        if (line.includes('Battle timer is ON')) {
            formattedHtml += `<div style="color: #660000;">${line}</div>`;
            return;
        }

        // Format damage percentages
        if (line.includes('lost') && line.includes('of its health')) {
            formattedHtml += `<div style="color: #666666;">(${line})</div>`;
            return;
        }

        // Format move usage
        if (line.includes('used')) {
            const parts = line.split('used');
            formattedHtml += `<div>${parts[0]}used ${parts[1].trim()}!</div>`;
            return;
        }

        // Format Pokemon switches
        if (line.includes('went back to')) {
            formattedHtml += `<div>${line}</div>`;
            return;
        }

        if (line.includes('sent out')) {
            formattedHtml += `<div>${line}!</div>`;
            return;
        }

        // Format effect messages
        if (line.includes('super effective') || 
            line.includes('flinched') || 
            line.includes('The sunlight')) {
            formattedHtml += `<div style="color: #666666;">${line}</div>`;
            return;
        }

        // Add all other lines with default formatting
        formattedHtml += `<div>${line}</div>`;
    });

    return formattedHtml;
}

// Update the battle log content creation in updateTable
function updateTable(battles) {
    const tbody = document.querySelector('#battle-stats tbody');
    tbody.innerHTML = '';
    
    const startIndex = (currentPage - 1) * rowsPerPage;
    const endIndex = startIndex + rowsPerPage;
    const displayedBattles = battles.slice(startIndex, endIndex);
    
    displayedBattles.forEach((battle, index) => {
        const row = tbody.insertRow();
        row.className = 'expandable-row';
        row.dataset.index = startIndex + index;
        const ratingDiff = parseInt(battle.ratingdiff);
        
        // Check for rating difference to color the row
        if (ratingDiff > 0) {
            row.classList.add('positive-diff');
        } else if (ratingDiff < 0) {
            row.classList.add('negative-diff');
        } else if (battle.ratingdiff === 'N/A' && battle.isBestOf3 && battle.gameResult) {
            // For Bo3 matches where rating info is N/A, use gameResult to determine color
            if (battle.gameResult === 'win') {
                row.classList.add('positive-diff');
            } else if (battle.gameResult === 'loss') {
                row.classList.add('negative-diff');
            }
        }
        
        // Add opponent's name cell
        row.insertCell().textContent = battle.opponent;
        
        // Add opponent's team cell
        const teamCell = row.insertCell();
        const teamContainer = document.createElement('div');
        teamContainer.className = 'opponent-team-icons';
        
        // Check if it's a random battle and we have random team data
        if (isRandomLikeFormat(battle.format) && battle.opponentteam_random) {
            // Add revealed Pokemon
            battle.opponentteam_random.forEach(pokemon => {
                const iconSpan = document.createElement('span');
                const iconData = pkmn.img.Icons.getPokemon(pokemon);
                iconSpan.style = iconData.style;
                iconSpan.title = pokemon;
                teamContainer.appendChild(iconSpan);
            });
            
            // Add question marks for unrevealed Pokemon
            const remainingSlots = 6 - battle.opponentteam_random.length;
            for (let i = 0; i < remainingSlots; i++) {
                const iconSpan = document.createElement('span');
                const iconData = pkmn.img.Icons.getPokemon('missingno');
                iconSpan.style = iconData.style;
                iconSpan.title = 'Not revealed';
                teamContainer.appendChild(iconSpan);
            }
        } else if (battle.opponentteam && battle.opponentteam.trim() !== '') {
            // Existing code for non-random battles
            const opponentTeam = battle.opponentteam.split('/').map(pokemon => pokemon.trim());
            opponentTeam.forEach(pokemon => {
                const iconSpan = document.createElement('span');
                const iconData = pkmn.img.Icons.getPokemon(pokemon);
                iconSpan.style = iconData.style;
                iconSpan.title = pokemon;
                teamContainer.appendChild(iconSpan);
            });
        } else {
            // Use question mark sprites for unavailable teams
            for (let i = 0; i < 6; i++) {
                const iconSpan = document.createElement('span');
                const iconData = pkmn.img.Icons.getPokemon('missingno');
                iconSpan.style = iconData.style;
                iconSpan.title = 'Unknown Pokémon';
                teamContainer.appendChild(iconSpan);
            }
        }
        teamCell.appendChild(teamContainer);
        
        // Add opponent's rating
        row.insertCell().textContent = battle.opponentrating;
        
        // Add combined rating and difference
        const ratingCell = row.insertCell();
        ratingCell.textContent = `${battle.userrating_new} (${battle.ratingdiff})`;
        
        // Add timestamp
        row.insertCell().textContent = battle.timestamp;

        // Add click event listener to the expandable row
        row.addEventListener('click', function() {
            const expandedRow = document.querySelector(`.expanded-content[data-index="${startIndex + index}"]`);
            if (expandedRow) {
                expandedRow.style.display = expandedRow.style.display === 'table-row' ? 'none' : 'table-row';
            }
        });

        // Create expandable content for all formats (removed VGC check)
        const expandedRow = tbody.insertRow();
        expandedRow.className = 'expanded-content';
        expandedRow.style.display = 'none';
        expandedRow.dataset.index = startIndex + index;
        const expandedCell = expandedRow.insertCell();
        expandedCell.colSpan = 5;
        
        const expandedContent = document.createElement('div');
        expandedContent.className = 'expanded-content-container';

        // Show battle layout for all formats (removed VGC check)
        const battleLayout = document.createElement('div');
        battleLayout.className = 'battle-comparison';

        // Create user section (left)
        const userSection = document.createElement('div');
        userSection.className = 'battle-side user-side';
        userSection.innerHTML = `<h3>Your team:</h3>`;
        
        const userBroughtIcons = document.createElement('div');
        userBroughtIcons.className = 'opponent-team-icons';
        
        // Handle different formats for user's team
        let userTeamArray = [];
        if (isRandomLikeFormat(battle.format)) {
            // For random battles, use userteam_new
            userTeamArray = battle.userteam_new ? battle.userteam_new.filter(pokemon => pokemon !== "Not revealed") : [];
        } else if (battle.format.includes('VGC')) {
            // For VGC, use brought Pokemon
            userTeamArray = battle.userpokemon_brought || [];
        } else {
            // For other formats, use full team
            userTeamArray = battle.userteam.split(' / ');
        }

        // Add user's Pokemon
        userTeamArray.forEach(pokemon => {
            const iconSpan = document.createElement('span');
            const iconData = pkmn.img.Icons.getPokemon(pokemon);
            iconSpan.style = iconData.style;
            iconSpan.title = pokemon;
            userBroughtIcons.appendChild(iconSpan);
        });
        
        // Add question marks for remaining slots (up to 4 for VGC, 6 for others)
        const maxSlots = battle.format.includes('VGC') ? 4 : 6;
        for (let i = userTeamArray.length; i < maxSlots; i++) {
            const iconSpan = document.createElement('span');
            const iconData = pkmn.img.Icons.getPokemon('missingno');
            iconSpan.style = iconData.style;
            iconSpan.title = 'Not revealed';
            userBroughtIcons.appendChild(iconSpan);
        }
        userSection.appendChild(userBroughtIcons);

        // Create VS section (middle)
        const vsSection = document.createElement('div');
        vsSection.className = 'battle-vs';
        vsSection.innerHTML = `
            <div class="format-info">${battle.format}</div>
            <div class="vs-text">VS</div>
            <div class="timestamp">${battle.timestamp}</div>
        `;

        // Create opponent section (right)
        const opponentSection = document.createElement('div');
        opponentSection.className = 'battle-side opponent-side';
        opponentSection.innerHTML = `<h3>${battle.opponent}'s team:</h3>`;
        
        const opponentBroughtIcons = document.createElement('div');
        opponentBroughtIcons.className = 'opponent-team-icons';
        
        // Handle different formats for opponent's team
        let opponentTeamArray = [];
        if (isRandomLikeFormat(battle.format)) {
            // For random battles, use opponentteam_random
            opponentTeamArray = battle.opponentteam_random.filter(pokemon => pokemon !== "Not revealed");
        } else if (battle.format.includes('VGC')) {
            // For VGC, use brought Pokemon
            opponentTeamArray = battle.opponentpokemon_brought || [];
        } else {
            // For other formats, use full team
            opponentTeamArray = battle.opponentteam.split(' / ');
        }

        // Add opponent's Pokemon
        opponentTeamArray.forEach(pokemon => {
            const iconSpan = document.createElement('span');
            const iconData = pkmn.img.Icons.getPokemon(pokemon);
            iconSpan.style = iconData.style;
            iconSpan.title = pokemon;
            opponentBroughtIcons.appendChild(iconSpan);
        });
        
        // Add question marks for remaining slots (up to 4 for VGC, 6 for others)
        for (let i = opponentTeamArray.length; i < maxSlots; i++) {
            const iconSpan = document.createElement('span');
            const iconData = pkmn.img.Icons.getPokemon('missingno');
            iconSpan.style = iconData.style;
            iconSpan.title = 'Not revealed';
            opponentBroughtIcons.appendChild(iconSpan);
        }
        opponentSection.appendChild(opponentBroughtIcons);

        // Assemble the battle layout
        battleLayout.appendChild(userSection);
        battleLayout.appendChild(vsSection);
        battleLayout.appendChild(opponentSection);
        expandedContent.appendChild(battleLayout);

        // Create buttons container
        const buttonsContainer = document.createElement('div');
        buttonsContainer.className = 'battle-buttons-container';
        
        // Add battle log button
        const battleLogButton = document.createElement('button');
        battleLogButton.className = 'battle-detail-button';
        battleLogButton.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="16" y1="13" x2="8" y2="13"></line>
                <line x1="16" y1="17" x2="8" y2="17"></line>
                <polyline points="10 9 9 9 8 9"></polyline>
            </svg>
            Show Battle Log
        `;
        battleLogButton.dataset.target = 'battle-log';
        
        // Add opponent team button
        const opponentTeamButton = document.createElement('button');
        opponentTeamButton.className = 'battle-detail-button';
        opponentTeamButton.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="8" y1="6" x2="21" y2="6"></line>
                <line x1="8" y1="12" x2="21" y2="12"></line>
                <line x1="8" y1="18" x2="21" y2="18"></line>
                <line x1="3" y1="6" x2="3.01" y2="6"></line>
                <line x1="3" y1="12" x2="3.01" y2="12"></line>
                <line x1="3" y1="18" x2="3.01" y2="18"></line>
            </svg>
            Show Opponent's Team
        `;
        opponentTeamButton.dataset.target = 'opponent-team';
        
        buttonsContainer.appendChild(battleLogButton);
        buttonsContainer.appendChild(opponentTeamButton);
        
        // Add replay button if a valid replay URL is available
        if (battle.replayUrl && battle.replayUrl.startsWith('https://replay.pokemonshowdown.com')) {
            const replayButton = document.createElement('button');
            replayButton.className = 'battle-detail-button';
            replayButton.innerHTML = `
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
                Open Replay
            `;
            replayButton.addEventListener('click', function(e) {
                e.stopPropagation(); // Prevent expanding/collapsing the row
                window.open(battle.replayUrl, '_blank');
            });
            buttonsContainer.appendChild(replayButton);
        }
        
        // Add delete battle button
        const deleteBattleButton = document.createElement('button');
        deleteBattleButton.className = 'battle-detail-button delete-button';
        deleteBattleButton.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
            </svg>
            Delete Battle
        `;
        deleteBattleButton.dataset.battleId = battle.id; // Store the battle ID as a data attribute
        
        buttonsContainer.appendChild(deleteBattleButton); // Add the delete button to the container
        expandedContent.appendChild(buttonsContainer);
        
        // Add battle log section
        const battleLogSection = document.createElement('div');
        battleLogSection.className = 'battle-detail-section battle-log-section';
        battleLogSection.style.display = 'none';
        
        const battleLogContent = document.createElement('div');
        battleLogContent.className = 'battle-log-content';
        battleLogContent.innerHTML = formatBattleLog(battle.content);
        
        battleLogSection.appendChild(battleLogContent);
        expandedContent.appendChild(battleLogSection);
        
        // Add opponent team section
        const opponentTeamSection = document.createElement('div');
        opponentTeamSection.className = 'battle-detail-section opponent-team-section';
        opponentTeamSection.style.display = 'none';

        // Create a container with position relative to allow absolute positioning of the copy button
        const opponentTeamContainer = document.createElement('div');
        opponentTeamContainer.className = 'opponent-team-container';
        opponentTeamSection.appendChild(opponentTeamContainer);

        // Create copy button
        const copyButton = document.createElement('button');
        copyButton.className = 'copy-team-button';
        copyButton.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
        `;
        copyButton.title = "Copy team to clipboard";
        copyButton.addEventListener('click', (e) => {
            e.stopPropagation();
            const content = battle.revealedteam || "Revealed team information not available for this battle.";
            navigator.clipboard.writeText(content)
                .then(() => {
                    // Show temporary "Copied!" notification
                    copyButton.classList.add('copied');
                    setTimeout(() => copyButton.classList.remove('copied'), 1500);
                })
                .catch(err => console.error('Failed to copy: ', err));
        });
        opponentTeamContainer.appendChild(copyButton);

        const opponentTeamContent = document.createElement('div');
        opponentTeamContent.className = 'opponent-team-content';

        // Check if revealedteam is available
        if (battle.revealedteam && battle.revealedteam.trim() !== '') {
            // Use the revealedteam value from the database
            opponentTeamContent.innerHTML = battle.revealedteam;
        } else {
            // Use the skeleton if revealedteam is not available
            opponentTeamContent.innerHTML = `Revealed team information not available for this battle.`;
        }

        opponentTeamContainer.appendChild(opponentTeamContent);
        expandedContent.appendChild(opponentTeamSection);
        
        // Add event listeners for buttons
        battleLogButton.addEventListener('click', () => {
            toggleDetailSection(battleLogButton, battleLogSection);
        });
        
        opponentTeamButton.addEventListener('click', () => {
            toggleDetailSection(opponentTeamButton, opponentTeamSection);
        });
        
        deleteBattleButton.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent the row from toggling expand/collapse
            
            // Show confirmation dialog
            const confirmed = confirm('Are you sure you want to delete this battle? This action cannot be undone.');
            
            if (confirmed) {
                const battleId = parseInt(e.target.dataset.battleId);
                deleteBattle(battleId);
            }
        });
        
        expandedCell.appendChild(expandedContent);
    });

    updatePagination(battles.length);
    updateBattleStatistics(battles);
}

function updatePagination(totalBattles) {
    const totalPages = Math.ceil(totalBattles / rowsPerPage);
    const pageInfo = document.getElementById('page-info');
    pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
    
    const prevButton = document.getElementById('prev-page');
    const nextButton = document.getElementById('next-page');
    
    prevButton.disabled = currentPage === 1;
    nextButton.disabled = currentPage === totalPages;
}

// Separate function for toggling expanded content
function toggleExpandedContent(event) {
    const clickedRow = event.target.closest('.expandable-row');
    if (clickedRow) {
        const index = clickedRow.dataset.index;
        const expandedRow = document.querySelector(`.expanded-content[data-index="${index}"]`);
        expandedRow.style.display = expandedRow.style.display === 'table-row' ? 'none' : 'table-row';
    }
}

// Function to create chart controls
function createChartControls() {
    const container = document.createElement('div');
    container.className = 'chart-controls';
    
    // Create timeframe selector container
    const timeframeContainer = document.createElement('div');
    timeframeContainer.className = 'timeframe-selector';
    timeframeContainer.style.marginBottom = '10px';
    
    // Create dropdown menu (remove the label)
    const select = document.createElement('select');
    select.id = 'timeframe-select';
    select.className = 'timeframe-select';
    
    // Create timeframe options
    const timeframes = [
        { id: 'all-time', label: 'All Time' },
        { id: 'last-month', label: 'Last Month' },
        { id: 'last-week', label: 'Last Week' }
    ];
    
    // Add options to the dropdown
    timeframes.forEach(timeframe => {
        const option = document.createElement('option');
        option.value = timeframe.id;
        option.textContent = timeframe.label;
        option.selected = timeframe.id === currentTimeframe;
        select.appendChild(option);
    });
    
    // Add event listener for dropdown change
    select.addEventListener('change', () => {
        currentTimeframe = select.value;
        
        // Get current battles and format
        let filteredBattles = battles.filter(battle => battle.user === currentUsername);
        
        if (currentFormat !== 'all') {
            filteredBattles = filteredBattles.filter(battle => battle.format === currentFormat);
        }
        
        createChart(filteredBattles, currentFormat, 'rating');
    });
    
    timeframeContainer.appendChild(select);
    container.appendChild(timeframeContainer);
    
    return container;
}

// Initialize the page
async function initializeStatsPage() {
    if (initialized) return;
    try {
        battles = await fetchBattles();
        
        // Check and show feature notification
        checkAndShowFeatureNotification();
        
        const overlay = document.querySelector('.no-battles-overlay');
        if (!battles || battles.length === 0) {
            overlay.style.display = 'block';
        } else {
            overlay.style.display = 'none';
            
            // Add username filter to sidebar
            const usernames = getUniqueUsernames(battles);
            const usernameFilter = createUsernameFilter(usernames);
            const sidebar = document.getElementById('sidebar');
            sidebar.insertBefore(usernameFilter, sidebar.firstChild);
            
            // Add chart controls before the chart container
            const chartControls = createChartControls();
            const chartContainer = document.getElementById('chartContainer');
            chartContainer.parentNode.insertBefore(chartControls, chartContainer);
            
            // Rating is default by design since it's the first option
            
            updateFormatList();
        }
        
        initialized = true;
        
        // Add event listeners for pagination buttons
        document.getElementById('prev-page').addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                const filteredBattles = currentFormat === 'all' ? 
                    battles : 
                    battles.filter(battle => battle.format === currentFormat);
                // Sort battles from newest to oldest
                filteredBattles.sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp));
                updateTable(filteredBattles);
            }
        });
        
        document.getElementById('next-page').addEventListener('click', () => {
            const filteredBattles = currentFormat === 'all' ? 
                battles : 
                battles.filter(battle => battle.format === currentFormat);
            // Sort battles from newest to oldest
            filteredBattles.sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp));
            const totalPages = Math.ceil(filteredBattles.length / rowsPerPage);
            
            if (currentPage < totalPages) {
                currentPage++;
                updateTable(filteredBattles);
            }
        });

        // The button event listeners are likely attached here
        document.querySelectorAll('.show-all-rates').forEach((button, index) => {
            // Remove any existing event listeners first
            button.replaceWith(button.cloneNode(true));
        });
        
        // Get the fresh buttons after replacing them
        const pokemonRatesButton = document.querySelector('.pokemon-stats .show-all-rates');
        const leadRatesButton = document.querySelector('.lead-stats .show-all-rates');
        
        // Add event listeners to the specific buttons
        pokemonRatesButton.addEventListener('click', () => showAllWinrates(battles));
        leadRatesButton.addEventListener('click', () => showAllLeadWinrates(battles));

        // Add event listener for the export battles button
        document.getElementById('export-battles').addEventListener('click', exportBattles);
        
        // Add event listener for the import battles button
        document.getElementById('import-battles').addEventListener('click', importBattles);
    } catch (error) {
        console.error('Error fetching battles:', error);
    } finally {
        // Hide loading indicator when done
        toggleLoading(false);
    }
}

// Listen for messages from the content script
window.addEventListener('message', (event) => {
    if (event.data.battles && !initialized) {
        battles = sortBattles(event.data.battles);
        initializeStatsPage();
    }
});

// Initialize the page when it loads
document.addEventListener('DOMContentLoaded', () => {
    // Show loading indicator immediately
    toggleLoading(true);
    
    initializeStatsPage();
    initSettings(); // Renamed from initDarkMode

    // Add settings menu toggle functionality
    const settingsIcon = document.querySelector('.settings-icon');
    const settingsMenu = document.querySelector('.settings-menu');

    settingsIcon.addEventListener('click', (e) => {
        e.stopPropagation();
        settingsMenuVisible = !settingsMenuVisible;
        settingsMenu.classList.toggle('active');
        
        // Rotate icon when menu is open
        settingsIcon.style.transform = settingsMenuVisible ? 'rotate(45deg)' : 'rotate(0deg)';
    });

    // Close menu when clicking outside
    document.addEventListener('click', (e) => {
        if (settingsMenuVisible && !settingsMenu.contains(e.target)) {
            settingsMenuVisible = false;
            settingsMenu.classList.remove('active');
            settingsIcon.style.transform = 'rotate(0deg)';
        }
    });
});

// Modify the updateBattleStatistics function to include lead stats
function updateBattleStatistics(battles) {
    const pokemonStats = calculatePokemonStats(battles);
    const leadStats = calculateLeadStats(battles);
    const generalStats = calculateGeneralStats(battles);
    
    updatePokemonLists(pokemonStats);
    updateLeadLists(leadStats);
    updateGeneralStats(generalStats);
}

// Update calculatePokemonStats to handle Bo3 matches
function calculatePokemonStats(battles) {
    const pokemonPerformance = {};

    battles.forEach(battle => {
        const opponentPokemon = isRandomLikeFormat(battle.format) 
            ? battle.opponentteam_random 
            : (battle.opponentteam ? battle.opponentteam.split(' / ') : []);

        opponentPokemon.forEach(pokemon => {
            if (!pokemon || pokemon === 'Not revealed') return;

            if (!pokemonPerformance[pokemon]) {
                pokemonPerformance[pokemon] = { wins: 0, appearances: 0 };
            }

            pokemonPerformance[pokemon].appearances++;
            
            // Check if it's a loss for the user (win for the Pokémon)
            const isUserLoss = parseInt(battle.ratingdiff) < 0 || 
                             (battle.ratingdiff === 'N/A' && battle.isBestOf3 && battle.gameResult === 'loss');
            
            if (isUserLoss) {
                pokemonPerformance[pokemon].wins++;
            }
        });
    });

    return Object.entries(pokemonPerformance)
        .map(([pokemon, stats]) => ({
            name: pokemon,
            winRate: (stats.wins / stats.appearances) * 100,
            appearances: stats.appearances
        }))
        .filter(pokemon => pokemon.appearances >= 5)
        .sort((a, b) => b.winRate - a.winRate);
}

// Update calculateGeneralStats to handle Bo3 matches
function calculateGeneralStats(battles) {
    const stats = {
        totalBattles: battles.length,
        wins: battles.filter(b => 
            parseInt(b.ratingdiff) > 0 || 
            (b.ratingdiff === 'N/A' && b.isBestOf3 && b.gameResult === 'win')
        ).length,
        losses: battles.filter(b => 
            parseInt(b.ratingdiff) < 0 || 
            (b.ratingdiff === 'N/A' && b.isBestOf3 && b.gameResult === 'loss')
        ).length,
        averageRating: Math.round(battles.reduce((acc, b) => {
            const rating = parseInt(b.userrating_new);
            return isNaN(rating) ? acc : acc + rating;
        }, 0) / battles.filter(b => !isNaN(parseInt(b.userrating_new))).length),
        highestRating: Math.max(...battles.map(b => {
            const rating = parseInt(b.userrating_new);
            return isNaN(rating) ? -Infinity : rating;
        }))
    };
    
    stats.winRate = ((stats.wins / stats.totalBattles) * 100).toFixed(1);
    return stats;
}

function getMostFrequent(arr) {
    return arr.sort((a,b) =>
        arr.filter(v => v === a).length - arr.filter(v => v === b).length
    ).pop();
}

// Add this function to get all Pokemon stats without the 5-battle minimum
function getAllPokemonStats(battles) {
    const pokemonPerformance = {};

    battles.forEach(battle => {
        const opponentPokemon = isRandomLikeFormat(battle.format) 
            ? battle.opponentteam_random 
            : (battle.opponentteam ? battle.opponentteam.split(' / ') : []);

        opponentPokemon.forEach(pokemon => {
            if (!pokemon || pokemon === 'Not revealed') return;

            if (!pokemonPerformance[pokemon]) {
                pokemonPerformance[pokemon] = { wins: 0, appearances: 0 };
            }

            pokemonPerformance[pokemon].appearances++;
            
            // Check if it's a loss for the user (win for the Pokémon)
            const isUserLoss = parseInt(battle.ratingdiff) < 0 || 
                             (battle.ratingdiff === 'N/A' && battle.isBestOf3 && battle.gameResult === 'loss');
            
            if (isUserLoss) {
                pokemonPerformance[pokemon].wins++;
            }
        });
    });

    return Object.entries(pokemonPerformance)
        .map(([pokemon, stats]) => ({
            name: pokemon,
            winRate: (stats.wins / stats.appearances) * 100,
            appearances: stats.appearances
        }))
        .sort((a, b) => b.winRate - a.winRate);
}

function showAllWinrates(battles) {
    // First, check if a modal already exists and remove it
    const existingModal = document.querySelector('.winrate-modal');
    if (existingModal) {
        existingModal.remove();
        return;
    }

    // Filter battles by the current format if not "all"
    let filteredBattles = battles;
    if (currentFormat !== 'all') {
        filteredBattles = battles.filter(battle => 
            battle.user === currentUsername && 
            battle.format === currentFormat
        );
    } else {
        // If "all" is selected, still filter by current username
        filteredBattles = battles.filter(battle => 
            battle.user === currentUsername
        );
    }

    const allPokemonStats = getAllPokemonStats(filteredBattles);
    const formatTitle = currentFormat === 'all' ? 'All Formats' : currentFormat;
    
    const newWindow = window.open('', '_blank');
    newWindow.document.write(`
        <html>
        <head>
            <title>Pokémon Winrates - ${formatTitle}</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    margin: 20px;
                    background: #f5f5f5;
                }
                .pokemon-list {
                    background: white;
                    padding: 20px;
                    border-radius: 8px;
                    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
                }
                .pokemon-item {
                    display: flex;
                    align-items: center;
                    padding: 8px;
                    border-bottom: 1px solid #eee;
                }
                .pokemon-item:last-child {
                    border-bottom: none;
                }
                .pokemon-icon {
                    display: inline-block;
                    width: 30px;
                    height: 20px;
                    image-rendering: pixelated;
                    background-image: url('https://play.pokemonshowdown.com/sprites/pokemonicons-sheet.png');
                    background-repeat: no-repeat;
                    margin-right: 10px;
                }
                .pokemon-name {
                    flex: 1;
                }
                .pokemon-stats {
                    color: #666;
                    font-size: 14px;
                    margin-right: 20px;
                }
                .win-rate {
                    font-weight: bold;
                    width: 80px;
                    text-align: right;
                }
                h1 {
                    color: #333;
                    margin-bottom: 20px;
                }
            </style>
        </head>
        <body>
            <h1>Pokémon Winrates - ${formatTitle}</h1>
            <div class="pokemon-list" id="pokemon-list">
                ${allPokemonStats.length > 0 ? 
                    allPokemonStats
                        .map(pokemon => `
                            <div class="pokemon-item">
                                <span class="pokemon-icon" style="${pkmn.img.Icons.getPokemon(pokemon.name).style}" title="${pokemon.name}"></span>
                                <span class="pokemon-name">${pokemon.name}</span>
                                <span class="pokemon-stats">(${pokemon.appearances} battle${pokemon.appearances !== 1 ? 's' : ''})</span>
                                <span class="win-rate">${pokemon.winRate.toFixed(1)}%</span>
                            </div>
                        `)
                        .join('') :
                    '<div class="no-results">No Pokémon data available for this format.</div>'
                }
            </div>
        </body>
        </html>
    `);
    newWindow.document.close();
}

// Modify the updatePokemonLists function to store the stats
let currentPokemonStats = [];

function updatePokemonLists(pokemonStats) {
    const bestList = document.getElementById('best-pokemon-list');
    const worstList = document.getElementById('worst-pokemon-list');
    bestList.innerHTML = '';
    worstList.innerHTML = '';

    // Sort Pokemon by winrate
    const sortedStats = [...pokemonStats].sort((a, b) => b.winRate - a.winRate);

    // Take first 5 for best performers (highest winrate)
    sortedStats.slice(0, 6).forEach(pokemon => {
        bestList.appendChild(createPokemonItem(pokemon));
    });

    // Take last 5 for worst performers (lowest winrate) and reverse the order
    sortedStats.slice(-6).reverse().forEach(pokemon => {
        worstList.appendChild(createPokemonItem(pokemon));
    });
}

function createPokemonItem(pokemon) {
    const item = document.createElement('div');
    item.className = 'pokemon-item';
    
    const icon = document.createElement('span');
    icon.className = 'pokemon-icon';
    const iconData = pkmn.img.Icons.getPokemon(pokemon.name);
    icon.style = iconData.style;
    icon.title = pokemon.name; // Keep the title for hover tooltip
    
    const stats = document.createElement('span');
    stats.className = 'pokemon-stats';
    stats.textContent = `(${pokemon.appearances} battles)`;
    
    const winRate = document.createElement('span');
    winRate.className = 'win-rate';
    winRate.textContent = `${pokemon.winRate.toFixed(1)}%`;
    
    item.appendChild(icon);
    // Remove the name element
    item.appendChild(stats);
    item.appendChild(winRate);
    
    return item;
}

function updateGeneralStats(stats) {
    const container = document.getElementById('general-stats-content');
    container.innerHTML = `
        <div class="general-stats-item">
            <span class="label">Total Battles</span>
            <span class="value">${stats.totalBattles}</span>
        </div>
        <div class="general-stats-item">
            <span class="label">Win Rate</span>
            <span class="value">${stats.winRate}%</span>
        </div>
        <div class="general-stats-item">
            <span class="label">Average Rating</span>
            <span class="value">${stats.averageRating || 'N/A'}</span>
        </div>
        <div class="general-stats-item">
            <span class="label">Highest Rating</span>
            <span class="value">${stats.highestRating > -Infinity ? stats.highestRating : 'N/A'}</span>
        </div>
    `;
}

// Add event listener after the DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    const showAllButton = document.querySelector('.show-all-rates');
    if (showAllButton) {
        showAllButton.addEventListener('click', () => {
            // Pass the battles array directly instead of using currentPokemonStats
            chrome.runtime.sendMessage({action: 'fetchBattles'}, (response) => {
                if (response.success) {
                    showAllWinrates(response.battles);
                }
            });
        });
    }
});

// Rename initDarkMode to initSettings and add Auto Save logic
function initSettings() {
    const darkModeToggle = document.getElementById('dark-mode-checkbox');
    const autoSaveToggle = document.getElementById('auto-save-checkbox'); // Get the new toggle
    const autoBattleSaveToggle = document.getElementById('auto-battle-save-checkbox'); // Get the instant save toggle

    // --- Dark Mode Logic ---
    // Check if dark mode preference is stored
    const isDarkMode = localStorage.getItem('darkMode') === 'true';

    // Apply dark mode if it was previously enabled
    if (isDarkMode) {
        document.body.classList.add('dark-mode');
        darkModeToggle.checked = true;
    }

    // Add event listener for the dark mode toggle
    darkModeToggle.addEventListener('change', function() {
        if (this.checked) {
            document.body.classList.add('dark-mode');
            localStorage.setItem('darkMode', 'true');
        } else {
            document.body.classList.remove('dark-mode');
            localStorage.setItem('darkMode', 'false');
        }

        // If chart exists, update it to match the theme
        if (chart) {
            updateChartTheme();
        }
    });

    // --- Auto Save Replays Logic ---
    // Check if auto save preference is stored
    chrome.storage.local.get(['autoSave'], function(result) {
        const isAutoSaveEnabled = result.autoSave === true; // Default to false if undefined
        autoSaveToggle.checked = isAutoSaveEnabled;
    });

    // Add event listener for the auto save toggle
    autoSaveToggle.addEventListener('change', function() {
        const enableAutoSave = this.checked;
        chrome.storage.local.set({ autoSave: enableAutoSave }, function() {
            console.log(`Always Save Replays ${enableAutoSave ? 'enabled' : 'disabled'}`);
            // Optionally, notify the content script if needed
        });
    });

    // --- Instant Battle Save Logic ---
    // Check if auto battle save preference is stored
    chrome.storage.local.get(['autoBattleSave'], function(result) {
        const isAutoBattleSaveEnabled = result.autoBattleSave === true; // Default to false if undefined
        autoBattleSaveToggle.checked = isAutoBattleSaveEnabled;
    });

    // Add event listener for the auto battle save toggle
    autoBattleSaveToggle.addEventListener('change', function() {
        const enableAutoBattleSave = this.checked;
        chrome.storage.local.set({ autoBattleSave: enableAutoBattleSave }, function() {
            console.log(`Instant Battle Save ${enableAutoBattleSave ? 'enabled' : 'disabled'}`);
            // Optionally, notify the content script if needed
        });
    });
}

function updateChartTheme() {
    const isDarkMode = document.body.classList.contains('dark-mode');
    
    // Update chart colors based on theme
    if (chart) {
        chart.options.scales.x.grid.color = isDarkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)';
        chart.options.scales.y.grid.color = isDarkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)';
        chart.options.scales.x.ticks.color = isDarkMode ? '#bbb' : '#666';
        chart.options.scales.y.ticks.color = isDarkMode ? '#bbb' : '#666';
        chart.update();
    }
}

// Update calculateLeadStats to handle Bo3 matches
function calculateLeadStats(battles) {
    const leadPerformance = {};
    
    battles.forEach(battle => {
        // Skip battles without lead information
        if (!battle.userleads || battle.userleads.length === 0) {
            return;
        }
        
        // For double battles, sort the leads to ensure consistent keys regardless of order
        const userLeadKey = battle.userleads.length > 1 
            ? battle.userleads.sort().join(' + ') 
            : battle.userleads[0];
            
        if (!leadPerformance[userLeadKey]) {
            leadPerformance[userLeadKey] = { wins: 0, appearances: 0 };
        }
        
        leadPerformance[userLeadKey].appearances++;
        
        // Check if it's a win for the user
        const isUserWin = parseInt(battle.ratingdiff) > 0 || 
                         (battle.ratingdiff === 'N/A' && battle.isBestOf3 && battle.gameResult === 'win');
        
        if (isUserWin) {
            leadPerformance[userLeadKey].wins++;
        }
    });
    
    return Object.entries(leadPerformance)
        .map(([lead, stats]) => ({
            name: lead,
            winRate: (stats.wins / stats.appearances) * 100,
            appearances: stats.appearances
        }))
        .filter(lead => lead.appearances >= 5)
        .sort((a, b) => b.winRate - a.winRate);
}

// Modify the updateLeadLists function to limit to 3 leads per category
function updateLeadLists(leadStats) {
    const bestList = document.getElementById('best-leads-list');
    const worstList = document.getElementById('worst-leads-list');
    
    bestList.innerHTML = '';
    worstList.innerHTML = '';
    
    // Sort by win rate (highest to lowest)
    const sortedStats = [...leadStats].sort((a, b) => b.winRate - a.winRate);
    
    // Display top 3 best performing leads
    for (let i = 0; i < Math.min(3, sortedStats.length); i++) {
        const lead = sortedStats[i];
        bestList.appendChild(createLeadItem(lead));
    }
    
    // Display bottom 3 worst performing leads in reverse order (lowest to highest)
    const worstLeads = sortedStats.slice(Math.max(0, sortedStats.length - 3)).reverse();
    worstLeads.forEach(lead => {
        worstList.appendChild(createLeadItem(lead));
    });
}

// Modify the createLeadItem function to remove the text names
function createLeadItem(lead) {
    const item = document.createElement('div');
    item.className = 'pokemon-item';
    
    // Create icons container
    const iconsContainer = document.createElement('div');
    iconsContainer.className = 'pokemon-icons';
    
    // Check if it's a lead pair
    if (lead.name.includes(' + ')) {
        const pokemonNames = lead.name.split(' + ');
        
        // Create icon for each Pokémon in the pair
        pokemonNames.forEach(pokemon => {
            const icon = document.createElement('span');
            icon.className = 'pokemon-icon';
            const iconData = pkmn.img.Icons.getPokemon(pokemon);
            icon.style = iconData.style;
            icon.title = pokemon; // Keep the title for hover tooltip
            iconsContainer.appendChild(icon);
        });
    } else {
        // Single lead Pokémon
        const icon = document.createElement('span');
        icon.className = 'pokemon-icon';
        const iconData = pkmn.img.Icons.getPokemon(lead.name);
        icon.style = iconData.style;
        icon.title = lead.name; // Keep the title for hover tooltip
        iconsContainer.appendChild(icon);
    }
    
    // Remove the name element completely
    
    const stats = document.createElement('span');
    stats.className = 'pokemon-stats';
    stats.textContent = `(${lead.appearances} battles)`;
    
    const winRate = document.createElement('span');
    winRate.className = 'win-rate';
    winRate.textContent = `${lead.winRate.toFixed(1)}%`;
    
    item.appendChild(iconsContainer);
    // item.appendChild(name); - Removed
    item.appendChild(stats);
    item.appendChild(winRate);
    
    return item;
}

// Update the showAllLeadWinrates function to handle Bo3 matches correctly
function showAllLeadWinrates(battles) {
    // Filter battles by the current format if not "all"
    let filteredBattles = battles;
    if (currentFormat !== 'all') {
        filteredBattles = battles.filter(battle => 
            battle.user === currentUsername && 
            battle.format === currentFormat
        );
    } else {
        // If "all" is selected, still filter by current username
        filteredBattles = battles.filter(battle => 
            battle.user === currentUsername
        );
    }

    // Get all lead stats without the 5-battle minimum
    const leadPerformance = {};
    
    filteredBattles.forEach(battle => {
        // Skip battles without lead information
        if (!battle.userleads || battle.userleads.length === 0) {
            return;
        }
        
        // For double battles, sort the leads to ensure consistent keys regardless of order
        const userLeadKey = battle.userleads.length > 1 
            ? battle.userleads.sort().join(' + ') 
            : battle.userleads[0];
            
        if (!leadPerformance[userLeadKey]) {
            leadPerformance[userLeadKey] = { wins: 0, appearances: 0 };
        }
        
        leadPerformance[userLeadKey].appearances++;
        
        // Check if it's a win for the user with Bo3 handling
        const isUserWin = parseInt(battle.ratingdiff) > 0 || 
                         (battle.ratingdiff === 'N/A' && battle.isBestOf3 && battle.gameResult === 'win');
        
        if (isUserWin) {
            leadPerformance[userLeadKey].wins++;
        }
    });
    
    const allLeadStats = Object.entries(leadPerformance)
        .map(([lead, stats]) => ({
            name: lead,
            winRate: (stats.wins / stats.appearances) * 100,
            appearances: stats.appearances
        }))
        .sort((a, b) => b.winRate - a.winRate);

    const formatTitle = currentFormat === 'all' ? 'All Formats' : currentFormat;
    
    const newWindow = window.open('', '_blank');
    newWindow.document.write(`
        <html>
        <head>
            <title>Your Lead Pokémon Winrates - ${formatTitle}</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    margin: 20px;
                    background: #f5f5f5;
                }
                .pokemon-list {
                    background: white;
                    padding: 20px;
                    border-radius: 8px;
                    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
                }
                .pokemon-item {
                    display: flex;
                    align-items: center;
                    padding: 8px;
                    border-bottom: 1px solid #eee;
                }
                .pokemon-item:last-child {
                    border-bottom: none;
                }
                .pokemon-icons {
                    display: flex;
                    margin-right: 10px;
                }
                .pokemon-icon {
                    display: inline-block;
                    width: 30px;
                    height: 20px;
                    image-rendering: pixelated;
                    background-image: url('https://play.pokemonshowdown.com/sprites/pokemonicons-sheet.png');
                    background-repeat: no-repeat;
                    margin-right: 2px;
                }
                .pokemon-name {
                    flex: 1;
                }
                .pokemon-stats {
                    color: #666;
                    font-size: 14px;
                    margin-right: 20px;
                }
                .win-rate {
                    font-weight: bold;
                    width: 80px;
                    text-align: right;
                }
                h1 {
                    color: #333;
                    margin-bottom: 20px;
                }
            </style>
        </head>
        <body>
            <h1>Your Lead Pokémon Winrates - ${formatTitle}</h1>
            <div class="pokemon-list" id="pokemon-list">
                ${allLeadStats.length > 0 ? 
                    allLeadStats
                        .map(lead => `
                            <div class="pokemon-item">
                                <div class="pokemon-icons">
                                    ${lead.name.includes(' + ') 
                                        ? lead.name.split(' + ').map(pokemon => {
                                            const iconData = pkmn.img.Icons.getPokemon(pokemon);
                                            return `<span class="pokemon-icon" style="${iconData.style}" title="${pokemon}"></span>`;
                                          }).join('')
                                        : (() => {
                                            const iconData = pkmn.img.Icons.getPokemon(lead.name);
                                            return `<span class="pokemon-icon" style="${iconData.style}" title="${lead.name}"></span>`;
                                          })()
                                    }
                                </div>
                                <span class="pokemon-name">${lead.name}</span>
                                <span class="pokemon-stats">(${lead.appearances} battle${lead.appearances !== 1 ? 's' : ''})</span>
                                <span class="win-rate">${lead.winRate.toFixed(1)}%</span>
                            </div>
                        `)
                        .join('') :
                    '<div class="no-results">No lead data available for this format.</div>'
                }
            </div>
        </body>
        </html>
    `);
    newWindow.document.close();
}

// Update the event listeners to pass the current format
document.addEventListener('DOMContentLoaded', function() {
    const showAllPokemonButton = document.querySelector('.pokemon-stats .show-all-rates');
    if (showAllPokemonButton) {
        showAllPokemonButton.addEventListener('click', () => {
            chrome.runtime.sendMessage({action: 'fetchBattles'}, (response) => {
                if (response.success) {
                    showAllWinrates(response.battles);
                }
            });
        });
    }
    
    const showAllLeadsButton = document.querySelector('.lead-stats .show-all-rates');
    if (showAllLeadsButton) {
        showAllLeadsButton.addEventListener('click', () => {
            chrome.runtime.sendMessage({action: 'fetchBattles'}, (response) => {
                if (response.success) {
                    showAllLeadWinrates(response.battles);
                }
            });
        });
    }
    
    // Listen for messages from the content script
    window.addEventListener('message', function(event) {
        if (event.data && event.data.battles) {
            // Initialize the page with the received battles
            initializeWithBattles(event.data.battles);
        }
    });
    
    // Check if we need to fetch battles directly
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('fetchData') === 'true') {
        chrome.runtime.sendMessage({action: 'fetchBattles'}, (response) => {
            if (response.success) {
                initializeWithBattles(response.battles);
            } else {
                console.error('Error fetching battles:', response.error);
            }
        });
    }
});

// New function to initialize the page with battles
function initializeWithBattles(receivedBattles) {
    try {
        // Set the battles array
        battles = sortBattles(receivedBattles);
        
        // Process the battles data
        updateFormatList();
        
        const overlay = document.querySelector('.no-battles-overlay');
        if (!battles || battles.length === 0) {
            overlay.style.display = 'block';
        } else {
            overlay.style.display = 'none';
            
            // Add username filter to sidebar if it doesn't exist yet
            if (!document.querySelector('.username-filter')) {
                const usernames = getUniqueUsernames(battles);
                const usernameFilter = createUsernameFilter(usernames);
                const sidebar = document.getElementById('sidebar');
                sidebar.insertBefore(usernameFilter, sidebar.firstChild);
            }
            
            // Add chart controls if they don't exist yet
            if (!document.querySelector('.chart-controls')) {
                const chartControls = createChartControls();
                const chartContainer = document.getElementById('chartContainer');
                chartContainer.parentNode.insertBefore(chartControls, chartContainer);
            }
        }
        
        initialized = true;
    } finally {
        // Hide loading indicator when done
        toggleLoading(false);
    }
}

// Add this helper function to toggle detail sections
function toggleDetailSection(button, section) {
    const isVisible = section.style.display !== 'none';
    
    // First, hide all sections and reset all buttons
    document.querySelectorAll('.battle-detail-section').forEach(s => {
        s.style.display = 'none';
    });
    
    document.querySelectorAll('.battle-detail-button').forEach(b => {
        b.textContent = b.textContent.replace('Hide', 'Show');
    });
    
    // Then, show the clicked section if it was hidden
    if (!isVisible) {
        section.style.display = 'block';
        button.textContent = button.textContent.replace('Show', 'Hide');
    }
}

// Add this function to show/hide the loading indicator
function toggleLoading(show) {
    isLoading = show;
    const loadingOverlay = document.querySelector('.loading-overlay');
    if (loadingOverlay) {
        loadingOverlay.style.display = show ? 'flex' : 'none';
    }
}

function exportBattles() {
    // Show loading indicator
    toggleLoading(true);
    
    // Fetch all battles from the database
    chrome.runtime.sendMessage({action: 'fetchBattles'}, function(response) {
        if (response.success) {
            const battles = response.battles;
            
            if (battles.length === 0) {
                alert('No battles to export.');
                toggleLoading(false);
                return;
            }
            
            // Create a JSON file with the battle data
            const dataStr = JSON.stringify(battles, null, 2);
            const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
            
            // Create a timestamp for the filename
            const date = new Date();
            const timestamp = date.toISOString().replace(/[:.]/g, '-').split('T')[0];
            
            // Create a download link and trigger the download
            const exportFileDefaultName = `pokemon-showdown-battles-${timestamp}.json`;
            
            const linkElement = document.createElement('a');
            linkElement.setAttribute('href', dataUri);
            linkElement.setAttribute('download', exportFileDefaultName);
            linkElement.click();
            
            toggleLoading(false);
        } else {
            console.error('Error fetching battles for export:', response.error);
            alert('Error exporting battles. Please try again.');
            toggleLoading(false);
        }
    });
}

function importBattles() {
    // Create a file input element
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json';
    
    // Handle file selection
    fileInput.addEventListener('change', function(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        // Show loading indicator
        toggleLoading(true);
        
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                // Parse the JSON data
                const importedBattles = JSON.parse(e.target.result);
                
                if (!Array.isArray(importedBattles)) {
                    throw new Error('Invalid file format. Expected an array of battles.');
                }
                
                // Validate the imported data structure
                if (importedBattles.length > 0) {
                    const requiredFields = ['content', 'format', 'user', 'opponent', 'timestamp'];
                    const firstBattle = importedBattles[0];
                    
                    for (const field of requiredFields) {
                        if (!(field in firstBattle)) {
                            throw new Error(`Invalid battle data: missing required field "${field}"`);
                        }
                    }
                }
                
                // Confirm with the user
                const confirmImport = confirm(`This will import ${importedBattles.length} battles. Continue?`);
                if (!confirmImport) {
                    toggleLoading(false);
                    return;
                }
                
                // Send the battles to the background script for import
                chrome.runtime.sendMessage(
                    {action: 'importBattles', battles: importedBattles}, 
                    function(response) {
                        if (response.success) {
                            const message = `Import complete: ${response.count} battles imported` + 
                                (response.duplicates > 0 ? `, ${response.duplicates} duplicates skipped.` : '.');
                            
                            alert(message);
                            
                            // Only reload if we actually imported something
                            if (response.count > 0) {
                                // Refresh the page to show the imported battles
                                window.location.reload();
                            } else {
                                toggleLoading(false);
                            }
                        } else {
                            alert(`Error importing battles: ${response.error}`);
                            console.error('Import error:', response.error);
                            toggleLoading(false);
                        }
                    }
                );
            } catch (error) {
                alert(`Error processing import file: ${error.message}`);
                console.error('Import processing error:', error);
                toggleLoading(false);
            }
        };
        
        reader.onerror = function() {
            alert('Error reading the file');
            toggleLoading(false);
        };
        
        // Read the file as text
        reader.readAsText(file);
    });
    
    // Trigger the file selection dialog
    fileInput.click();
}

/**
 * Checks and shows the feature notification for new versions
 * Shows a patchlog of all updates with the newest on top
 */
function checkAndShowFeatureNotification() {
    // Current extension version - update this when releasing new versions
    const currentVersion = "1.2.6";
    
    // Get the last version the user saw notes for
    const lastSeenVersion = localStorage.getItem('lastSeenVersion') || "0.0.0";
    
    // Only show if there's a new version the user hasn't seen
    if (lastSeenVersion !== currentVersion) {
        // Define patchlog entries - newest first
        const patchlog = [
            {
                version: "1.2.6",
                title: "Version 1.2.6",
                date: "20 June 2025",
                changes: [
                    "Fixed issues in team parsing for older formats (Gen 1 to Gen 4)"
                ]
            },
            {
                version: "1.2.5",
                title: "Version 1.2.5",
                date: "13 May 2025",
                changes: [
                    "Added copy button to team sheet view",
                    "Fixed previous held item bug in team sheet creation",
                    "Fixed issues in battle parsing with special characters in usernames",
                    "Fixed issues with datetime format in rating chart"
                ]
            },
            {
                version: "1.2.4",
                title: "Version 1.2.4",
                date: "25 April 2025",
                changes: [
                    "New feature: Automatic Replay Saving - Turn on this option in the settings menu and new battles will have a link to the replay.",
                    "Minor visual improvements and bug fixes",
                ]
            },
            {
                version: "1.2.3",
                title: "Version 1.2.3",
                date: "24 February 2025",
                changes: [
                    "Added delete battle functionality",
                    "Improved Bo3 battles handling",
                ]
            },
            {
                version: "1.2.2",
                title: "Version 1.2.2",
                date: "11 February 2025",
                changes: [
                    "Added import & export battle functionality"
                ]
            },
        ];
        
        // Show the notification
        const notificationElement = document.querySelector('.feature-notification');
        const notificationContent = document.querySelector('.notification-content');
        
        // Clear existing content
        notificationContent.innerHTML = '';
        
        // Create header
        const header = document.createElement('h2');
        header.textContent = 'What\'s New';
        notificationContent.appendChild(header);
        
        // Create scrollable patchlog container
        const patchlogContainer = document.createElement('div');
        patchlogContainer.classList.add('patchlog-container');
        patchlogContainer.style.maxHeight = '300px';
        patchlogContainer.style.overflowY = 'auto';
        patchlogContainer.style.marginBottom = '15px';
        patchlogContainer.style.padding = '10px';
        patchlogContainer.style.border = '1px solid #eee';
        patchlogContainer.style.borderRadius = '5px';
        
        // Add version entries
        patchlog.forEach(entry => {
            const versionEntry = document.createElement('div');
            versionEntry.classList.add('version-entry');
            versionEntry.style.marginBottom = '20px';
            
            // Version header
            const versionHeader = document.createElement('h3');
            versionHeader.style.margin = '0 0 5px 0';
            versionHeader.style.display = 'flex';
            versionHeader.style.justifyContent = 'space-between';
            versionHeader.style.alignItems = 'center';
            
            const versionTitle = document.createElement('span');
            versionTitle.textContent = entry.title;
            versionHeader.appendChild(versionTitle);
            
            const versionDate = document.createElement('span');
            versionDate.textContent = entry.date;
            versionDate.style.fontSize = '12px';
            versionDate.style.fontWeight = 'normal';
            versionDate.style.opacity = '0.7';
            versionHeader.appendChild(versionDate);
            
            versionEntry.appendChild(versionHeader);
            
            // Fix the bullet point alignment and spacing issues
            const changesList = document.createElement('ul');
            changesList.style.margin = '8px 0';
            changesList.style.paddingLeft = '20px'; // Reduced padding
            changesList.style.listStylePosition = 'outside'; // Ensure bullets are outside the text block
            
            entry.changes.forEach(change => {
                const changeItem = document.createElement('li');
                changeItem.textContent = change;
                changeItem.style.margin = '5px 0';
                changeItem.style.paddingLeft = '0'; // No extra padding after the bullet
                changeItem.style.textAlign = 'left'; // Ensure text is left-aligned
                changesList.appendChild(changeItem);
            });
            
            versionEntry.appendChild(changesList);
            
            // Highlight newest version
            if (entry.version === currentVersion) {
                versionEntry.style.backgroundColor = 'rgba(76, 175, 80, 0.1)';
                versionEntry.style.padding = '10px';
                versionEntry.style.borderRadius = '5px';
                // Add a subtle border to make the new version stand out more
                versionEntry.style.border = '1px solid rgba(76, 175, 80, 0.3)';
            }
            
            patchlogContainer.appendChild(versionEntry);
        });
        
        notificationContent.appendChild(patchlogContainer);
        
        // Add close button
        const closeButton = document.createElement('button');
        closeButton.id = 'notification-close';
        closeButton.textContent = 'Got it!';
        closeButton.style.backgroundColor = '#4CAF50';
        closeButton.style.color = 'white';
        closeButton.style.border = 'none';
        closeButton.style.padding = '10px 20px';
        closeButton.style.borderRadius = '5px';
        closeButton.style.cursor = 'pointer';
        closeButton.style.fontSize = '16px';
        closeButton.style.transition = 'background-color 0.2s';
        
        // Handle close button hover state
        closeButton.addEventListener('mouseenter', () => {
            closeButton.style.backgroundColor = '#45a049';
        });
        
        closeButton.addEventListener('mouseleave', () => {
            closeButton.style.backgroundColor = '#4CAF50';
        });
        
        notificationContent.appendChild(closeButton);
        
        // Show notification
        notificationElement.style.display = 'flex';
        
        // Event listener for close button
        closeButton.addEventListener('click', () => {
            notificationElement.style.display = 'none';
            
            // Update lastSeenVersion in localStorage
            localStorage.setItem('lastSeenVersion', currentVersion);
        });
        
        // Apply dark mode if needed
        const isDarkMode = document.body.classList.contains('dark-mode');
        if (isDarkMode) {
            applyDarkModeToPatchlog(patchlogContainer);
        }
    }
}

/**
 * Applies dark mode styling to the patchlog elements
 */
function applyDarkModeToPatchlog(patchlogContainer) {
    patchlogContainer.style.border = '1px solid #444';
    patchlogContainer.style.backgroundColor = '#2a2a2a';
    
    // Apply dark mode to the newest version highlight
    const newestVersion = patchlogContainer.querySelector('.version-entry[style*="background-color"]');
    if (newestVersion) {
        newestVersion.style.backgroundColor = 'rgba(76, 175, 80, 0.2)';
        newestVersion.style.border = '1px solid rgba(76, 175, 80, 0.4)';
    }
}

// Add this function to delete a battle and refresh the page
function deleteBattle(battleId) {
    // Show loading indicator
    toggleLoading(true);
    
    // Send message to background script to delete the battle
    chrome.runtime.sendMessage({action: 'deleteBattle', battleId: battleId}, function(response) {
        if (response && response.success) {
            // Refresh the page after successful deletion
            window.location.reload();
        } else {
            // Hide loading indicator and show error message
            toggleLoading(false);
            alert('Error deleting battle. Please try again.');
            console.error('Error deleting battle:', response ? response.error : 'Unknown error');
        }
    });
}

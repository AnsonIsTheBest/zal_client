(function() {
    const DB_NAME = 'pokemon_battles_db';
    const DB_VERSION = 1;
    const STORE_NAME = 'battles';

    // Open (or create) IndexedDB database
    function openDatabase() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
                }
            };

            request.onsuccess = (event) => {
                resolve(event.target.result);
            };

            request.onerror = (event) => {
                reject(event.target.error);
            };
        });
    }

    // Save battle content to IndexedDB
    async function saveBattleContentToDB(battleContent, battleFormat, opponentTeamRandomNew, ownTeam, battleObject, battleRoomId) {
        const db = await openDatabase();
        
        const revealed_team = parseBattleObject(battleObject);
        const username = extractUsername();
        const opponentName = extractOpponentName(battleContent, username, battleObject);
        const [opponentRating, oldRating, newRating, formattedDifference] = extractRatings(battleContent, username, opponentName);
        const opponentTeam = extractOpponentTeam(battleContent, opponentName);
        const userTeam = extractUserTeam(battleContent, username);
        const userPokemonBrought = extractPokemonBrought(battleContent);
        const opponentPokemonBrought = extractPokemonBroughtOpponent(battleContent, opponentName);
        const { userLeads, opponentLeads } = extractLeads(battleContent);
        const opponentTeamRandom = opponentTeamRandomNew.length > 0
            ? opponentTeamRandomNew
            : (battleFormat.includes('Random') ? extractOpponentTeamRandom(battleContent, opponentName) : []);

        // Extract Best of 3 information
        const { isBestOf3, gameNumber, gameWinner, gameResult } = extractBestOf3Info(battleContent, username, opponentName);

        // Create replay URL from battle room ID
        let replayUrl = "No replay saved";
        if (battleRoomId) {
            // Check local storage for autoSave setting
            try {
                const result = await new Promise(resolve => 
                    chrome.storage.local.get({autoSave: false}, resolve)
                );
                
                if (result.autoSave === true) {
                    // Extract the battle ID without the "room-battle-" prefix
                    const battleId = battleRoomId.replace('room-battle-', '');
                    replayUrl = `https://replay.pokemonshowdown.com/${battleId}`;
                    console.log("Created replay URL:", replayUrl);
                } else {
                    console.log("Always Save Replays is disabled, not creating replay URL");
                }
            } catch (error) {
                console.error("Error reading autoSave setting:", error);
            }
        } else {
            console.log("No battleRoomId provided, cannot create replay URL");
        }

        const battleData = {
            content: battleContent,
            format: battleFormat,
            user: username,
            userrating_old: oldRating,
            userrating_new: newRating,   
            ratingdiff: formattedDifference,
            opponent: opponentName,
            opponentrating: opponentRating,
            opponentteam: opponentTeam,
            opponentteam_random: opponentTeamRandom,
            userteam: userTeam,
            userteam_new: ownTeam,
            userpokemon_brought: userPokemonBrought,
            opponentpokemon_brought: opponentPokemonBrought,
            userleads: userLeads,
            opponentleads: opponentLeads,
            battleObject: battleObject,
            revealedteam: revealed_team,
            // Add Best of 3 properties
            isBestOf3: isBestOf3,
            gameNumber: gameNumber,
            gameWinner: gameWinner,
            gameResult: gameResult,
            replayUrl: replayUrl,
            timestamp: new Date().toLocaleString(undefined, {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
            }),
            timestampUTC: new Date().toISOString()
        };
    
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage({action: 'saveBattle', battleData: battleData}, (response) => {
                if (response.success) {
                    console.log('Battle saved to IndexedDB:', battleData);
                    resolve();
                } else {
                    console.error('Error saving battle:', response.error);
                    reject(new Error(response.error));
                }
            });
        });
    }

    function createSaveButton(battleRoomId) {
        const button = document.createElement('button');
        button.className = 'ps-save-battle-button';
        button.addEventListener('click', () => saveAndCloseBattle(battleRoomId));
        
        const icon = document.createElement('img');
        icon.src = chrome.runtime.getURL('icons/icon32.png');
        icon.className = 'button-icon';
        
        const text = document.createElement('span');
        text.textContent = 'Save & Close Battle';
        
        button.appendChild(icon);
        button.appendChild(text);
        return button;
    }

    function createStatsButton() {
        const button = document.createElement('button');
        button.innerText = 'Battle History';
        button.className = 'ps-stats-button';
        button.addEventListener('click', openStatsPage);
        return button;
    }

    function parseBattleObject(battleObject) {
        let result = "";
        
        // Process up to 6 Pokémon
        for (let i = 0; i < 6; i++) {
            // Check if this Pokémon exists in the battle object
            if (i < battleObject.length) {
                const pokemon = battleObject[i];
                
                // Extract required values, defaulting to "Not revealed" for empty strings
                const speciesForme = pokemon.speciesForme || "Not revealed";
                
                // Use prevItem if available, otherwise fall back to item
                const itemValue = pokemon.prevItem && pokemon.prevItem !== "" ? pokemon.prevItem : pokemon.item;
                const item = itemValue === "" ? "Not revealed" : (itemValue || "Not revealed");
                
                const ability = pokemon.ability === "" ? "Not revealed" : (pokemon.ability || "Not revealed");
                const teraType = pokemon.teraType === "" ? "Not revealed" : (pokemon.teraType || "Not revealed");
                
                // Process moveTrack
                let moves = [];
                if (Array.isArray(pokemon.moveTrack)) {
                    // Extract just the move names from moveTrack
                    moves = pokemon.moveTrack.map(moveData => moveData[0]);
                }
                
                // Ensure we have exactly 4 moves, filling with "Not revealed" if needed
                while (moves.length < 4) {
                    moves.push("Not revealed");
                }
                
                // Format according to the specified structure
                result += `${speciesForme} @ ${item}\n`;
                result += `Ability: ${ability}\n`;
                result += `Tera Type: ${teraType}\n`;
                result += `- ${moves[0]}\n`;
                result += `- ${moves[1]}\n`;
                result += `- ${moves[2]}\n`;
                result += `- ${moves[3]}\n\n`;
            } else {
                // Add a "Not revealed" Pokémon for missing slots
                result += `Not revealed @ Not revealed\n`;
                result += `Ability: Not revealed\n`;
                result += `Tera Type: Not revealed\n`;
                result += `- Not revealed\n`;
                result += `- Not revealed\n`;
                result += `- Not revealed\n`;
                result += `- Not revealed\n\n`;
            }
        }
        
        return result;
    }

    function extractFormat(battleContent) {
        // First try the original method with newlines
        const lines = battleContent.split('\n');
        const formatIndex = lines.findIndex(line => line.startsWith('Format:'));
        
        if (formatIndex !== -1 && formatIndex + 1 < lines.length) {
            const nextLine = lines[formatIndex + 1].trim();
            if (nextLine) {
                return nextLine;
            }
        }
        
        // If that fails, try to extract format from a string without newlines
        const formatMatch = battleContent.match(/Format:\s+(.*?)(?:Rated|Unrated)/i);
        if (formatMatch && formatMatch[1]) {
            return formatMatch[1].trim();
        }
        
        return 'Unknown Format';
    }

    function extractUsername() {
        const usernameElement = document.querySelector('.username');
        if (usernameElement) {
            const username = usernameElement.getAttribute('data-name');
            return username.slice(1);
        } else {
            console.error('Username element not found.');
            return null;
        }
    }

    function extractOpponentName(battleContent, username, battleObject) {
        // If we have a battle object, use it to get the opponent's name
        if (battleObject && battleObject.length > 0) {
            // Get the side object from the first Pokemon in the battle object
            const side = battleObject[0].side;
            
            // If we have the side object, we can get both player names
            if (side && side.name && side.foe && side.foe.name) {
                // The side.name is the name of the player on this side
                // The side.foe.name is the name of the opponent
                
                // Return the name that doesn't match the username
                if (side.name !== username) {
                    return side.name;
                } else {
                    return side.foe.name;
                }
            }
        }
        
        // Fallback to the original method if battle object doesn't have the required data
        const battleStartLine = battleContent.split('\n').find(line => line.startsWith('Battle started between'));
        if (battleStartLine) {
            const playerNames = battleStartLine
                .replace('Battle started between', '')
                .replace('!', '')
                .trim()
                .split(' and ')
                .map(name => name.replace(/^☆\s*/, '').trim());
            return playerNames.find(name => name !== username) || 'Unknown Opponent';
        }

        // If first method fails, check the join message in the first two lines
        const lines = battleContent.split('\n');
        const joinLine = lines.slice(0, 2).find(line => line.includes('joined'));
        if (joinLine) {
            const players = joinLine
                .replace(' joined', '')
                .split(' and ')
                .map(name => name.replace(/^☆\s*/, '').trim());
            return players.find(name => name !== username) || 'Unknown Opponent';
        }

        return 'Unknown Opponent';
    }
    
    function extractRatings(battleContent, username, opponentName) {
        // First try the original method with newlines
        const lines = battleContent.split('\n');
        const oppRatingStartLine = lines.find(line => line.startsWith(`${opponentName}'s rating: `));
        const userRatingStartLine = lines.find(line => line.startsWith(`${username}'s rating: `));

        // If line-by-line approach worked
        if (oppRatingStartLine && userRatingStartLine) {
            const opponentsRating = oppRatingStartLine.replace(`${opponentName}'s rating: `, '');
            const ratingOpponent = opponentsRating.substring(0, 4);
            const userRating = userRatingStartLine.replace(`${username}'s rating: `, '');
            const [oldRatingStr, newRatingStr] = userRating.split('→').map(rating => rating.trim());
            const oldRating = parseInt(oldRatingStr, 10);
            const newRating = parseInt(newRatingStr, 10);
            const difference = newRating - oldRating;
            const formattedDifference = (difference >= 0 ? '+' : '') + difference;

            return [ratingOpponent, oldRating, newRating, formattedDifference];
        }

        // If that fails, try regex for content without newlines
        // Escape special characters in names for regex
        const escapedUsername = username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const escapedOpponentName = opponentName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        // Pattern for user rating
        const userRatingPattern = new RegExp(`${escapedUsername}'s rating: (\\d+) → (\\d+)\\(([+-]\\d+)`, 'i');
        const userRatingMatch = battleContent.match(userRatingPattern);

        // Pattern for opponent rating
        const oppRatingPattern = new RegExp(`${escapedOpponentName}'s rating: (\\d+)`, 'i');
        const oppRatingMatch = battleContent.match(oppRatingPattern);

        if (userRatingMatch && oppRatingMatch) {
            const oldRating = parseInt(userRatingMatch[1], 10);
            const newRating = parseInt(userRatingMatch[2], 10);
            const formattedDifference = userRatingMatch[3];
            const ratingOpponent = oppRatingMatch[1].substring(0, 4);

            return [ratingOpponent, oldRating, newRating, formattedDifference];
        }

        return ['N/A', 'N/A', 'N/A', 'N/A'];
    }

    function extractOpponentTeam(battleContent, opponentName) {
        const lines = battleContent.split('\n');
        const teamLine = lines.find(line => line.startsWith(`${opponentName}'s team:`));
        if (teamLine) {
            return lines[lines.indexOf(teamLine) + 1].trim();
        }
        return 'Team not visible';
    }

    function extractUserTeam(battleContent, username) {
        const lines = battleContent.split('\n');
        const teamLine = lines.find(line => line.startsWith(`${username}'s team:`));
        if (teamLine) {
            return lines[lines.indexOf(teamLine) + 1].trim();
        }
        return 'Team not visible';
    }

    function extractPokemonBrought(battleContent) {
        const lines = battleContent.split('\n');
        const pokemonSet = new Set();
        const userTeamArray = extractUserTeam(battleContent, extractUsername()).split(' / ');
        
        const pattern = /Go! ([^!]+)!/;
        
        lines.forEach(line => {
            const match = line.match(pattern);
            if (match) {
                let pokemonName = match[1].trim();
                
                // Check if the pokemon has a nickname format: "Nickname (ActualName)"
                const nicknameMatch = pokemonName.match(/^.+\((.+)\)$/);
                if (nicknameMatch) {
                    const actualName = nicknameMatch[1].trim();
                    // Only use the actual name if it exists in the team
                    if (userTeamArray.includes(actualName)) {
                        pokemonName = actualName;
                    }
                }
                
                pokemonSet.add(pokemonName);
            }
        });
        
        return Array.from(pokemonSet);
    }

    function extractPokemonBroughtOpponent(battleContent, opponentName) {
        const lines = battleContent.split('\n');
        const pokemonSet = new Set();
        const opponentTeamArray = extractOpponentTeam(battleContent, opponentName).split(' / ');
        
        // Escape special regex characters in the opponent's name
        const escapedOpponentName = opponentName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const pattern = new RegExp(`${escapedOpponentName} sent out ([^!]+)!`);
        
        lines.forEach(line => {
            const match = line.match(pattern);
            if (match) {
                let pokemonName = match[1].trim();
                
                // Check if the pokemon has a nickname format: "Nickname (ActualName)"
                const nicknameMatch = pokemonName.match(/^.+\((.+)\)$/);
                if (nicknameMatch) {
                    const actualName = nicknameMatch[1].trim();
                    // Only use the actual name if it exists in the team
                    if (opponentTeamArray.includes(actualName)) {
                        pokemonName = actualName;
                    }
                }
                
                pokemonSet.add(pokemonName);
            }
        });
        
        return Array.from(pokemonSet);
    }

    function extractOpponentTeamRandom(battleContent, opponentName) {
        const lines = battleContent.split('\n');
        const pokemonSet = new Set();
        
        // Escape special regex characters in the opponent's name
        const escapedOpponentName = opponentName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        
        // Pattern to match both "sent out" and "dragged out" scenarios
        const patterns = [
            new RegExp(`${escapedOpponentName} sent out ([^!]+)!`),
            new RegExp(`([^!]+) was dragged out!`)  // For moves like Roar/Whirlwind
        ];
        
        lines.forEach(line => {
            for (const pattern of patterns) {
                const match = line.match(pattern);
                if (match) {
                    let pokemonName = match[1].trim();
                    
                    // Check if the pokemon has a nickname format: "Nickname (ActualName)"
                    const nicknameMatch = pokemonName.match(/^.+\((.+)\)$/);
                    if (nicknameMatch) {
                        pokemonName = nicknameMatch[1].trim();
                    }
                    
                    pokemonSet.add(pokemonName);
                }
            }
        });
        
        return Array.from(pokemonSet);
    }

    function extractLeads(battleContent) {
        const lines = battleContent.split('\n').filter(line => line.trim()); // Remove empty lines
        const battleStartIndex = lines.findIndex(line => line.startsWith('Battle started between'));
        if (battleStartIndex === -1) return { userLeads: [], opponentLeads: [] };

        const userLeads = [];
        const opponentLeads = [];
        const username = extractUsername();
        
        // Look at the lines after battle start until we hit a "Turn 1" or forfeit
        for (let i = battleStartIndex + 1; i < lines.length; i++) {
            const line = lines[i].trim();
            
            // Stop if we hit Turn 1 or a forfeit
            if (line.startsWith('Turn 1') || line.includes('forfeited')) {
                break;
            }

            // Extract user's leads (Go! Pokemon!)
            if (line.startsWith('Go!')) {
                let pokemonName = line.replace('Go!', '').replace(/!+$/, '').trim();
                // Check for form in brackets
                const formMatch = pokemonName.match(/^.+\((.+)\)$/);
                if (formMatch) {
                    pokemonName = formMatch[1].trim();
                }
                userLeads.push(pokemonName);
            }
            // Extract opponent's leads (Opponent sent out Pokemon!)
            else if (line.includes('sent out')) {
                // Remove the opponent's name and "sent out" text
                let pokemonName = line.split('sent out')[1].replace(/!+$/, '').trim();
                // Check for form in brackets
                const formMatch = pokemonName.match(/^.+\((.+)\)$/);
                if (formMatch) {
                    pokemonName = formMatch[1].trim();
                }
                opponentLeads.push(pokemonName);
            }
        }

        return { userLeads, opponentLeads };
    }

    async function saveAndCloseBattle(battleRoomId) {
        console.log("ID is the following:", battleRoomId);
        const battleLogSelector = `#${battleRoomId} .battle-log`;
        const battleLogElement = document.querySelector(battleLogSelector);

        if (!battleLogElement) {
            console.log('Battle log element not found!');
            return;
        }

        // Get battle data from the page's window object and wait for it
        const battleObjectPromise = new Promise((resolve) => {
            // Set up a one-time listener for the battle data
            const messageListener = function(event) {
                if (event.source !== window) return;
                
                if (event.data.type && event.data.type === 'FROM_PAGE_BATTLE_DATA') {
                    window.removeEventListener('message', messageListener);
                    resolve(event.data.battleData || null);
                }
            };
            
            window.addEventListener('message', messageListener);
            getBattleDataFromPage();
        });
        
        // Wait for the battle object data
        const battleObject = await battleObjectPromise;
        console.log('Battle object received:', battleObject);
        
        const opponentTeam = [];
        const ownTeam = [];
        
        const parentDiv = document.querySelector(battleLogSelector).parentElement;
        if (!parentDiv) {
            console.log('Parent div not found');
            return { opponentTeam, ownTeam };
        }
        
        // Helper function to clean Pokemon name
        function cleanPokemonName(name) {
            // First, apply all the existing cleaning operations
            let cleanedName = name
                .replace(/\s*\(fainted\)\s*$/, '')
                .replace(/\s*\(active\)\s*$/, '')
                .replace(/\s*\(\d+\.?\d*%\)\s*$/, '')
                .replace(/\s*\(\d+\.?\d*%\|psn\)\s*$/, '')
                .replace(/\s*\(\d+\.?\d*%\|slp\)\s*$/, '')
                .replace(/\s*\(\d+\.?\d*%\|brn\)\s*$/, '')
                .replace(/\s*\(\d+\.?\d*%\|par\)\s*$/, '')
                .replace(/\s*\(\d+\.?\d*%\|tox\)\s*$/, '')
                .replace(/\s*\(slp\)\s*$/, '')
                .replace(/\s*\(brn\)\s*$/, '')
                .replace(/\s*\(par\)\s*$/, '')
                .replace(/\s*\(tox\)\s*$/, '')
                .trim();
        
            // Check if there are still brackets after cleaning
            const bracketMatch = cleanedName.match(/^.*?\((.*?)\)$/);
            if (bracketMatch) {
                // Return the content within brackets (other Pokemon forms)
                return bracketMatch[1];
            }
        
            // If no brackets found, return the cleaned name
            return cleanedName;
        }

        // Find which side (0 or 1) belongs to the opponent
        let opponentSide, userSide;
        const opponentDiv = parentDiv.querySelector('[aria-label="Opponent\'s Team"]');
        
        if (opponentDiv) {
            // Find first Pokemon tooltip to determine the side
            const firstPokemonTooltip = opponentDiv.querySelector('[data-tooltip^="pokemon|"]');
            if (firstPokemonTooltip) {
                // Extract the side number from data-tooltip="pokemon|X|0"
                const tooltipValue = firstPokemonTooltip.getAttribute('data-tooltip');
                opponentSide = tooltipValue.split('|')[1];
                userSide = opponentSide === '0' ? '1' : '0';
                console.log('Determined sides based on opponent tooltip:', { opponentSide, userSide });
            } else {
                console.log('Could not find Pokemon tooltip');
                return;
            }
        } else {
            console.log('Could not find opponent div');
            return;
        }

        // Extract opponent's team using the correct side
        for (let i = 0; i <= 5; i++) {
            const selector = `[data-tooltip="pokemon|${opponentSide}|${i}"]`;
            const targetElement = parentDiv.querySelector(selector);
            
            if (targetElement) {
                const ariaLabel = targetElement.getAttribute('aria-label');
                opponentTeam.push(cleanPokemonName(ariaLabel));
            } else {
                opponentTeam.push("Not revealed");
            }
        }

        // Extract own team using the correct side
        for (let i = 0; i <= 5; i++) {
            const selector = `[data-tooltip="pokemon|${userSide}|${i}"]`;
            const targetElement = parentDiv.querySelector(selector);
            
            if (targetElement) {
                const ariaLabel = targetElement.getAttribute('aria-label');
                ownTeam.push(cleanPokemonName(ariaLabel));
            } else {
                ownTeam.push("Not revealed");
            }
        }
        
        // Give to saveBattleContentToDB function
        const battleContent = battleLogElement.innerText;
        const battleFormat = extractFormat(battleContent);
        await saveBattleContentToDB(battleContent, battleFormat, opponentTeam, ownTeam, battleObject, battleRoomId);

        const mainMenuButton = document.querySelector(`#${battleRoomId} button[name="closeAndMainMenu"]`);
        if (mainMenuButton) {
            mainMenuButton.click();
        } else {
            console.log('Main menu button not found.');
        }
    }

    function openStatsPage() {
        // Open the stats page immediately with a query parameter
        const statsUrl = chrome.runtime.getURL('stats.html?fetchData=true');
        window.open(statsUrl, '_blank');
    }

    function insertSaveButton() {
        const battleRooms = document.querySelectorAll('[id^="room-battle-"]');
        
        battleRooms.forEach(battleRoom => {
            const existingSaveButton = battleRoom.querySelector('.ps-save-battle-button');
            const rematchButton = battleRoom.querySelector('button[name="closeAndRematch"]');

            if (rematchButton && !existingSaveButton) {
                const saveButton = createSaveButton(battleRoom.id);
                
                const newP = document.createElement('p');
                newP.appendChild(saveButton);
                const parentP = rematchButton.closest('p');
                parentP.insertAdjacentElement('afterend', newP);
 
                console.log('Save & Close Battle button inserted for battle room:', battleRoom.id);
            }
        });
    }

    function insertStatsButton() {
        const friendsButton = document.querySelector('button[name="send"][value="/friends"]');

        if (friendsButton && !document.querySelector('.ps-stats-button')) {
            const statsButton = createStatsButton();
            const newP = document.createElement('p');  // Create a new paragraph tag
            newP.appendChild(statsButton);  // Append the button inside the new paragraph

            // friendsButton.parentNode.appendChild(statsButton);
            friendsButton.parentNode.parentNode.insertBefore(newP, friendsButton.parentNode.nextSibling);  // Insert new <p> after the current <p> with Friends button
            console.log('Stats button inserted below Friends button.');
        }
    }

    const observer = new MutationObserver((mutations) => {
        for (let mutation of mutations) {
            if (mutation.type === 'childList') {
                insertSaveButton();
                insertStatsButton();
            }
        }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    insertSaveButton();
    insertStatsButton();

    // Function to access battle data using a more CSP-friendly approach
    function getBattleDataFromPage() {
        // Create a script element to inject
        const scriptURL = chrome.runtime.getURL('page-script.js');
        const script = document.createElement('script');
        script.src = scriptURL;
        script.onload = function() {
            // Remove the script element after it loads
            this.remove();
        };
        
        // Add the script to the page
        (document.head || document.documentElement).appendChild(script);
    }

    // Listen for messages from the injected script
    window.addEventListener('message', function(event) {
        // Only accept messages from the same window
        if (event.source !== window) return;
        
        if (event.data.type && event.data.type === 'FROM_PAGE_BATTLE_DATA') {
            console.log('Battle data received from page:', event.data.battleData || event.data.error);
            // Store the data or use it as needed
        }
    });

    // Function to extract Best of 3 information
    function extractBestOf3Info(battleContent, username, opponentName) {
        const lines = battleContent.split('\n');
        
        // Check if this is a Best of 3 match
        const isBestOf3 = lines.some(line => 
            line.includes('best-of-3') || 
            line.includes('Game 1 of 3') || 
            line.includes('Game 2 of 3') || 
            line.includes('Game 3 of 3') ||
            line.includes('Game 1 of a best-of-3') ||
            line.includes('Next: Game 2 of 3') ||
            line.includes('Next: Game 3 of 3')
        );
        
        if (!isBestOf3) {
            return { isBestOf3: false, gameNumber: null, gameWinner: null, gameResult: null };
        }
        
        // Determine game number
        let gameNumber = 1; // Default to 1
        
        for (const line of lines) {
            if (line.includes('Game 1 of') || line.includes('Game 1 of a best-of-3')) {
                gameNumber = 1;
                break;
            } else if (line.includes('Game 2 of')) {
                gameNumber = 2;
                break;
            } else if (line.includes('Game 3 of')) {
                gameNumber = 3;
                break;
            }
        }

        // Determine the winner of this specific game
        let gameWinner = null;
        const userWonLine = lines.find(line => line === `${username} won the battle!`);
        const opponentWonLine = lines.find(line => line === `${opponentName} won the battle!`);
        
        if (userWonLine) {
            gameWinner = username;
        } else if (opponentWonLine) {
            gameWinner = opponentName;
        }
        
        // Determine the result (win/loss) for the current user
        let gameResult = null;
        if (gameWinner === username) {
            gameResult = 'win';
        } else if (gameWinner === opponentName) {
            gameResult = 'loss';
        }
        
        return { isBestOf3, gameNumber, gameWinner, gameResult };
    }

    // Variable to track if script is currently injected
    let isScriptInjected = false;
    let injectedScript = null;

    // Function to inject external script that will access the page's javascript context
    function injectMinimalAutoReplayScript() {
        // If script is already injected, don't inject again
        if (isScriptInjected) {
            console.log("Minimal Auto Replay: Script already injected, skipping");
            return;
        }

        console.log("Minimal Auto Replay: Injecting script into page context...");
        
        // Create a script element that points to an external file
        const script = document.createElement('script');
        script.src = chrome.runtime.getURL('minimal-replay.js');
        script.id = 'minimal-auto-replay-script';
        
        // Add the script to the page
        (document.head || document.documentElement).appendChild(script);
        
        // Store reference to the injected script
        injectedScript = script;
        isScriptInjected = true;
        
        // Clean up after the script loads
        script.onload = function() {
            console.log("Minimal Auto Replay: External script loaded.");
        };
        
        // Handle load errors
        script.onerror = function(error) {
            console.error("Minimal Auto Replay: Failed to load external script:", error);
            isScriptInjected = false;
            injectedScript = null;
        };
    }

    // Function to remove the injected script
    function removeMinimalAutoReplayScript() {
        if (!isScriptInjected || !injectedScript) {
            console.log("Minimal Auto Replay: No script to remove");
            return;
        }

        console.log("Minimal Auto Replay: Removing script from page context...");
        
        // Send cleanup message to the page before removing the script
        window.postMessage({ type: 'MINIMAL_REPLAY_CLEANUP' }, '*');
        
        // Give the cleanup message a moment to process
        setTimeout(() => {
            // Remove the script from the page
            injectedScript.remove();
            
            // Reset tracking variables
            isScriptInjected = false;
            injectedScript = null;

            console.log("Minimal Auto Replay: Script removed");
        }, 100); // Wait 100ms to ensure the cleanup message is processed
    }

    // Function to check autoSave setting and inject/remove script accordingly
    function checkAutoSaveAndUpdateScript() {
        console.log("Minimal Auto Replay: Checking Always Save Replays setting...");
        
        chrome.storage.local.get({autoSave: false}, function(result) {
            if (result.autoSave === true) {
                console.log("Minimal Auto Replay: Always Save Replays enabled, injecting script if needed");
                injectMinimalAutoReplayScript();
            } else {
                console.log("Minimal Auto Replay: Always Save Replays disabled, removing script if needed");
                removeMinimalAutoReplayScript();
            }
        });
    }
    
    // Listen for changes to autoSave setting
    chrome.storage.onChanged.addListener(function(changes, namespace) {
        if (namespace === 'local' && changes.autoSave) {
            console.log("Minimal Auto Replay: Always Save Replays setting changed from", 
                changes.autoSave.oldValue, "to", changes.autoSave.newValue);
            checkAutoSaveAndUpdateScript();
        }
    });
    
    // Check autoSave setting on startup after a short delay to let the page load
    setTimeout(checkAutoSaveAndUpdateScript, 1000);
    })();

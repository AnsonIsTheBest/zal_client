// content.js - Minimal Pokemon Showdown Auto Replay Saver with Popup Suppression
// This script runs in the page context to access Pokémon Showdown's app object
(function() {
    // Object to track battle room states: 'ongoing' or 'finished'
    const _rooms = {};

    // Debug flag - set to true for verbose logging
    const DEBUG = true; // Set to false to reduce console noise

    // Store original functions for cleanup
    let _originalAppReceive = null;
    let _originalAppSend = null;

    // Helper function for debug logging
    function debugLog(...args) {
        if (DEBUG) {
            console.log('[MinimalAutoReplay DEBUG]', ...args);
        }
    }

    // Function to clean up and restore original handlers
    function cleanup() {
        if (typeof app !== 'undefined' && app) {
            if (_originalAppReceive) {
                console.log("Minimal Auto Replay: Restoring original app.receive handler");
                app.receive = _originalAppReceive;
                _originalAppReceive = null;
            }
            
            if (_originalAppSend) {
                console.log("Minimal Auto Replay: Restoring original app.send handler");
                app.send = _originalAppSend;
                _originalAppSend = null;
            }
            
            // Remove the global saveReplay function
            if (window.saveReplay) {
                delete window.saveReplay;
                console.log("Minimal Auto Replay: Removed global saveReplay function");
            }
            
            // Clear rooms tracking
            Object.keys(_rooms).forEach(key => delete _rooms[key]);
            
            console.log("Minimal Auto Replay: Cleanup complete");
        }
    }

    // Listen for cleanup message from content script
    window.addEventListener('message', function(event) {
        // Only accept messages from the same window
        if (event.source !== window) return;
        
        if (event.data.type && event.data.type === 'MINIMAL_REPLAY_CLEANUP') {
            console.log("Minimal Auto Replay: Received cleanup request");
            cleanup();
        }
    });

    function initializeHelper() {
        // Check if app is ready
        if (typeof app !== 'undefined' && app &&
            typeof app.receive === 'function' &&
            typeof app.send === 'function' &&
            app.user && app.user.attributes && app.user.attributes.name) {

            console.log("Minimal Auto Replay: Found app object. Initializing...");
            debugLog("Current username:", app.user.attributes.name);

            // Store original functions
            _originalAppReceive = app.receive.bind(app);
            _originalAppSend = app.send.bind(app);
            const currentUsername = app.user.attributes.name;

            // --- Override app.receive ---
            app.receive = (data) => {
                // Check for the specific replay uploaded popup FIRST
                if (data && typeof data === 'string' && data.includes('|popup||html|<p>Your replay has been uploaded!')) {
                    console.log("Minimal Auto Replay: Replay upload popup detected!");
                    const urlMatch = data.match(/https:\/\/replay\.pokemonshowdown\.com\/[^"]+/);
                    if (urlMatch) {
                        const url = urlMatch[0];
                        const parts = url.split('/');
                        if (parts.length > 0 && parts[parts.length - 1].includes('-')) {
                            const battleId = parts[parts.length - 1];
                            const roomId = `battle-${battleId}`;
                            console.log(`Minimal Auto Replay: Found room ID from URL: ${roomId}`);
                            debugLog("_rooms status before processing popup:", _rooms);

                            // Check if WE marked this room as finished (meaning we triggered the save)
                            if (_rooms[roomId] === "finished") {
                                console.log(`Minimal Auto Replay: Suppressing popup and processing URL: ${url}`);

                                // *** ACTION: Process the URL here ***
                                console.log(`Minimal Auto Replay: Replay URL (popup suppressed): ${url}`);

                                // Clean up tracking
                                delete _rooms[roomId];
                                debugLog("Updated _rooms after processing suppressed popup:", _rooms);

                                // *** IMPORTANT: DO NOT CALL _originalAppReceive(data) HERE ***
                                // By returning here, we prevent the original handler from showing the popup.
                                return; // Exit the function for this handled message
                            } else {
                                // Room wasn't marked as finished by us (e.g., manual save, or state error)
                                // Let the original handler process it (show the popup)
                                console.log(`Minimal Auto Replay: Room ${roomId} not marked as 'finished', letting original handler show popup.`);
                                _originalAppReceive(data); // Call original handler
                            }
                        } else {
                            // Couldn't parse room ID, let original handler process
                             console.warn("Minimal Auto Replay: Could not determine roomId from URL, letting original handler process popup.");
                            _originalAppReceive(data); // Call original handler
                        }
                    } else {
                        // Couldn't extract URL, let original handler process
                        console.warn("Minimal Auto Replay: Detected replay popup but failed to extract URL, letting original handler process.");
                        _originalAppReceive(data); // Call original handler
                    }
                } else {
                    // --- This message is NOT the replay upload popup ---

                    // Call the original handler for all other messages FIRST
                    _originalAppReceive(data);

                    // --- Now process other relevant messages (init, win) ---
                    if (data && typeof data === 'string' && data.startsWith('>')) {
                        const nlIndex = data.indexOf('\n');
                        if (nlIndex > 1) {
                            const roomId = data.slice(1, nlIndex);

                            if (roomId.startsWith('battle-')) {
                                // Debug log for all battle messages in this 'else' block
                                debugLog("Battle room message received for:", roomId);

                                // Track battle initialization
                                if (data.includes("|init|battle")) {
                                    debugLog("⚔️ Battle initialization detected in:", roomId);
                                    const playerLines = data.split('\n').filter(line => line.includes("|player|"));
                                     debugLog("Player lines found:", playerLines);
                                     const normalizedUsername = currentUsername.toLowerCase();
                                     // Check if username appears in player lines
                                     const isUserInBattle = playerLines.some(line => {
                                         const lowercaseLine = line.toLowerCase();
                                         // Basic check, may need refinement depending on exact Showdown formats
                                         return lowercaseLine.includes(`|${normalizedUsername}|`) || lowercaseLine.includes(`|${normalizedUsername}]|`);
                                     });

                                    if (isUserInBattle) {
                                        // Only track if not already tracked (handles potential duplicate init messages)
                                        if (!_rooms[roomId]) {
                                            console.log(`Minimal Auto Replay: Started tracking user's battle: ${roomId}`);
                                            _rooms[roomId] = "ongoing";
                                            debugLog("Updated _rooms:", _rooms);
                                        } else {
                                             debugLog(`Room ${roomId} already tracked with status: ${_rooms[roomId]}`);
                                        }
                                    } else {
                                         debugLog(`User ${currentUsername} not found in player lines for ${roomId}, not tracking.`);
                                    }
                                }

                                // Detect win condition
                                if (data.includes("|win|")) {
                                     debugLog("🏆 Win detected in:", roomId, "Win line:", data.split('\n').find(line => line.includes('|win|')));
                                     debugLog(`Win check for ${roomId}: Room tracked? ${!!_rooms[roomId]}, Status: ${_rooms[roomId]}`);

                                    // Save if ongoing OR untracked (robustness for missed init)
                                    if (_rooms[roomId] === "ongoing" || !_rooms[roomId]) {
                                        console.log(`Minimal Auto Replay: Win detected in ${roomId}. Saving replay...`);
                                        try {
                                            debugLog("Calling /savereplay for", roomId);
                                            _originalAppSend("/savereplay", roomId);
                                            _rooms[roomId] = "finished"; // Mark as finished AFTER sending save request
                                            debugLog("Updated _rooms after win save request:", _rooms);
                                        } catch (err) {
                                            console.error("Error saving replay on win:", err);
                                            // Optional: Add fallback app.uploadReplay(app.rooms[roomId].battle) here if needed
                                        }
                                    } else {
                                        // This case (_rooms[roomId] === "finished") might occur if forfeit happened
                                        // right before win message processed, or due to timing issues.
                                        debugLog(`Room ${roomId} already marked as 'finished', not saving again on win.`);
                                    }
                                }
                            } // end if startsWith('battle-')
                        } // end if nlIndex > 1
                    } // end if startsWith('>')
                } // end else (not the replay popup message)
            }; // --- End of app.receive override ---


            // --- Override app.send ---
            app.send = (data, room) => {
                // Extra debug for all sends to battle rooms
                if (room && room.startsWith('battle-')) {
                    debugLog(`Send to battle room ${room}:`, data);
                }

                // Call original first
                // Store the result in case the original function returns something useful (though unlikely needed here)
                const result = _originalAppSend(data, room);

                // Check for forfeit in an ongoing, tracked battle
                if (room && data === "/forfeit" && _rooms[room] === "ongoing") {
                    console.log(`Minimal Auto Replay: Forfeit detected in ${room}. Saving replay...`);
                    try {
                         debugLog("Calling /savereplay for forfeit in", room);
                        _originalAppSend("/savereplay", room); // Send save command
                        _rooms[room] = "finished";    // Mark as finished
                        debugLog("Updated _rooms after forfeit:", _rooms);
                    } catch (err) {
                         console.error("Error saving replay on forfeit:", err);
                         // Optional fallback can be added here too
                    }
                }
                return result; // Return result of original function if any
            }; // --- End of app.send override ---

            // Add a global save shortcut for testing
            window.saveReplay = function(roomId) {
                if (!roomId) {
                    // Find first active battle room if no ID provided
                    if (app.rooms) {
                        const battleRooms = Object.keys(app.rooms).filter(r => r.startsWith('battle-'));
                        if (battleRooms.length > 0) {
                            // Prioritize rooms tracked by the script
                            roomId = battleRooms.find(r => _rooms[r]) || battleRooms[0];
                            console.log(`No room ID provided, using found/active battle room: ${roomId}`);
                        }
                    }
                }

                if (roomId && roomId.startsWith('battle-')) {
                    console.log(`Manually saving replay for ${roomId}...`);
                    try {
                        _originalAppSend("/savereplay", roomId);
                        // Optionally mark as finished if you want manual saves handled by the popup logic
                        // _rooms[roomId] = "finished";
                        return true;
                    } catch (err) {
                         console.error("Error manually saving replay:", err);
                         return false;
                    }
                } else {
                    console.error("No valid battle room ID found or provided to save.");
                    return false;
                }
            };

            console.log("Minimal Auto Replay: Initialization complete. Waiting for battles...");
            console.log("You can use window.saveReplay('battle-room-id') or window.saveReplay() in the console to manually save.");

        } else {
            // If app isn't ready, retry
            console.log("Minimal Auto Replay: App object not ready yet. Retrying in 500ms...");
            setTimeout(initializeHelper, 500);
        }
    }

    // Clean up if the script is unloaded (may not work in all browsers)
    window.addEventListener('beforeunload', cleanup);

    // Start initialization attempt
    console.log("Minimal Auto Replay: Script injected, starting initialization check...");
    initializeHelper();

})();
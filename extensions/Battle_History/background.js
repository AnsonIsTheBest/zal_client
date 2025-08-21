// IndexedDB operations
const DB_NAME = 'pokemon_battles_db';
const STORE_NAME = 'battles';
let db = null;

function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
            }
        };

        request.onsuccess = (event) => {
            db = event.target.result;
            resolve(db);
        };

        request.onerror = (event) => {
            reject(event.target.error);
        };
    });
}

async function ensureDatabaseConnection() {
    if (!db) {
        await openDatabase();
    }
}

async function saveBattleContentToDB(battleData) {
    await ensureDatabaseConnection();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.add(battleData);

        request.onsuccess = () => {
            console.log('Battle saved to IndexedDB:', battleData);
            resolve();
        };

        request.onerror = (event) => {
            console.error('Error saving battle:', event.target.error);
            reject(event.target.error);
        };
    });
}

async function fetchBattleHistory() {
    await ensureDatabaseConnection();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();

        request.onsuccess = () => {
            resolve(request.result);
        };

        request.onerror = (event) => {
            reject(event.target.error);
        };
    });
}

async function importBattlesToDB(battles) {
    await ensureDatabaseConnection();
    
    // Use a transaction for all operations
    return new Promise((resolve, reject) => {
        // First, get all existing battles to check for duplicates
        const getAllTransaction = db.transaction([STORE_NAME], 'readonly');
        const getAllStore = getAllTransaction.objectStore(STORE_NAME);
        const getAllRequest = getAllStore.getAll();
        
        getAllRequest.onsuccess = () => {
            const existingBattles = getAllRequest.result;
            
            // Create a set of unique identifiers for existing battles
            const existingBattleKeys = new Set();
            existingBattles.forEach(battle => {
                // Create a unique key using a combination of user, opponent, timestamp, and format
                const battleKey = `${battle.user}-${battle.opponent}-${battle.timestamp}-${battle.format}`;
                existingBattleKeys.add(battleKey);
            });
            
            // Filter out duplicates from the battles to import
            const uniqueBattles = battles.filter(battle => {
                // Remove any existing id to avoid conflicts
                if ('id' in battle) {
                    delete battle.id;
                }
                
                // Create the same unique key for the battle to import
                const battleKey = `${battle.user}-${battle.opponent}-${battle.timestamp}-${battle.format}`;
                
                // If the battle already exists, filter it out
                if (existingBattleKeys.has(battleKey)) {
                    return false;
                }
                return true;
            });
            
            // If there are no unique battles to import, resolve early
            if (uniqueBattles.length === 0) {
                resolve({ success: true, count: 0, duplicates: battles.length });
                return;
            }
            
            // Now import only the unique battles
            const importTransaction = db.transaction([STORE_NAME], 'readwrite');
            const importStore = importTransaction.objectStore(STORE_NAME);
            
            let successCount = 0;
            let errorCount = 0;
            
            // Process each unique battle
            uniqueBattles.forEach((battle, index) => {
                const request = importStore.add(battle);
                
                request.onsuccess = () => {
                    successCount++;
                    
                    // If this is the last battle, resolve the promise
                    if (index === uniqueBattles.length - 1) {
                        importTransaction.oncomplete = () => {
                            console.log(`Import complete: ${successCount} battles imported, ${errorCount} errors, ${battles.length - uniqueBattles.length} duplicates skipped`);
                            resolve({ 
                                success: true, 
                                count: successCount,
                                duplicates: battles.length - uniqueBattles.length
                            });
                        };
                    }
                };
                
                request.onerror = (event) => {
                    console.error('Error importing battle:', event.target.error);
                    errorCount++;
                    
                    // If this is the last battle, resolve the promise
                    if (index === uniqueBattles.length - 1) {
                        importTransaction.oncomplete = () => {
                            console.log(`Import complete: ${successCount} battles imported, ${errorCount} errors, ${battles.length - uniqueBattles.length} duplicates skipped`);
                            resolve({ 
                                success: true, 
                                count: successCount,
                                duplicates: battles.length - uniqueBattles.length
                            });
                        };
                    }
                };
            });
            
            // Handle transaction errors
            importTransaction.onerror = (event) => {
                reject(event.target.error);
            };
        };
        
        getAllTransaction.onerror = (event) => {
            reject(event.target.error);
        };
    });
}

// Add this function to delete a battle from the database
async function deleteBattleFromDB(battleId) {
    await ensureDatabaseConnection();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.delete(battleId);

        request.onsuccess = () => {
            console.log('Battle deleted from IndexedDB:', battleId);
            resolve({ success: true });
        };

        request.onerror = (event) => {
            console.error('Error deleting battle:', event.target.error);
            reject(event.target.error);
        };
    });
}

// Message handling
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'saveBattle') {
        saveBattleContentToDB(message.battleData)
            .then(() => sendResponse({success: true}))
            .catch((error) => sendResponse({success: false, error: error.toString()}));
        return true; // Indicates that the response is asynchronous
    } else if (message.action === 'fetchBattles') {
        fetchBattleHistory()
            .then((battles) => sendResponse({success: true, battles: battles}))
            .catch((error) => sendResponse({success: false, error: error.toString()}));
        return true; // Indicates that the response is asynchronous
    } else if (message.action === 'importBattles') {
        importBattlesToDB(message.battles)
            .then((result) => sendResponse({
                success: true, 
                count: result.count,
                duplicates: result.duplicates
            }))
            .catch((error) => sendResponse({success: false, error: error.toString()}));
        return true; // Indicates that the response is asynchronous
    } else if (message.action === 'deleteBattle') {
        deleteBattleFromDB(message.battleId)
            .then(() => sendResponse({success: true}))
            .catch((error) => sendResponse({success: false, error: error.toString()}));
        return true; // Indicates that the response is asynchronous
    }
});

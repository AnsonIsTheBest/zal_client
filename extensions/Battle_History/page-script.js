// This script runs in the page context
(function() {
    try {
        // Get the pokemon data directly
        const pokemon = this.room?.battle?.farSide?.pokemon;
        if (pokemon) {
            // Function to safely serialize objects with circular references
            function safeStringify(obj, maxDepth = 4) {
                const seen = new WeakSet();
                
                return JSON.stringify(obj, (key, value) => {
                    // Skip functions
                    if (typeof value === 'function') {
                        return '[Function]';
                    }
                    
                    // Handle DOM elements
                    if (value instanceof Element) {
                        return `[DOM Element: ${value.tagName}]`;
                    }
                    
                    // Handle circular references and depth limiting
                    if (typeof value === 'object' && value !== null) {
                        // Check for circular references
                        if (seen.has(value)) {
                            return '[Circular Reference]';
                        }
                        
                        // Check depth
                        if (maxDepth <= 0) {
                            return '[Object]';
                        }
                        
                        seen.add(value);
                        
                        // For arrays, recursively process with reduced depth
                        if (Array.isArray(value)) {
                            return value.map(item => {
                                if (typeof item === 'object' && item !== null) {
                                    return JSON.parse(safeStringify(item, maxDepth - 1));
                                }
                                return item;
                            });
                        }
                        
                        // For objects, create a new object with reduced depth
                        const newObj = {};
                        for (const k in value) {
                            if (Object.prototype.hasOwnProperty.call(value, k)) {
                                if (typeof value[k] === 'object' && value[k] !== null) {
                                    newObj[k] = JSON.parse(safeStringify(value[k], maxDepth - 1));
                                } else {
                                    newObj[k] = value[k];
                                }
                            }
                        }
                        return newObj;
                    }
                    
                    return value;
                });
            }

            // Extract the pokemon data using our serialization function
            const pokemonData = JSON.parse(safeStringify(pokemon));
            
            // Send the data back to the content script
            window.postMessage({ 
                type: 'FROM_PAGE_BATTLE_DATA', 
                battleData: pokemonData 
            }, '*');
        } else {
            window.postMessage({ 
                type: 'FROM_PAGE_BATTLE_DATA', 
                error: 'No pokemon data found' 
            }, '*');
        }
    } catch (error) {
        window.postMessage({ 
            type: 'FROM_PAGE_BATTLE_DATA', 
            error: error.toString() 
        }, '*');
    }
})();

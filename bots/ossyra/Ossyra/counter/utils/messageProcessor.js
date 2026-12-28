const { validateAndParseCount } = require('./mathEvaluator');

/**
 * Process a single message for counting logic
 * @param {Object} message - Discord message
 * @param {Object} state - Current counting state
 * @param {boolean} isStartup - Whether processing during startup
 * @returns {Object} - Processing result
 */
async function processMessage(message, state, isStartup = false) {
    const result = {
        shouldDelete: false,
        shouldReact: null,
        newState: { ...state },
        embed: null,
        mentionUser: null
    };

    // Check if user is admin
    const isAdmin = message.member?.permissions.has('Administrator') || false;

    // Validate message format
    const parsedCount = validateAndParseCount(message.content);
    
    // Format violation handling
    if (parsedCount === false) {
        if (!isAdmin) {
            result.shouldDelete = true;
            
            // Determine violation type
            let violation = 'extra';
            if (/\p{Emoji}/u.test(message.content)) violation = 'emoji';
            else if (/[A-Z]/.test(message.content)) violation = 'caps';
            
            result.embed = { type: 'invalidFormat', violation };
        }
        return result;
    }

    // Double count check
    if (message.author.id === state.lastUserId) {
        result.shouldDelete = true;
        result.embed = { type: 'doubleCount' };
        result.mentionUser = message.author.id;
        return result;
    }

    // Check if number matches expected
    const expectedNumber = state.currentCount + 1;
    
    if (parsedCount === expectedNumber) {
        // Correct count
        result.shouldReact = '✅';
        result.newState.currentCount = parsedCount;
        result.newState.lastUserId = message.author.id;
        
        // Update user count for leaderboard
        if (!result.newState.userCounts[message.author.id]) {
            result.newState.userCounts[message.author.id] = 0;
        }
        result.newState.userCounts[message.author.id]++;
        
        // Update high score
        if (parsedCount > result.newState.highScore) {
            result.newState.highScore = parsedCount;
        }
        
        // Check for milestones
        const milestones = [67, 69, 100, 1000];
        if (milestones.includes(parsedCount) && !isStartup) {
            result.embed = { type: 'milestone', number: parsedCount };
        }
    } else {
        // Wrong number - reset count
        result.shouldDelete = true;
        result.embed = {
            type: 'reset',
            submittedNumber: parsedCount,
            expectedNumber: expectedNumber,
            highScore: state.highScore
        };
        result.mentionUser = message.author.id;
        result.newState.currentCount = 0;
        result.newState.lastUserId = null;
    }

    return result;
}

/**
 * Process backlog of messages from when bot was offline
 * @param {Array} messages - Array of messages in chronological order
 * @param {Object} initialState - State before processing
 * @returns {Object} - Final state after processing
 */
async function processBacklog(messages, initialState) {
    let state = { ...initialState };
    
    for (const message of messages) {
        const result = await processMessage(message, state, true);
        state = result.newState;
    }
    
    return state;
}

module.exports = { processMessage, processBacklog };
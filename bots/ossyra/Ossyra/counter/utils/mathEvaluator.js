const math = require('mathjs');

/**
 * Safely evaluates mathematical expressions
 * @param {string} expression - The expression to evaluate
 * @returns {number|null} - Evaluated result or null if invalid
 */
function evaluateMathExpression(expression) {
    // Remove all whitespace
    const cleanExpr = expression.replace(/\s/g, '');
    
    // Check if expression contains only valid characters
    if (!/^[0-9+\-*/^() .]+$/.test(cleanExpr)) {
        return null;
    }

    try {
        // Use math.js for safe evaluation with limited scope
        const result = math.evaluate(cleanExpr, {});
        
        // Check if result is an integer
        if (Number.isInteger(result) && result > 0) {
            return result;
        }
        return null;
    } catch (error) {
        return null;
    }
}

/**
 * Checks if a message contains only a number or valid math expression
 * @param {string} content - Message content
 * @returns {boolean|number} - False if invalid, number if valid
 */
function validateAndParseCount(content) {
    // Check for emojis (Unicode emoji range)
    const emojiRegex = /[\u{1F300}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
    if (emojiRegex.test(content)) {
        return false;
    }

    // Check for capital letters
    if (/[A-Z]/.test(content)) {
        return false;
    }

    // Check if it's a simple number
    const numberMatch = content.match(/^\d+$/);
    if (numberMatch) {
        const num = parseInt(content, 10);
        return num > 0 ? num : false;
    }

    // Check if it's a math expression
    const mathResult = evaluateMathExpression(content);
    if (mathResult !== null) {
        return mathResult;
    }

    return false;
}

module.exports = { validateAndParseCount, evaluateMathExpression };
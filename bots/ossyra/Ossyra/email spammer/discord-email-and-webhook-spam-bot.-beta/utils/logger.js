/**
 * Logger Utility
 * Centralized logging with consistent formatting
 */

const LogLevel = {
    SUCCESS: '[✓]',
    ERROR: '[ERROR]',
    WARNING: '[!]',
    INFO: '[*]',
    DEBUG: '[DEBUG]',
};

export const logger = {
    success: (message) => console.log(`${LogLevel.SUCCESS} ${message}`),
    error: (message) => console.error(`${LogLevel.ERROR} ${message}`),
    warn: (message) => console.log(`${LogLevel.WARNING} ${message}`),
    info: (message) => console.log(`${LogLevel.INFO} ${message}`),
    debug: (message) => {
        if (process.env.DEBUG) console.log(`${LogLevel.DEBUG} ${message}`);
    },
};

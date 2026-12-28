import nodemailer from 'nodemailer';
import { logger } from './logger.js';

/**
 * Email Service
 * Handles sending emails through SMTP accounts
 */
class EmailService {
    constructor(emailAccounts) {
        this.accounts = emailAccounts;
    }

    /**
     * Generate random email subject from predefined list
     */
    generateSubject() {
        const subjects = [
            'Raided By Ossyra',
            'discord.gg/ossyra',
            '.gg/ossyra',
            'ossyra owns u',
            'ossyra owns this gmail',
            'ossyra is better',
            'get pissed on',
            'UwU',
            'skibidi toilet',
            'sigma balls',
            'nya~',
            'ok',
            'ok 2',
            'did i say ossyra owns this yet?',
            'idk',
            'im cumming~!',
            'idfk',
            '1',
            '2',
            '3',
            '4'
        ];
        return subjects[Math.floor(Math.random() * subjects.length)];
    }

    /**
     * Generate email body
     */
    generateBody(userMessage) {
        const names = ['John', 'Emma', 'Alex', 'Sarah', 'Mike', 'Lisa', 'Chris', 'Jessica', 'David', 'Jennifer'];
        const randomName = names[Math.floor(Math.random() * names.length)];
        const randomNum = Math.floor(Math.random() * 100);

        if (userMessage && userMessage.trim()) {
            return userMessage;
        }

        const bodies = [
            `${randomNum}\n${randomName}`,
            `NAMES.\n${randomName}`,
            `${randomNum}\n${randomNum}\n${randomNum}`,
            `e 1\ne 2\ne 3\n${randomName}`,
            randomName,
            `Message ${randomNum}`,
        ];
        return bodies[Math.floor(Math.random() * bodies.length)];
    }

    /**
     * Get available email account
     */
    getAvailableAccount() {
        return this.accounts.find((acc) => acc.attempts < acc.maxAttempts);
    }

    /**
     * Send single email, try all available accounts until one works
     */
    async sendEmail(toEmail, userMessage) {
        let lastError = null;
        // Try each available account in order
        for (const account of this.accounts) {
            if (account.attempts >= account.maxAttempts) continue;
            try {
                const transporter = nodemailer.createTransport({
                    host: 'smtp.gmail.com',
                    port: 465,
                    secure: true,
                    auth: {
                        user: account.email,
                        pass: account.password,
                    },
                });
                const info = await transporter.sendMail({
                    from: `ossyra sp4mmer <${account.email}>`,
                    to: toEmail,
                    subject: this.generateSubject(),
                    text: this.generateBody(userMessage),
                });
                account.attempts++;
                return info;
            } catch (error) {
                account.attempts++;
                lastError = error;
                logger.error(`Account ${account.email} failed: ${error.message}`);
                // Try next account
            }
        }
        // If all accounts failed
        throw new Error('All email accounts exhausted. Last error: ' + (lastError ? lastError.message : 'Unknown error'));
    }

    /**
     * Send multiple emails in parallel
     */
    async sendMultiple(toEmail, userMessage, count, concurrency = 5) {
        const results = { success: 0, failed: 0, errors: [] };
        const promises = [];

        for (let i = 0; i < count; i++) {
            const promise = (async () => {
                try {
                    await this.sendEmail(toEmail, userMessage);
                    results.success++;
                    logger.success(`Email ${i + 1}/${count} sent to ${toEmail}`);
                } catch (error) {
                    results.failed++;
                    results.errors.push({ index: i + 1, error: error.message });
                    logger.error(`Failed to send email ${i + 1}/${count}: ${error.message}`);
                }
            })();

            promises.push(promise);

            // Limit concurrency
            if (promises.length >= concurrency) {
                await Promise.all(promises);
                promises.length = 0;
            }
        }

        // Wait for remaining promises
        await Promise.all(promises);
        return results;
    }
}

export function createEmailService(emailAccounts) {
    return new EmailService(emailAccounts);
}

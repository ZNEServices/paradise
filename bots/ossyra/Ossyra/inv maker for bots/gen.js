const readline = require('readline');
const fs = require('fs');
const https = require('https');
const cliProgress = require('cli-progress'); // Add this

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function printBanner() {
    console.log(`
    ╔══════════════════════════════════════╗
    ║     Discord Bot Invite Generator     ║
    ║         Made with Node.js            ║
    ╚══════════════════════════════════════╝
    `);
}

function question(query) {
    return new Promise((resolve) => {
        rl.question(query, resolve);
    });
}

async function generateInvite(botToken) {
    const options = {
        hostname: 'discord.com',
        path: '/api/v9/users/@me',
        method: 'GET',
        headers: {
            'Authorization': `Bot ${botToken}`,
            'Content-Type': 'application/json'
        }
    };

    return new Promise((resolve) => {
        const req = https.request(options, (res) => {
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                if (res.statusCode === 200) {
                    try {
                        const botInfo = JSON.parse(data);
                        const botId = botInfo.id;
                        const botUsername = botInfo.username;
                        
                        const permissions = '8';
                        const inviteLink = `https://discord.com/api/oauth2/authorize?client_id=${botId}&permissions=${permissions}&scope=bot`;
                        
                        resolve({
                            success: true,
                            bot_id: botId,
                            bot_username: botUsername,
                            invite_link: inviteLink,
                            token: botToken.substring(0, 20) + '...'
                        });
                    } catch (error) {
                        resolve({
                            success: false,
                            token: botToken.substring(0, 20) + '...',
                            error: 'Failed to parse response'
                        });
                    }
                } else {
                    resolve({
                        success: false,
                        token: botToken.substring(0, 20) + '...',
                        error: `Invalid token (Status: ${res.statusCode})`
                    });
                }
            });
        });

        req.on('error', (error) => {
            resolve({
                success: false,
                token: botToken.substring(0, 20) + '...',
                error: error.message
            });
        });

        req.end();
    });
}

async function sendToWebhook(webhookUrl, botInfo) {
    return new Promise((resolve) => {
        const urlParts = webhookUrl.replace('https://', '').split('/');
        const hostname = urlParts[0];
        const path = '/' + urlParts.slice(1).join('/');

        const data = JSON.stringify({
            content: `**New Bot Invite Generated**`,
            embeds: [{
                title: `Bot: ${botInfo.bot_username}`,
                description: `**Bot ID:** \`${botInfo.bot_id}\`\n**Invite Link:** [Click here to invite](${botInfo.invite_link})`,
                color: 0x00ff00,
                footer: { text: `Token: ${botInfo.token}` }
            }]
        });

        const options = {
            hostname: hostname,
            path: path,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': data.length
            }
        };

        const req = https.request(options, (res) => {
            let responseData = '';
            res.on('data', (chunk) => responseData += chunk);
            res.on('end', () => {
                resolve(res.statusCode === 204 || res.statusCode === 200);
            });
        });

        req.on('error', () => {
            resolve(false);
        });

        req.write(data);
        req.end();
    });
}

async function mode1SingleTokenConsole() {
    console.log('\n[Mode 1] Single Token - Console Output');
    const token = await question('Enter bot token: ');
    
    if (!token.trim()) {
        console.log('No token provided!');
        return;
    }
    
    console.log('\nGenerating invite...');
    const result = await generateInvite(token.trim());
    
    if (result.success) {
        console.log('\n' + '='.repeat(50));
        console.log(`SUCCESS!`);
        console.log(`Bot Username: ${result.bot_username}`);
        console.log(`Bot ID: ${result.bot_id}`);
        console.log(`Invite Link: ${result.invite_link}`);
        console.log(`Token: ${result.token}`);
        console.log('='.repeat(50));
    } else {
        console.log(`\nFAILED: ${result.error}`);
    }
}

// Updated Mode 2 with Progress Bar
async function mode2TokensFileConsole() {
    console.log('\n[Mode 2] Multiple Tokens from File - Console Output with Progress Bar');
    
    try {
        const fileContent = fs.readFileSync('token.txt', 'utf8');
        const tokens = fileContent.split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0);
        
        if (tokens.length === 0) {
            console.log('No tokens found in token.txt!');
            return;
        }
        
        console.log(`\nFound ${tokens.length} token(s) in token.txt`);
        console.log('Generating invites...\n');
        
        // Create a new progress bar
        const progressBar = new cliProgress.SingleBar({
            format: 'Progress |{bar}| {percentage}% || {value}/{total} tokens || {successful} ✅ {failed} ❌',
            barCompleteChar: '\u2588',
            barIncompleteChar: '\u2591',
            hideCursor: true
        }, cliProgress.Presets.shades_classic);
        
        // Start the progress bar
        progressBar.start(tokens.length, 0, {
            successful: 0,
            failed: 0
        });
        
        const results = [];
        let successCount = 0;
        let failCount = 0;
        
        for (const token of tokens) {
            const result = await generateInvite(token);
            results.push(result);
            
            if (result.success) {
                successCount++;
            } else {
                failCount++;
            }
            
            // Update progress bar
            progressBar.update(results.length, {
                successful: successCount,
                failed: failCount
            });
            
            // Small delay to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 500));
        }
        
        // Stop the progress bar
        progressBar.stop();
        
        console.log('\n' + '='.repeat(60));
        console.log('DETAILED RESULTS:');
        console.log('='.repeat(60));
        
        // Display detailed results
        results.forEach((result, i) => {
            if (result.success) {
                console.log(`\n[${i + 1}] ✅ ${result.bot_username}`);
                console.log(`    ID: ${result.bot_id}`);
                console.log(`    Invite: ${result.invite_link}`);
                console.log(`    Token: ${result.token}`);
            } else {
                console.log(`\n[${i + 1}] ❌ Token: ${result.token} - ${result.error}`);
            }
        });
        
        console.log('\n' + '='.repeat(60));
        console.log(`📊 FINAL SUMMARY:`);
        console.log(`   Total tokens: ${tokens.length}`);
        console.log(`   ✅ Successful: ${successCount}`);
        console.log(`   ❌ Failed: ${failCount}`);
        console.log('='.repeat(60));
        
        // Ask if user wants to save results to file
        const saveResults = await question('\nSave results to file? (y/n): ');
        if (saveResults.toLowerCase() === 'y') {
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const filename = `results_${timestamp}.txt`;
            
            let output = 'DISCORD BOT INVITE GENERATOR RESULTS\n';
            output += '='.repeat(50) + '\n';
            output += `Generated on: ${new Date().toLocaleString()}\n`;
            output += `Total tokens: ${tokens.length}\n`;
            output += `Successful: ${successCount}\n`;
            output += `Failed: ${failCount}\n`;
            output += '='.repeat(50) + '\n\n';
            
            results.forEach((result, i) => {
                if (result.success) {
                    output += `[${i + 1}] ✅ ${result.bot_username}\n`;
                    output += `    ID: ${result.bot_id}\n`;
                    output += `    Invite: ${result.invite_link}\n`;
                    output += `    Token: ${result.token}\n\n`;
                } else {
                    output += `[${i + 1}] ❌ Token: ${result.token} - ${result.error}\n\n`;
                }
            });
            
            fs.writeFileSync(filename, output);
            console.log(`✅ Results saved to: ${filename}`);
        }
        
    } catch (error) {
        if (error.code === 'ENOENT') {
            console.log('token.txt file not found!');
        } else {
            console.log(`error: ${error.message}`);
        }
    }
}

// Updated Mode 4 with Progress Bar
async function mode4TokensFileWebhook() {
    console.log('\n[Mode 4] Multiple Tokens from File - Webhook Output with Progress Bar');
    
    const webhookUrl = await question('Enter webhook URL: ');
    if (!webhookUrl.trim()) {
        console.log('No webhook URL provided!');
        return;
    }
    
    try {
        const fileContent = fs.readFileSync('token.txt', 'utf8');
        const tokens = fileContent.split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0);
        
        if (tokens.length === 0) {
            console.log('No tokens found in token.txt!');
            return;
        }
        
        console.log(`\nFound ${tokens.length} token(s) in token.txt`);
        console.log('Generating invites and sending to webhook...\n');
        
        // Create a more detailed progress bar for webhook mode
        const progressBar = new cliProgress.MultiBar({
            format: '{bar} {percentage}% | {value}/{total} tokens',
            clearOnComplete: false,
            hideCursor: true
        }, cliProgress.Presets.shades_classic);
        
        const mainProgress = progressBar.create(tokens.length, 0);
        
        let successCount = 0;
        let webhookSuccessCount = 0;
        let failCount = 0;
        
        const results = [];
        
        for (let i = 0; i < tokens.length; i++) {
            const result = await generateInvite(tokens[i]);
            results.push(result);
            
            if (result.success) {
                successCount++;
                const webhookSuccess = await sendToWebhook(webhookUrl.trim(), result);
                if (webhookSuccess) {
                    webhookSuccessCount++;
                }
            } else {
                failCount++;
            }
            
            // Update main progress
            mainProgress.update(i + 1);
            
            // Small delay to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 500));
        }
        
        progressBar.stop();
        
        console.log('\n' + '='.repeat(60));
        console.log('DETAILED RESULTS:');
        console.log('='.repeat(60));
        
        results.forEach((result, i) => {
            if (result.success) {
                const webhookStatus = results[i].webhookSuccess ? '✅' : '❌';
                console.log(`\n[${i + 1}] ✅ Generated: ${result.bot_username}`);
                console.log(`    Webhook: ${webhookStatus}`);
                console.log(`    ID: ${result.bot_id}`);
                console.log(`    Invite: ${result.invite_link}`);
            } else {
                console.log(`\n[${i + 1}] ❌ ${result.error}`);
            }
        });
        
        console.log('\n' + '='.repeat(60));
        console.log(`📊 FINAL SUMMARY:`);
        console.log(`   Total tokens: ${tokens.length}`);
        console.log(`   ✅ Generated successfully: ${successCount}`);
        console.log(`   📤 Sent to webhook: ${webhookSuccessCount}`);
        console.log(`   ❌ Failed: ${failCount}`);
        console.log('='.repeat(60));
        
    } catch (error) {
        if (error.code === 'ENOENT') {
            console.log('token.txt file not found!');
        } else {
            console.log(`Error: ${error.message}`);
        }
    }
}

// Add a new mode for batch processing with different speed options
async function mode6BatchProcessing() {
    console.log('\n[Mode 6] Advanced Batch Processing');
    console.log('Process multiple tokens with configurable speed and export options\n');
    
    try {
        const fileContent = fs.readFileSync('token.txt', 'utf8');
        let tokens = fileContent.split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0);
        
        if (tokens.length === 0) {
            console.log('No tokens found in token.txt!');
            return;
        }
        
        console.log(`Found ${tokens.length} token(s) in token.txt`);
        
        // Ask for processing speed
        console.log('\nSelect processing speed:');
        console.log('1: Slow (1 second delay) - Safest, avoids rate limiting');
        console.log('2: Normal (500ms delay) - Recommended');
        console.log('3: Fast (200ms delay) - Risk of rate limiting');
        console.log('4: Turbo (no delay) - High risk of rate limiting');
        
        const speedChoice = await question('Choose speed (1-4): ');
        let delay = 500; // default
        
        switch(speedChoice.trim()) {
            case '1': delay = 1000; break;
            case '2': delay = 500; break;
            case '3': delay = 200; break;
            case '4': delay = 0; break;
            default: console.log('Invalid choice, using normal speed (500ms)');
        }
        
        // Ask for export format
        console.log('\nSelect export format:');
        console.log('1: Text file (detailed)');
        console.log('2: CSV file (spreadsheet compatible)');
        console.log('3: JSON file (machine readable)');
        console.log('4: All formats');
        
        const formatChoice = await question('Choose format (1-4): ');
        
        // Create progress bar
        const progressBar = new cliProgress.SingleBar({
            format: 'Progress |{bar}| {percentage}% || {value}/{total} tokens || Speed: {speed}ms',
            barCompleteChar: '\u2588',
            barIncompleteChar: '\u2591',
            hideCursor: true
        }, cliProgress.Presets.shades_classic);
        
        console.log('\nStarting batch processing...\n');
        progressBar.start(tokens.length, 0, { speed: delay });
        
        const results = [];
        let successCount = 0;
        let failCount = 0;
        
        for (let i = 0; i < tokens.length; i++) {
            const result = await generateInvite(tokens[i]);
            results.push(result);
            
            if (result.success) {
                successCount++;
            } else {
                failCount++;
            }
            
            progressBar.update(i + 1);
            
            if (delay > 0) {
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
        
        progressBar.stop();
        
        // Export results based on user choice
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        
        if (formatChoice.trim() === '1' || formatChoice.trim() === '4') {
            // Text export
            const txtContent = generateTextReport(results, tokens.length, successCount, failCount);
            fs.writeFileSync(`results_${timestamp}.txt`, txtContent);
            console.log(`✅ Text report saved: results_${timestamp}.txt`);
        }
        
        if (formatChoice.trim() === '2' || formatChoice.trim() === '4') {
            // CSV export
            const csvContent = generateCSVReport(results);
            fs.writeFileSync(`results_${timestamp}.csv`, csvContent);
            console.log(`✅ CSV report saved: results_${timestamp}.csv`);
        }
        
        if (formatChoice.trim() === '3' || formatChoice.trim() === '4') {
            // JSON export
            const jsonContent = generateJSONReport(results, tokens.length, successCount, failCount);
            fs.writeFileSync(`results_${timestamp}.json`, JSON.stringify(jsonContent, null, 2));
            console.log(`✅ JSON report saved: results_${timestamp}.json`);
        }
        
        // Display quick summary
        console.log('\n' + '='.repeat(50));
        console.log('BATCH PROCESSING COMPLETE');
        console.log('='.repeat(50));
        console.log(`Total tokens: ${tokens.length}`);
        console.log(`✅ Successful: ${successCount}`);
        console.log(`❌ Failed: ${failCount}`);
        console.log(`⏱️  Average time per token: ${delay}ms`);
        console.log('='.repeat(50));
        
    } catch (error) {
        console.log(`Error: ${error.message}`);
    }
}

// Helper function for text report
function generateTextReport(results, total, success, failed) {
    let output = 'DISCORD BOT INVITE GENERATOR - BATCH PROCESSING REPORT\n';
    output += '='.repeat(60) + '\n';
    output += `Generated on: ${new Date().toLocaleString()}\n`;
    output += `Total tokens: ${total}\n`;
    output += `Successful: ${success}\n`;
    output += `Failed: ${failed}\n`;
    output += '='.repeat(60) + '\n\n';
    
    results.forEach((result, i) => {
        if (result.success) {
            output += `[${i + 1}] ✅ ${result.bot_username}\n`;
            output += `    ID: ${result.bot_id}\n`;
            output += `    Invite: ${result.invite_link}\n`;
            output += `    Token: ${result.token}\n\n`;
        } else {
            output += `[${i + 1}] ❌ Token: ${result.token} - ${result.error}\n\n`;
        }
    });
    
    return output;
}

// Helper function for CSV report
function generateCSVReport(results) {
    let csv = 'Status,Bot Name,Bot ID,Invite Link,Token,Error\n';
    
    results.forEach(result => {
        if (result.success) {
            csv += `SUCCESS,${result.bot_username},${result.bot_id},${result.invite_link},${result.token},\n`;
        } else {
            csv += `FAILED,,,,"${result.token}",${result.error}\n`;
        }
    });
    
    return csv;
}

// Helper function for JSON report
function generateJSONReport(results, total, success, failed) {
    return {
        metadata: {
            generatedAt: new Date().toISOString(),
            totalTokens: total,
            successful: success,
            failed: failed
        },
        results: results
    };
}

async function mode5TokenChecker() {
    console.log('\n[Mode 5] Token Checker - Remove Invalid Tokens');
    console.log('This mode will check all tokens in token.txt and remove invalid ones.\n');
    
    try {
        // Check if token.txt exists
        if (!fs.existsSync('token.txt')) {
            console.log('token.txt file not found! Creating empty file...');
            fs.writeFileSync('token.txt', '');
            console.log('Please add tokens to token.txt and try again.');
            return;
        }
        
        // Read tokens
        const fileContent = fs.readFileSync('token.txt', 'utf8');
        const tokens = fileContent.split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0);
        
        if (tokens.length === 0) {
            console.log('No tokens found in token.txt!');
            return;
        }
        
        console.log(`Found ${tokens.length} token(s) to check.\n`);
        
        // Create backup
        const backupFile = `token_backup_${Date.now()}.txt`;
        fs.writeFileSync(backupFile, fileContent);
        console.log(`✅ Backup created: ${backupFile}`);
        
        console.log('\nChecking tokens...\n');
        
        // Add progress bar for token checking
        const progressBar = new cliProgress.SingleBar({
            format: 'Checking |{bar}| {percentage}% || {value}/{total} tokens',
            barCompleteChar: '\u2588',
            barIncompleteChar: '\u2591',
            hideCursor: true
        }, cliProgress.Presets.shades_classic);
        
        progressBar.start(tokens.length, 0);
        
        const validTokens = [];
        const invalidTokens = [];
        const results = [];
        
        // Check each token
        for (let i = 0; i < tokens.length; i++) {
            const result = await generateInvite(tokens[i]);
            results.push(result);
            
            if (result.success) {
                validTokens.push(tokens[i]);
            } else {
                invalidTokens.push({
                    token: tokens[i],
                    error: result.error
                });
            }
            
            progressBar.update(i + 1);
            
            // Small delay to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 500));
        }
        
        progressBar.stop();
        
        // Display summary
        console.log('\n' + '='.repeat(50));
        console.log('CHECKING COMPLETE');
        console.log('='.repeat(50));
        console.log(`Total tokens: ${tokens.length}`);
        console.log(`✅ Valid: ${validTokens.length}`);
        console.log(`❌ Invalid: ${invalidTokens.length}`);
        
        // Show invalid tokens if any
        if (invalidTokens.length > 0) {
            console.log('\n❌ Invalid Tokens:');
            invalidTokens.forEach((item, i) => {
                console.log(`  ${i + 1}. ${item.token.substring(0, 30)}... - ${item.error}`);
            });
        }
        
        // Show valid tokens if any
        if (validTokens.length > 0) {
            console.log('\n✅ Valid Tokens:');
            validTokens.forEach((token, i) => {
                console.log(`  ${i + 1}. ${token.substring(0, 30)}...`);
            });
        }
        
        // Ask user what to do
        console.log('\n' + '='.repeat(50));
        console.log('Options:');
        console.log('1: Keep only valid tokens (overwrite token.txt)');
        console.log('2: Keep all tokens (no changes)');
        console.log('3: Save valid tokens to valid_tokens.txt');
        console.log('4: Save invalid tokens to invalid_tokens.txt');
        console.log('5: Restore from backup');
        
        const choice = await question('\nWhat would you like to do? (1-5): ');
        
        switch (choice.trim()) {
            case '1':
                if (validTokens.length > 0) {
                    fs.writeFileSync('token.txt', validTokens.join('\n'));
                    console.log(`✅ token.txt updated with ${validTokens.length} valid token(s)`);
                } else {
                    console.log('No valid tokens found. token.txt will be emptied.');
                    fs.writeFileSync('token.txt', '');
                }
                break;
                
            case '2':
                console.log('No changes made to token.txt');
                break;
                
            case '3':
                if (validTokens.length > 0) {
                    fs.writeFileSync('valid_tokens.txt', validTokens.join('\n'));
                    console.log(`✅ ${validTokens.length} valid token(s) saved to valid_tokens.txt`);
                } else {
                    console.log('No valid tokens to save.');
                }
                break;
                
            case '4':
                if (invalidTokens.length > 0) {
                    const invalidTokenStrings = invalidTokens.map(item => item.token);
                    fs.writeFileSync('invalid_tokens.txt', invalidTokenStrings.join('\n'));
                    console.log(`✅ ${invalidTokens.length} invalid token(s) saved to invalid_tokens.txt`);
                } else {
                    console.log('No invalid tokens to save.');
                }
                break;
                
            case '5':
                // Restore from backup
                const backups = fs.readdirSync('.')
                    .filter(file => file.startsWith('token_backup_') && file.endsWith('.txt'))
                    .sort()
                    .reverse();
                
                if (backups.length > 0) {
                    const latestBackup = backups[0];
                    const backupContent = fs.readFileSync(latestBackup, 'utf8');
                    fs.writeFileSync('token.txt', backupContent);
                    console.log(`✅ Restored from backup: ${latestBackup}`);
                } else {
                    console.log('No backups found!');
                }
                break;
                
            default:
                console.log('Invalid choice. No changes made.');
        }
        
        console.log('\nToken checking complete!');
        
    } catch (error) {
        console.log(`Error: ${error.message}`);
    }
}

async function main() {
    printBanner();
    
    while (true) {
        console.log('\nSelect Mode:');
        console.log('1: Input token in console → Output to console');
        console.log('2: Read token.txt → Output to console (with progress bar)');
        console.log('3: Input token in console → Send to webhook');
        console.log('4: Read token.txt → Send to webhook (with progress bar)');
        console.log('5: Token Checker - Remove invalid tokens (with progress bar)');
        console.log('0: Exit');
        
        const choice = await question('\nEnter your choice (0-5): ');
        
        switch (choice.trim()) {
            case '1':
                await mode1SingleTokenConsole();
                break;
            case '2':
                await mode2TokensFileConsole();
                break;
            case '3':
                await mode3SingleTokenWebhook();
                break;
            case '4':
                await mode4TokensFileWebhook();
                break;
            case '5':
                await mode5TokenChecker();
                break;
            case '6':
                await mode6BatchProcessing();
                break;
            case '0':
                console.log('\nGoodbye!');
                rl.close();
                return;
            default:
                console.log('Invalid choice! Please enter 0-5.');
        }
    }
}

// Handle Ctrl+C gracefully
process.on('SIGINT', () => {
    console.log('\n\nGoodbye!');
    rl.close();
    process.exit(0);
});

// Start the program
main().catch(console.error);
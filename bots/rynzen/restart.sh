#!/bin/bash
# Send SIGINT (Ctrl+C) to the bot process
kill -INT $1
echo "Sent SIGINT to process $1, waiting 2 seconds..."
sleep 2
# Restart the bot
node bot.js

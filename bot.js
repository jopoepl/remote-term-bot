#!/usr/bin/env node

const TelegramBot = require('node-telegram-bot-api');
const { exec } = require('child_process');

// Configuration
const TOKEN = process.env.TELEGRAM_TOKEN;
const ALLOWED_USER = Number(process.env.TELEGRAM_USER_ID);
const SESSION_NAME = process.env.SESSION_NAME || 'claude';
const DEFAULT_DIR = process.env.DEFAULT_DIR || process.cwd();

if (!TOKEN || !ALLOWED_USER) {
  console.error('Missing required environment variables:');
  console.error('  TELEGRAM_TOKEN - Your Telegram bot token from @BotFather');
  console.error('  TELEGRAM_USER_ID - Your Telegram user ID');
  process.exit(1);
}

const bot = new TelegramBot(TOKEN, { polling: true });

// Security: only allow your user ID (silent fail for strangers)
function isAuthorized(msg) {
  return msg.from.id === ALLOWED_USER;
}

// Helper: run shell command
function run(cmd) {
  return new Promise((resolve, reject) => {
    exec(cmd, (err, stdout, stderr) => {
      if (err) reject(err);
      else resolve(stdout);
    });
  });
}

// Helper: send keys to tmux session
async function sendKeys(text) {
  // Escape special characters for shell
  const escaped = text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$').replace(/`/g, '\\`');
  // Send text first, then Enter separately to ensure it registers
  await run(`tmux send-keys -t ${SESSION_NAME} -l "${escaped}"`);
  await run(`tmux send-keys -t ${SESSION_NAME} Enter`);
}

// Helper: read current tmux pane content
async function readScreen(lines = 100) {
  try {
    const output = await run(`tmux capture-pane -t ${SESSION_NAME} -p -S -${lines}`);
    return stripAnsi(output);
  } catch (err) {
    return `Error: Could not read session. Is tmux session "${SESSION_NAME}" running?`;
  }
}

// Convert ANSI formatting to Markdown and strip the rest
function stripAnsi(str) {
  let result = str;

  // Convert bold: \x1B[1m...text...\x1B[0m or \x1B[22m -> *text*
  // Match bold start, capture text until reset
  result = result.replace(/\x1B\[1m([^\x1B]*?)\x1B\[(0|22)m/g, '*$1*');

  // Convert italic: \x1B[3m...text...\x1B[0m or \x1B[23m -> _text_
  result = result.replace(/\x1B\[3m([^\x1B]*?)\x1B\[(0|23)m/g, '_$1_');

  // Now strip remaining ANSI codes
  result = result
    // Standard CSI sequences (colors, cursor, etc.)
    .replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '')
    // Private mode sequences like [?2026h, [?2026l
    .replace(/\x1B\[\?[0-9;]*[a-zA-Z]/g, '')
    // Standalone malformed sequences like [?2026l
    .replace(/\[\?[0-9]+[a-zA-Z]/g, '')
    // OSC sequences (title, etc.)
    .replace(/\x1B\][^\x07\x1B]*(\x07|\x1B\\)/g, '')
    // Other escape sequences
    .replace(/\x1B[>=<]/g, '')
    // Carriage returns
    .replace(/\r/g, '');

  return result;
}

// Check if text looks like a yes/no prompt
function isPrompt(text) {
  const lower = text.toLowerCase();
  // Check for various prompt patterns
  return /\(y\/n\)/.test(lower) ||
         /do you want to proceed\?/.test(lower) ||
         /allow.*deny/i.test(lower) ||
         /1\.\s*yes[\s\n].*2\./i.test(text) ||  // Numbered options starting with Yes
         /Tool use[\s\S]*proceed\?/i.test(text);  // Claude Code tool permission
}

// Send message with optional yes/no buttons
function sendOutput(chatId, text) {
  if (!text.trim()) return;

  const truncated = text.slice(-4000); // Telegram limit

  if (isPrompt(text)) {
    bot.sendMessage(chatId, '```\n' + truncated + '\n```', {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [[
          { text: '✓ Yes', callback_data: 'y' },
          { text: '✗ No', callback_data: 'n' },
          { text: 'Allow All', callback_data: 'a' }
        ]]
      }
    });
  } else {
    bot.sendMessage(chatId, '```\n' + truncated + '\n```', { parse_mode: 'Markdown' });
  }
}

// === Commands ===

// /start - Welcome message
bot.onText(/\/start/, (msg) => {
  if (!isAuthorized(msg)) return;
  bot.sendMessage(msg.chat.id,
`*Terminal Bot*

*Session:*
/resume [dir] - Resume last Claude conversation
/new [dir] - Start fresh Claude session
/kill - Kill the tmux session
/status - Check tmux sessions

*Streaming:*
/stream - Toggle real-time output
/read - Read current screen

*Input:*
/y /n - Quick yes/no
/esc - Send Escape
/c - Send Ctrl+C

Type any message to send it to Claude.`,
    { parse_mode: 'Markdown' }
  );
});

// /read - Read screen content
bot.onText(/\/read(\d*)/, async (msg, match) => {
  if (!isAuthorized(msg)) return;
  const lines = match[1] ? parseInt(match[1]) : 100;
  const output = await readScreen(lines);
  sendOutput(msg.chat.id, output);
});

// /y - Quick yes
bot.onText(/\/y$/, async (msg) => {
  if (!isAuthorized(msg)) return;
  await sendKeys('y');
  bot.sendMessage(msg.chat.id, '✓ Sent: y');
});

// /n - Quick no
bot.onText(/\/n$/, async (msg) => {
  if (!isAuthorized(msg)) return;
  await sendKeys('n');
  bot.sendMessage(msg.chat.id, '✓ Sent: n');
});

// /esc - Send escape key
bot.onText(/\/esc/, async (msg) => {
  if (!isAuthorized(msg)) return;
  await run(`tmux send-keys -t ${SESSION_NAME} Escape`);
  bot.sendMessage(msg.chat.id, '✓ Sent: Escape');
});

// /c - Send Ctrl+C
bot.onText(/\/c$/, async (msg) => {
  if (!isAuthorized(msg)) return;
  await run(`tmux send-keys -t ${SESSION_NAME} C-c`);
  bot.sendMessage(msg.chat.id, '✓ Sent: Ctrl+C');
});

// /e or /enter - Send Enter key (to select)
bot.onText(/\/e(nter)?$/, async (msg) => {
  if (!isAuthorized(msg)) return;
  await run(`tmux send-keys -t ${SESSION_NAME} Enter`);
  bot.sendMessage(msg.chat.id, '✓ Sent: Enter');
});

// /up - Send Up arrow
bot.onText(/\/up/, async (msg) => {
  if (!isAuthorized(msg)) return;
  await run(`tmux send-keys -t ${SESSION_NAME} Up`);
  bot.sendMessage(msg.chat.id, '↑');
});

// /down - Send Down arrow
bot.onText(/\/down/, async (msg) => {
  if (!isAuthorized(msg)) return;
  await run(`tmux send-keys -t ${SESSION_NAME} Down`);
  bot.sendMessage(msg.chat.id, '↓');
});

// /clear - Clear tmux history
bot.onText(/\/clear/, async (msg) => {
  if (!isAuthorized(msg)) return;
  await run(`tmux clear-history -t ${SESSION_NAME}`);
  bot.sendMessage(msg.chat.id, '✓ Cleared tmux history');
});

// /status - Check session status
bot.onText(/\/status/, async (msg) => {
  if (!isAuthorized(msg)) return;
  try {
    const sessions = await run('tmux list-sessions');
    bot.sendMessage(msg.chat.id, '```\n' + sessions + '\n```', { parse_mode: 'Markdown' });
  } catch (err) {
    bot.sendMessage(msg.chat.id, 'No tmux sessions running');
  }
});

// /resume - Start tmux and resume last Claude conversation
bot.onText(/\/resume(?:\s+(.+))?/, async (msg, match) => {
  if (!isAuthorized(msg)) return;

  const projectDir = match[1] || DEFAULT_DIR;

  bot.sendMessage(msg.chat.id, '🚀 Starting Claude session...');

  try {
    // Kill existing session if any
    await run(`tmux kill-session -t ${SESSION_NAME} 2>/dev/null || true`);

    // Create new tmux session
    await run(`tmux new-session -d -s ${SESSION_NAME} -c ${projectDir}`);

    // Start claude with --continue to resume last conversation
    await run(`tmux send-keys -t ${SESSION_NAME} "claude --resume" Enter`);

    bot.sendMessage(msg.chat.id, `✅ *Claude resumed in:* \`${projectDir}\`\n\nUse /stream to see output.`, {
      parse_mode: 'Markdown'
    });
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Error: ${err.message}`);
  }
});

// /new - Start fresh Claude session in a directory
bot.onText(/\/new(?:\s+(.+))?/, async (msg, match) => {
  if (!isAuthorized(msg)) return;

  const projectDir = match[1] || DEFAULT_DIR;

  bot.sendMessage(msg.chat.id, '🚀 Starting new Claude session...');

  try {
    // Kill existing session if any
    await run(`tmux kill-session -t ${SESSION_NAME} 2>/dev/null || true`);

    // Create new tmux session
    await run(`tmux new-session -d -s ${SESSION_NAME} -c ${projectDir}`);

    // Start fresh claude
    await run(`tmux send-keys -t ${SESSION_NAME} "claude" Enter`);

    bot.sendMessage(msg.chat.id, `✅ *New Claude session in:* \`${projectDir}\`\n\nUse /stream to see output.`, {
      parse_mode: 'Markdown'
    });
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Error: ${err.message}`);
  }
});

// /kill - Kill the tmux session
bot.onText(/\/kill/, async (msg) => {
  if (!isAuthorized(msg)) return;

  try {
    await run(`tmux kill-session -t ${SESSION_NAME}`);
    streamingEnabled = false;
    if (streamInterval) clearInterval(streamInterval);
    bot.sendMessage(msg.chat.id, '✅ Session killed');
  } catch (err) {
    bot.sendMessage(msg.chat.id, 'No session to kill');
  }
});

// Handle button presses
bot.on('callback_query', async (query) => {
  if (query.from.id !== ALLOWED_USER) return;

  const data = query.data;

  // Handle navigation buttons
  if (data.startsWith('nav_')) {
    const action = data.replace('nav_', '');
    const keyMap = {
      'up': 'Up',
      'down': 'Down',
      'enter': 'Enter',
      'esc': 'Escape'
    };
    const key = keyMap[action];
    if (key) {
      await run(`tmux send-keys -t ${SESSION_NAME} ${key}`);
      bot.answerCallbackQuery(query.id, { text: action === 'enter' ? '✓ Selected' : `↕️ ${action}` });
    }
    return; // Don't delete nav buttons
  }

  // Handle Ctrl+X buttons
  if (data.startsWith('ctrl_')) {
    const key = data.replace('ctrl_', '');
    await run(`tmux send-keys -t ${SESSION_NAME} C-${key.toLowerCase()}`);
    bot.answerCallbackQuery(query.id, { text: `✓ Ctrl+${key}` });
    return;
  }

  // Handle permission buttons (1, 2, 3)
  await sendKeys(data);
  bot.answerCallbackQuery(query.id, { text: `Sent: ${data}` });

  // Delete the permission message after selection
  try {
    await bot.deleteMessage(query.message.chat.id, query.message.message_id);
  } catch (err) {
    // If can't delete, just update it
    bot.editMessageText('✓ Permission granted', {
      chat_id: query.message.chat.id,
      message_id: query.message.message_id
    });
  }
});

// Handle regular messages - send to terminal
bot.on('message', async (msg) => {
  if (!isAuthorized(msg)) return;
  if (!msg.text || msg.text.startsWith('/')) return;

  try {
    await sendKeys(msg.text);
    // Send confirmation then delete after 2 seconds to reduce clutter
    const sentMsg = await bot.sendMessage(msg.chat.id, '✓ Sent');
    setTimeout(async () => {
      try {
        await bot.deleteMessage(msg.chat.id, sentMsg.message_id);
        // Also delete user's message to keep chat clean
        await bot.deleteMessage(msg.chat.id, msg.message_id);
      } catch (e) {
        // Ignore delete errors
      }
    }, 2000);
  } catch (err) {
    bot.sendMessage(msg.chat.id, `Error: ${err.message}`);
  }
});

// === Smart Streaming (snapshot-based, single message) ===

let streamingEnabled = false;
let lastSnapshot = '';
let streamInterval = null;
let streamMessageId = null;  // Track the message we're updating
let streamChatId = null;
let streamContent = '';      // Accumulated content

// Clean output for comparison - remove animations and noise
function cleanForComparison(str) {
  return str
    // Remove spinner characters
    .replace(/[✶✻✽✳✢·⏺◐◑◒◓●○⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/g, '')
    // Remove "Frolicking", "Thinking", etc.
    .replace(/Frolicking…?|Thinking…?|Working…?/gi, '')
    .replace(/\(esc to interrupt.*?\)/g, '')
    .replace(/thought for \d+s/g, '')
    // Remove lines that are just dashes/box chars
    .replace(/^[─━═\-\s]+$/gm, '')
    // Remove prompt line
    .replace(/^[❯>]\s*$/gm, '')
    // Collapse whitespace
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Extract meaningful content from screen
function extractContent(screen) {
  const lines = screen.split('\n');
  const meaningful = [];

  for (const line of lines) {
    const cleaned = line.trim();
    // Skip empty, spinner-only, or UI-only lines
    if (!cleaned) continue;
    if (/^[✶✻✽✳✢·⏺─━═│┃├┤┬┴┼╭╮╰╯\s]+$/.test(cleaned)) continue;
    if (/^Frolicking|^Thinking|^\? for shortcuts/i.test(cleaned)) continue;
    if (/^[❯>]\s*$/.test(cleaned)) continue;
    meaningful.push(line);
  }

  return meaningful.join('\n');
}

// Track if we've already shown prompt buttons for current content
let lastPromptHash = '';
let lastMenuHash = '';
let menuMessageId = null;

// Check if screen shows a selection menu
function isSelectionMenu(text) {
  return /Resume Session|Select.*project|Search\.\.\.|→ to expand|↑.*↓|Ctrl\+[A-Z] to/i.test(text);
}

// Format content with separators (plain text, no Markdown)
function formatOutput(content) {
  const lines = content.split('\n');
  const formatted = [];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    // Add separator before user questions (❯ prompt)
    if (line.match(/^[❯>]\s*.+/)) {
      formatted.push('');
      formatted.push('━━━━━━━━━━━━━━━━━━━━');
      const question = line.replace(/^[❯>]\s*/, '').trim();
      formatted.push(`▶ ${question}`);
      continue;
    }

    formatted.push(line);
  }

  return formatted.join('\n');
}

// Update the streaming message
async function updateStreamMessage(content) {
  if (!streamMessageId || !streamChatId) return;

  // Format with bold questions and separators
  const formatted = formatOutput(content);

  // Keep only last 3800 chars to stay under Telegram's 4096 limit
  const truncated = formatted.length > 3800
    ? '...\n' + formatted.slice(-3800)
    : formatted;

  // Check if this is a permission prompt
  if (isPrompt(content)) {
    // Create a simple hash to avoid duplicate prompt buttons
    const promptHash = content.slice(-200);
    if (promptHash !== lastPromptHash) {
      lastPromptHash = promptHash;

      // Try to extract what tool is being requested
      let toolInfo = '';
      const toolMatch = content.match(/(?:Web Search|Read|Write|Edit|Bash|Glob|Grep)\s*\([^)]*\)/i);
      if (toolMatch) {
        toolInfo = toolMatch[0];
      }

      // Send a distinctive permission message with buttons (bold)
      const permissionMsg = `🔐 *PERMISSION REQUEST*\n\n` +
        (toolInfo ? `*Tool:* \`${toolInfo}\`\n\n` : '') +
        `*Claude needs your approval*`;

      bot.sendMessage(streamChatId, permissionMsg, {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [[
            { text: '✅ Yes', callback_data: '1' },
            { text: '✅ Always', callback_data: '2' },
            { text: '❌ No', callback_data: '3' }
          ]]
        }
      });
    }
  }

  // Check if this is a selection menu (Resume Session, etc.)
  if (isSelectionMenu(content)) {
    const menuHash = content.slice(-150);
    if (menuHash !== lastMenuHash) {
      lastMenuHash = menuHash;

      // Delete old menu buttons if any
      if (menuMessageId) {
        try { await bot.deleteMessage(streamChatId, menuMessageId); } catch(e) {}
      }

      // Extract Ctrl+X commands from screen (e.g., "Ctrl+A to show all projects")
      const ctrlCommands = [];
      const ctrlMatches = content.matchAll(/Ctrl\+([A-Z])\s+to\s+([^·\n]+)/gi);
      for (const match of ctrlMatches) {
        const key = match[1].toUpperCase();
        const desc = match[2].trim().slice(0, 15); // truncate description
        ctrlCommands.push({ text: `⌘${key} ${desc}`, callback_data: `ctrl_${key}` });
      }

      // Build keyboard rows
      const keyboard = [
        [
          { text: '⬆️ Up', callback_data: 'nav_up' },
          { text: '⬇️ Down', callback_data: 'nav_down' }
        ],
        [
          { text: '✅ Select', callback_data: 'nav_enter' },
          { text: '❌ Cancel', callback_data: 'nav_esc' }
        ]
      ];

      // Add extracted Ctrl commands as additional row(s)
      if (ctrlCommands.length > 0) {
        // Split into rows of 2
        for (let i = 0; i < ctrlCommands.length; i += 2) {
          keyboard.push(ctrlCommands.slice(i, i + 2));
        }
      }

      // Send navigation buttons
      const navMsg = await bot.sendMessage(streamChatId, '🎯 *Navigate:*', {
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: keyboard }
      });
      menuMessageId = navMsg.message_id;
    }
  } else {
    // Not a menu anymore, remove nav buttons
    if (menuMessageId) {
      try { await bot.deleteMessage(streamChatId, menuMessageId); } catch(e) {}
      menuMessageId = null;
      lastMenuHash = '';
    }
  }

  try {
    await bot.editMessageText(truncated, {
      chat_id: streamChatId,
      message_id: streamMessageId,
      disable_web_page_preview: true
      // No parse_mode - plain text is safer with URLs
    });
  } catch (err) {
    // Message might be the same, ignore "message not modified" error
    if (!err.message?.includes('not modified')) {
      console.error('Edit error:', err.message);
    }
  }
}

// Check for screen changes and update message
async function checkForUpdates() {
  if (!streamingEnabled) return;

  try {
    const screen = await readScreen(50);
    const cleaned = cleanForComparison(screen);

    // Only update if content meaningfully changed
    if (cleaned !== lastSnapshot && cleaned.length > 10) {
      const content = extractContent(screen);
      if (content.trim()) {
        streamContent = content;
        await updateStreamMessage(streamContent);
      }
      lastSnapshot = cleaned;
    }
  } catch (err) {
    // Session might not exist
  }
}

// /stream - Toggle streaming
bot.onText(/\/stream/, async (msg) => {
  if (!isAuthorized(msg)) return;

  streamingEnabled = !streamingEnabled;

  if (streamingEnabled) {
    lastSnapshot = '';
    streamContent = '';
    streamChatId = msg.chat.id;

    // Create the initial message that we'll keep updating
    const initialMsg = await bot.sendMessage(msg.chat.id, '📡 *Streaming started...* waiting for output', {
      parse_mode: 'Markdown',
      disable_web_page_preview: true
    });
    streamMessageId = initialMsg.message_id;

    // Start polling every 2 seconds
    streamInterval = setInterval(checkForUpdates, 2000);
  } else {
    if (streamInterval) clearInterval(streamInterval);
    streamMessageId = null;
    bot.sendMessage(msg.chat.id, 'Streaming: OFF');
  }
});

// Startup message
console.log('Terminal Bot started!');
console.log(`Session: ${SESSION_NAME}`);
console.log(`Allowed user: ${ALLOWED_USER}`);
console.log('');
console.log('Make sure tmux session is running:');
console.log(`  tmux new-session -d -s ${SESSION_NAME}`);
console.log(`  tmux send-keys -t ${SESSION_NAME} "claude" Enter`);

// Cleanup on exit
process.on('SIGINT', () => {
  console.log('\nStopping...');
  if (streamInterval) clearInterval(streamInterval);
  process.exit();
});

process.on('SIGTERM', () => {
  if (streamInterval) clearInterval(streamInterval);
  process.exit();
});

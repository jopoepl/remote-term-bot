# terminal-bot

Control Claude Code (or any CLI) via Telegram messages from your phone.

```
┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│   Telegram   │ ───▶ │  This Bot    │ ───▶ │ tmux session │
│  (your phone)│ ◀─── │  (bridge)    │ ◀─── │ (claude code)│
└──────────────┘      └──────────────┘      └──────────────┘
```

## Features

- **Remote control** - Control Claude Code from anywhere via Telegram
- **Real-time streaming** - See Claude's output as it happens
- **Smart buttons** - Auto-detects permission prompts and shows Yes/No buttons
- **Navigation buttons** - Auto-detects menus and shows Up/Down/Select buttons
- **Session management** - Resume previous conversations or start fresh
- **Secure** - Only your Telegram user ID can control the bot

## Quick Start

### 1. Create a Telegram Bot

1. Message [@BotFather](https://t.me/BotFather) on Telegram
2. Send `/newbot` and follow prompts
3. Copy the bot token

### 2. Get Your User ID

1. Message [@userinfobot](https://t.me/userinfobot) on Telegram
2. It will reply with your user ID (a number)

### 3. Install & Configure

```bash
git clone https://github.com/yourusername/terminal-bot.git
cd terminal-bot
npm install

# Create config
cp .env.example .env
# Edit .env with your token and user ID
```

### 4. Run the Bot

```bash
npm start
```

### 5. Start Using

Message your bot on Telegram:
- `/resume` - Resume your last Claude conversation
- `/stream` - Start seeing output
- Type messages to send to Claude

## Commands

### Session Management
| Command | Description |
|---------|-------------|
| `/resume [dir]` | Resume last Claude conversation in directory |
| `/new [dir]` | Start fresh Claude session |
| `/kill` | Kill the tmux session |
| `/status` | Show tmux sessions |

### Streaming
| Command | Description |
|---------|-------------|
| `/stream` | Toggle real-time output streaming |
| `/read` | Read current screen |
| `/read50` | Read last 50 lines |

### Input
| Command | Description |
|---------|-------------|
| `/y` | Send "y" (yes) |
| `/n` | Send "n" (no) |
| `/e` | Send Enter key |
| `/esc` | Send Escape key |
| `/c` | Send Ctrl+C |
| `/up` | Send Up arrow |
| `/down` | Send Down arrow |

**Any other message** is sent directly to Claude.

## Example Usage

```
You: /resume ~/my-project
Bot: ✅ Claude resumed in: ~/my-project

You: /stream
Bot: 📡 Streaming started...

You: fix the bug in auth.js
Bot: [shows Claude's response]
Bot: 🔐 PERMISSION REQUEST
     [✅ Yes] [✅ Always] [❌ No]

You: [tap Yes]
Bot: [shows Claude working...]
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `TELEGRAM_TOKEN` | Yes | Bot token from @BotFather |
| `TELEGRAM_USER_ID` | Yes | Your Telegram user ID |
| `SESSION_NAME` | No | tmux session name (default: `claude`) |
| `DEFAULT_DIR` | No | Default directory for sessions |

## Requirements

- Node.js 18+
- tmux (`brew install tmux` on macOS)
- Claude Code CLI (`npm install -g @anthropic-ai/claude-code`)
- A Telegram account

## Security

- Only your Telegram user ID can control the bot
- Unauthorized users are silently ignored
- Keep your `.env` file secret (it's in `.gitignore`)
- The bot only sends keystrokes to a specific tmux session
- Claude Code still prompts for its own permissions

## Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development

```bash
# Clone your fork
git clone https://github.com/yourusername/terminal-bot.git
cd terminal-bot

# Install dependencies
npm install

# Copy and configure environment
cp .env.example .env

# Run in development
node -r dotenv/config bot.js
```

## License

MIT

#!/bin/bash

SESSION_NAME="${1:-claude}"
PROJECT_DIR="${2:-$(pwd)}"

# Check if session already exists
if tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
  echo "Session '$SESSION_NAME' already exists."
  echo "Attach with: tmux attach -t $SESSION_NAME"
  exit 0
fi

# Create new detached session
tmux new-session -d -s "$SESSION_NAME" -c "$PROJECT_DIR"

# Start claude in the session
tmux send-keys -t "$SESSION_NAME" "claude" Enter

echo "Started tmux session '$SESSION_NAME' with Claude Code"
echo ""
echo "Commands:"
echo "  tmux attach -t $SESSION_NAME   # View the session"
echo "  tmux kill-session -t $SESSION_NAME   # Stop the session"

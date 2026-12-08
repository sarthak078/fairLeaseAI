#!/bin/bash
# Start both frontend and backend (mcp-server) in parallel

# Start backend (Node.js mcp-server)
echo "Starting backend (mcp-server)..."
cd "$(dirname "$0")/backend/mcp-server" && npm install && npm start &
BACK_PID=$!

# Start frontend (React)
echo "Starting frontend..."
cd "$(dirname "$0")/frontend" && npm install && npm start &
FRONT_PID=$!

# Wait for both to exit
wait $BACK_PID
wait $FRONT_PID

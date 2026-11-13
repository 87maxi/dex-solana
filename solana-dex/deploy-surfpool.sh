#!/bin/bash
# Deployment script for DEX Solana on SurfPool
# This script deploys the program to SurfPool localnet

set -e

echo "🚀 Deploying DEX Solana to SurfPool (localhost:8090)..."

# Configuration
SURFPOL_RPC="http://localhost:8090"
SURFPOL_WS="ws://localhost:8090"
WALLET_PATH="$HOME/.config/solana/id.json"

# Check SurfPool is running
echo "⏳ Checking SurfPool health..."
curl -X POST -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' \
  "$SURFPOL_RPC" -s | grep -q "ok" && echo "✅ SurfPool is running" || (echo "❌ SurfPool not responding" && exit 1)

# Check wallet
echo "🔑 Checking wallet..."
if [ ! -f "$WALLET_PATH" ]; then
  echo "❌ Wallet not found at $WALLET_PATH"
  exit 1
fi
WALLETPubkey=$(solana-keygen pubkey 2>/dev/null || echo "")
echo "✅ Wallet: $WALLETPubkey"

# Build the program
echo "🔨 Building program..."
cd "$(dirname "$0")"
anchor build

# Deploy to SurfPool
echo "📦 Deploying to SurfPool..."
anchor deploy --provider.cluster "$SURFPOL_RPC"

# Get program ID
PROGRAM_ID=$(anchor idl --program-id)
echo "✅ Program deployed successfully!"
echo "   Program ID: $PROGRAM_ID"
echo "   RPC URL: $SURFPOL_RPC"

# Verify deployment
echo "🔍 Verifying deployment..."
solana program show --url "$SURFPOL_RPC" "$PROGRAM_ID" || echo "⚠️  Program check failed (may take a moment to propagate)"

echo "🎉 Deployment complete!"

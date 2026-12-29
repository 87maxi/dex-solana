#!/bin/bash
# =============================================================================
# Quick SurfPool Start Script for DEX Development
# =============================================================================
# Simple script to start SurfPool and verify it's running
# =============================================================================

set -e

echo "🏄  Starting SurfPool for DEX Development..."
echo ""

# Start SurfPool in background with custom RPC port
surfpool start \
    --port 8090 \
    --no-tui \
    --daemon \
    --airdrop ~/.config/solana/id.json \
    --airdrop-amount 10000000000000 &
SURFPOL_PID=$!

echo "⏳ SurfPool starting (PID: $SURFPOL_PID)..."
echo "   Waiting for RPC to be ready at http://localhost:8090"
echo ""

# Wait for SurfPool to be ready
for i in {1..60}; do
    if curl -s -X POST -H "Content-Type: application/json" \
        -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' \
        "http://localhost:8090" 2>/dev/null | grep -q "ok"; then
        echo -e "✅ SurfPool is running!"
        echo ""
        echo "📊 SurfPool Health:"
        curl -s -X POST -H "Content-Type: application/json" \
            -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' \
            "http://localhost:8090"
        echo ""
        echo ""
        echo "🚀 You can now:"
        echo "   1. Deploy the DEX: cd solana-dex && anchor deploy"
        echo "   2. Run the frontend: cd web && npm run dev"
        echo "   3. Access: http://localhost:3000"
        echo ""
        exit 0
    fi
    
    if [ $i -eq 60 ]; then
        echo -e "❌ SurfPool failed to start"
        exit 1
    fi
    
    echo -n "."
    sleep 1
done

echo ""

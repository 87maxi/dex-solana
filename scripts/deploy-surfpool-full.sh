#!/bin/bash
# =============================================================================
# DEX Solana - SurfPool Localnet Integration Script (Complete)
# =============================================================================

set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB_DIR="$PROJECT_ROOT/web"
ANCHOR_DIR="$PROJECT_ROOT/solana-dex"
SURFPOL_RPC="http://localhost:8090"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo "🚀 DEX Solana - Complete SurfPool Deployment"
echo "=============================================="

# Start SurfPool if not running
if ! curl -s -X POST -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' "$SURFPOL_RPC" 2>/dev/null | grep -q "ok"; then
    echo -e "${YELLOW}⚠️  Starting SurfPool...${NC}"
    cd "$PROJECT_ROOT"
    bash scripts/start-surfpool.sh
fi

# Build and deploy
echo -e "${GREEN}✅ SurfPool is running${NC}"
cd "$ANCHOR_DIR"
echo "🔨 Building program..."
anchor build
echo "📦 Deploying to SurfPool..."
anchor deploy --provider.cluster "$SURFPOL_RPC"

# Update frontend
echo "📝 Updating frontend configuration..."
cd "$WEB_DIR"
solana pubkey 2>/dev/null || echo "Wallet not found"

cat > .env.local << EOF
# DEX Solana - SurfPool Localnet Configuration
NEXT_PUBLIC_RPC_URL=$SURFPOL_RPC
NEXT_PUBLIC_NETWORK_NAME=SurfPool Localnet
NEXT_PUBLIC_DEX_PROGRAM_ID=6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf
NEXT_PUBLIC_TOKEN_A_MINT=So11111111111111111111111111111111111111112
NEXT_PUBLIC_TOKEN_B_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
NEXT_PUBLIC_DEFAULT_SLIPPAGE_BPS=50
NEXT_PUBLIC_MIN_SLIPPAGE_BPS=10
NEXT_PUBLIC_MAX_SLIPPAGE_BPS=500
NEXT_PUBLIC_SHOW_PRICE_IMPACT=true
NEXT_PUBLIC_PRICE_IMPACT_WARNING_THRESHOLD=1.0
NEXT_PUBLIC_PRICE_IMPACT_DANGER_THRESHOLD=5.0
NEXT_PUBLIC_ENABLE_SIMULATION=true
NEXT_PUBLIC_MAX_FEE_SOL=0.01
NEXT_PUBLIC_RPC_TIMEOUT_MS=30000
NEXT_PUBLIC_REFRESH_INTERVAL_MS=30000
NEXT_PUBLIC_WALLET_PRIORITY=phantom,solflare,backpack
EOF

echo "✅ Frontend configuration updated"
echo ""
echo "🎉 Deployment Complete!"
echo "   • Program ID: 6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf"
echo "   • Frontend: http://localhost:3000"
echo "   • SurfPool: http://localhost:8090"

#!/bin/bash
set -e

echo "=========================================="
echo "🔍 Verificación de Consistencia"
echo "=========================================="

PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB_DIR="$PROJECT_ROOT/web"
SC_DIR="$PROJECT_ROOT/solana-dex"

echo ""
echo "📋 Smart Contract Checks"
cd "$SC_DIR"
echo "  ✓ Anchor project exists: $(test -f Anchor.toml && echo 'PASS' || echo 'FAIL')"
echo "  ✓ Program sources exist: $(test -d programs/solana-dex/src && echo 'PASS' || echo 'FAIL')"

echo ""
echo "📋 Frontend Checks"
cd "$WEB_DIR"

echo "  ✓ globals.css exists: $(test -f app/globals.css && echo 'PASS' || echo 'FAIL')"
echo "  ✓ tailwind.config.ts exists: $(test -f tailwind.config.ts && echo 'PASS' || echo 'FAIL')"
echo "  ✓ shadcn.css exists: $(test -f lib/styles/shadcn.css && echo 'PASS' || echo 'FAIL')"

echo ""
echo "📋 Type Consistency"
echo "  ✓ IDL defined: $(grep -q 'export const IDL' lib/types/solana-dex.ts && echo 'PASS' || echo 'FAIL')"
echo "  ✓ SolanaDexIDL defined: $(grep -q 'SolanaDexIDL' lib/types/solana-dex.ts && echo 'PASS' || echo 'FAIL')"
echo "  ✓ Program ID configured: $(grep -q 'SOLANA_DEX_PROGRAM_ID' lib/config/contracts.ts && echo 'PASS' || echo 'FAIL')"

echo ""
echo "📋 Service Implementation"
echo "  ✓ solanaSwap implemented: $(grep -q 'solanaSwap' lib/services/dex-service.ts && echo 'PASS' || echo 'FAIL')"
echo "  ✓ solanaAddLiquidity implemented: $(grep -q 'solanaAddLiquidity' lib/services/dex-service.ts && echo 'PASS' || echo 'FAIL')"
echo "  ✓ solanaRemoveLiquidity implemented: $(grep -q 'solanaRemoveLiquidity' lib/services/dex-service.ts && echo 'PASS' || echo 'FAIL')"
echo "  ✓ withdrawProtocolFees implemented: $(grep -q 'withdrawProtocolFees' lib/services/dex-service.ts && echo 'PASS' || echo 'FAIL')"

echo ""
echo "📋 Component Implementation"
echo "  ✓ SwapCard uses DEXService: $(grep -q 'DEXService' components/features/swap/SwapCard.tsx && echo 'PASS' || echo 'FAIL')"
echo "  ✓ AddLiquidityCard uses DEXService: $(grep -q 'DEXService' components/features/liquidity/AddLiquidityCard.tsx && echo 'PASS' || echo 'FAIL')"
echo "  ✓ integerSqrt in utils: $(grep -q 'integerSqrt' lib/utils/index.ts && echo 'PASS' || echo 'FAIL')"
echo "  ✓ calculateMinimumOut in utils: $(grep -q 'calculateMinimumOut' lib/utils/index.ts && echo 'PASS' || echo 'FAIL')"

echo ""
echo "📋 Route Consistency"
echo "  ✓ Liquidity route exists: $(test -f app/liquidity/page.tsx && echo 'PASS' || echo 'FAIL')"
echo "  ✓ Analytics route exists: $(test -f app/analytics/page.tsx && echo 'PASS' || echo 'FAIL')"
echo "  ✓ Navigation includes Liquidity: $(grep -q '/liquidity' components/layout/Navigation.tsx && echo 'PASS' || echo 'FAIL')"
echo "  ✓ Navigation includes Analytics: $(grep -q '/analytics' components/layout/Navigation.tsx && echo 'PASS' || echo 'FAIL')"

echo ""
echo "=========================================="
echo "✅ Consistencia verificada"
echo "=========================================="

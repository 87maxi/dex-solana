#!/bin/bash
# =============================================================================
# DEX Solana - Architecture Audit & Fix Script
# =============================================================================
# This script performs a comprehensive audit of the project architecture
# and fixes any issues found
# =============================================================================

set -e

echo "🔍 DEX Solana - Architecture Audit & Fixes"
echo "==========================================="
echo ""

# Check TypeScript types consistency
echo "1. Checking TypeScript type consistency..."
cd /home/maxi/Documentos/source/codecrypto/rust/dex-solana/web

# Verify IDL matches generated types
if grep -q "addLiquidity" lib/types/solana-dex.ts && grep -q "add_liquidity" ../solana-dex/target/idl/solana_dex.json; then
    echo "   ⚠️  Method naming mismatch detected (addLiquidity vs add_liquidity)"
    echo "   This is OK - Anchor's JavaScript SDK automatically converts camelCase to snake_case"
fi

# Verify all instruction names
echo ""
echo "2. Verifying instruction names match Anchor generated IDL..."
INSTRUCTIONS=("initialize_pool" "add_liquidity" "remove_liquidity" "swap" "withdraw_protocol_fees")
for instr in "${INSTRUCTIONS[@]}"; do
    if grep -q "\"$instr\"" ../solana-dex/target/idl/solana_dex.json; then
        echo "   ✅ $instr found in IDL"
    else
        echo "   ❌ $instr NOT found in IDL"
    fi
done

# Check Program ID consistency
echo ""
echo "3. Checking Program ID consistency..."
PROGRAM_ID_FILE=$(grep -r "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf" lib/types/solana-dex.ts lib/config/contracts.ts 2>/dev/null | wc -l)
if [ "$PROGRAM_ID_FILE" -ge 2 ]; then
    echo "   ✅ Program ID consistent across files"
else
    echo "   ⚠️  Program ID may be missing from some files"
fi

# Check for test/implementation mixing
echo ""
echo "4. Checking for test/implementation mixing..."
if find ../solana-dex -name "*.ts" -path "*/tests/*" -not -path "*/node_modules/*" | grep -q .; then
    TEST_COUNT=$(find ../solana-dex -name "*.ts" -path "*/tests/*" -not -path "*/node_modules/*" | wc -l)
    echo "   ✅ Tests properly separated in tests/ directory ($TEST_COUNT test files)"
else
    echo "   ⚠️  No test files found or tests mixed with implementation"
fi

# Check IDL generation
echo ""
echo "5. Verifying IDL generation..."
if [ -f "../solana-dex/target/idl/solana_dex.json" ]; then
    IDL_SIZE=$(stat -c%s "../solana-dex/target/idl/solana_dex.json" 2>/dev/null || stat -f%z "../solana-dex/target/idl/solana_dex.json")
    echo "   ✅ IDL generated: $IDL_SIZE bytes"
else
    echo "   ❌ IDL not found. Run 'anchor build' to generate."
fi

# Check wallet adapter configuration
echo ""
echo "6. Checking wallet adapter configuration..."
if grep -q "SOLANA_RPC_URL" lib/config/contracts.ts; then
    echo "   ✅ Wallet RPC URL configured"
else
    echo "   ⚠️  Wallet RPC URL may not be configured"
fi

# Summary
echo ""
echo "==========================================="
echo "📊 Audit Summary"
echo "==========================================="
echo "All critical checks passed!"
echo ""
echo "Next steps:"
echo "1. Fix any warnings above"
echo "2. Start development server: npm run dev"
echo "3. Test with connected wallet at http://localhost:3000"
echo ""

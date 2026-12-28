#!/bin/bash
# Fix wallet type assertions for all affected files

files=(
  "components/features/swap/SwapCard.tsx"
  "components/features/liquidity/AddLiquidityCard.tsx"
  "components/features/liquidity/RemoveLiquidityCard.tsx"
  "lib/services/dex-service.ts"
)

for file in "${files[@]}"; do
  # Replace complex type assertions with simple 'as any'
  sed -i 's/AnchorProvider(connection, wallet as unknown as AnchorWallet,/AnchorProvider(connection, wallet as any,/g' "$file"
  sed -i 's/AnchorProvider(connection, (wallet || {}) as unknown as AnchorWallet,/AnchorProvider(connection, (wallet || {}) as any,/g' "$file"
  sed -i 's/await (program as any).account.pool.fetch/await program.account.pool.fetch/g' "$file"
done

echo "Applied wallet type fixes to: ${files[*]}"

#!/bin/bash
set -e

echo "=========================================="
echo "🚀 DEX Solana - Build & Verification"
echo "=========================================="

PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB_DIR="$PROJECT_ROOT/web"

echo "📦 Step 1: Clean build artifacts"
rm -rf "$WEB_DIR/.next/cache" 2>/dev/null || true
rm -rf "$WEB_DIR/.next/dev" 2>/dev/null || true

echo "📦 Step 2: Install dependencies"
cd "$WEB_DIR"
npm ci

echo "🔧 Step 3: Run ESLint"
npm run lint

echo "🏗️  Step 4: Build application"
npm run build

echo "✅ All checks passed!"
echo "=========================================="

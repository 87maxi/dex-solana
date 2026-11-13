---
name: SurfPool Deployment
description: Local deployment configuration for SurfPool testnet (localhost:8090)
type: project
category: environment_configuration
keywords:
  - "SurfPool"
  - "localhost:8090"
  - "deploy script"
  - "local testnet"
  - "deployment"
  - "surfpool.sh"
usage_scenarios:
  - "Deploy a SurfPool local"
  - "Testing en testnet local"
  - "Verificar operaciones antes de mainnet"
---

## Regla/Facto

El proyecto usa **SurfPool** como testnet local en `localhost:8090` para testing antes de deploy a Solana testnet/mainnet.

## Why:

SurfPool es ideal para testing porque:
1. **Local**: No requiere conexión a internet o infraestructura externa
2. **Fast**: Deploy y testing rápido en localhost
3. **Free**: Sin costo de gas fees reales
4. **Real Environment**: Ambiente Solana real, no simulated

## How to apply:

**Deploy Script (deploy-surfpool.sh):**
```bash
#!/bin/bash
set -e

echo "🚀 Deploying DEX Solana to SurfPool..."

# Stop existing SurfPool if running
curl -X POST http://localhost:8090/stop 2>/dev/null || true

# Start SurfPool
echo "🌊 Starting SurfPool..."
surfpool start --port 8090 &
SURFPOOL_PID=$!

# Wait for SurfPool to be ready
echo "⏳ Waiting for SurfPool to be ready..."
sleep 10

# Build Anchor program
echo "🔨 Building Anchor program..."
cd solana-dex
anchor build

# Deploy to SurfPool
echo "📦 Deploying to SurfPool (localhost:8090)..."
anchor deploy --provider.url http://localhost:8090

# Verify deployment
echo "✅ Verification..."
anchor idl
anchor run verify

# Cleanup background process
kill $SURFPOOL_PID 2>/dev/null || true

echo "✅ Deployment complete!"
```

**Usage:**
```bash
chmod +x deploy-surfpool.sh
./deploy-surfpool.sh
```

## SurfPool Configuration:

**Anchor.toml:**
```toml
[provider]
cluster = "localnet"
wallet = "~/.config/solana/id.json"

[programs.localnet]
solana_dex = "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf"

[registry]
url = "https://api.anchorzero.io/registry"

[settings]
cluster_url = "http://localhost:8090"
```

**Frontend Configuration:**
```typescript
// web/lib/config/contracts.ts
export const SOLANA_DEX_PROGRAM_ID = "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf";

// web/lib/services/dex-service.ts
const provider = new AnchorProvider(
  connection, 
  wallet, 
  { commitment: "processed" }
);
// connection URL: http://localhost:8090 for SurfPool
```

## Deployment Workflow:

1. **Start SurfPool:**
   ```bash
   surfpool start --port 8090
   ```

2. **Build Program:**
   ```bash
   cd solana-dex
   anchor build
   ```

3. **Deploy:**
   ```bash
   anchor deploy --provider.url http://localhost:8090
   ```

4. **Run Tests:**
   ```bash
   anchor test --provider.url http://localhost:8090
   ```

5. **Interact with Frontend:**
   ```bash
   cd web
   npm run dev
   # Access: http://localhost:3000
   ```

## Testing Checklist:

- [ ] Deploy program to SurfPool
- [ ] Initialize pool
- [ ] Execute swap (verify fees)
- [ ] Add liquidity (verify sqrt calculation)
- [ ] Remove liquidity
- [ ] Withdraw protocol fees (owner only)
- [ ] Slippage protection works
- [ ] Frontend connects to SurfPool

## Next Steps After SurfPool:

1. **Solana Testnet:**
   ```bash
   anchor deploy --provider.cluster testnet
   ```

2. **Mainnet Deploy:**
   - [ ] External audit (recomendado)
   - [ ] Security verification
   - [ ] Final testing
   - [ ] Mainnet deployment

## Related Files:
- `deploy-surfpool.sh` - Deployment script
- `solana-dex/Anchor.toml` - Configuration
- `web/lib/config/contracts.ts` - Frontend config
- `PROJECT_FINAL_REPORT.md` - Next steps

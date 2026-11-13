---
name: Program ID Configuration
description: Correct Program ID (6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf) for Anchor program deployment
type: project
category: environment_configuration
keywords:
  - "Program ID"
  - "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf"
  - "Anchor program"
  - "program address"
  - "contracts config"
  - "deployment ID"
usage_scenarios:
  - "Configurar Program ID en frontend"
  - "Deploy Anchor program a network"
  - "Actualizar contratos frontend"
---

## Regla/Facto

El Program ID del DEX Solana es:
**`6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf`**

Este ID se debe usar en todas las configuraciones del frontend y en `Anchor.toml`.

## Why:

El Program ID es crítico porque:
1. **Identificación**: Every program en Solana tiene un ID único
2. **Frontend**: Wallet y dapps necesitan el ID correcto para interactuar
3. **Deployment**: Anchor lo registra en network durante deploy
4. **Consistency**: Todos los componentes deben usar el mismo ID

Usar un ID incorrecto resulta en "Program not found" errors.

## How to apply:

**En web/lib/config/contracts.ts:**
```typescript
export const SOLANA_DEX_PROGRAM_ID = "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf";
export const SOLANA_TOKEN_A_MINT = "TuTokenAMintPubkey";
export const SOLANA_TOKEN_B_MINT = "TuTokenBMintPubkey";
```

**En solana-dex/Anchor.toml:**
```toml
[toolchain]
anchor_version = "0.32.1"

[programs.localnet]
solana_dex = "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf"

[registry]
url = "https://api.anchorzero.io/registry"
```

**En web/lib/types/solana-dex.ts:**
```typescript
import { IDL, PROGRAM_ID, SolanaDexIDL } from "./solana-dex";

// PROGRAM_ID debe coincidir con Anchor.toml y deployment
export { PROGRAM_ID, IDL, SolanaDexIDL };
```

**En web/lib/services/dex-service.ts:**
```typescript
import { SOLANA_DEX_PROGRAM_ID, ... } from "@/lib/config/contracts";

// En solanaSwap():
const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
const program = new Program(IDL as SolanaDexIDL, programId, provider);
```

## Common Errors & Fixes:

**Error:** "@coral-xyz/anchor": "^0.30.1" vs programa 0.32.1
**Fix:** Actualizar package.json a `"@coral-xyz/anchor": "^0.32.1"`

**Error:** Program ID incorrecto en contracts.ts
**Verbatim:** "5p8iy2yZWb4xjHj17AAoZwAFzFY4Zh4c2e3dV32uRRH3"
**Fix:** Actualizar a "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf"

## Deployment Checklist:
1. ✅ Anchor.toml tiene el Program ID correcto
2. ✅ web/lib/config/contracts.ts tiene el mismo ID
3. ✅ IDL generated match el programa deployed
4. ✅ Frontend usa SOLANA_DEX_PROGRAM_ID constant

## Related Files:
- `web/lib/config/contracts.ts` - Frontend configuration
- `solana-dex/Anchor.toml` - Anchor deployment config
- `solana-dex/programs/solana-dex/Cargo.toml` - Program ID declaration

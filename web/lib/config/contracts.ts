// Configuración de direcciones de contrato

// Para Solana (Main DEX)
export const SOLANA_DEX_PROGRAM_ID = 
  process.env.NEXT_PUBLIC_DEX_PROGRAM_ID || "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf";

export const SOLANA_TOKEN_A_MINT = 
  process.env.NEXT_PUBLIC_TOKEN_A_MINT || "";

export const SOLANA_TOKEN_B_MINT = 
  process.env.NEXT_PUBLIC_TOKEN_B_MINT || "";

// RPC URL
export const SOLANA_RPC_URL = 
  process.env.NEXT_PUBLIC_RPC_URL || "http://localhost:8899";

// Nota: Las direcciones EVM no se usan en la versión Solana del DEX
export const EVM_TOKEN_A_ADDRESS = "";
export const EVM_TOKEN_B_ADDRESS = "";
export const EVM_DEX_ADDRESS = "";

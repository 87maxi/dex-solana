use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

// Fee module for protocol and LP fee calculations
mod fees;
use fees::FeeBreakdown;

// Program ID - must match the deployed program
// IMPORTANT: Update this when deploying to different clusters
// Localnet: 6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf
// Devnet/Mainnet: Will be different after deployment
declare_id!("6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf");

#[program]
pub mod solana_dex {
    use super::*;

    pub fn initialize_pool(
        ctx: Context<InitializePool>,
        token_a_amount: u64,
        token_b_amount: u64,
    ) -> Result<()> {
        let pool = &mut ctx.accounts.pool;
        require!(!pool.is_initialized, ErrorCode::PoolAlreadyInitialized);
        pool.token_a_reserve = token_a_amount;
        pool.token_b_reserve = token_b_amount;
        pool.token_a_mint = ctx.accounts.token_a_mint.key();
        pool.token_b_mint = ctx.accounts.token_b_mint.key();
        pool.authority = ctx.accounts.authority.key();
        pool.is_initialized = true;

        // Initialize fee tracking fields
        pool.protocol_fee_a = 0;
        pool.protocol_fee_b = 0;
        pool.total_lp_supply = 0;

        Ok(())
    }

    pub fn swap(ctx: Context<Swap>, amount_in: u64, minimum_amount_out: u64) -> Result<u64> {
        // Calculate fee breakdown: 0.3% total = 0.1% protocol + 0.2% LP
        let fee_breakdown = FeeBreakdown::calculate_from_input(amount_in);
        let total_fee = fee_breakdown.total_fee;
        let protocol_fee = fee_breakdown.protocol_fee;
        let pool_fee = fee_breakdown.pool_fee;

        // Calculate amount_out using amount_in - total_fee
        let amount_in_after_fee = amount_in
            .checked_sub(total_fee)
            .ok_or(ErrorCode::ArithmeticOverflow)?;

        let amount_out = calculate_swap_amount(
            ctx.accounts.pool.token_a_reserve,
            ctx.accounts.pool.token_b_reserve,
            amount_in_after_fee,
        )?;

        // Check minimum amount out (slippage protection)
        require!(
            amount_out >= minimum_amount_out,
            ErrorCode::SlippageExceeded
        );

        // Accumulate protocol fees in pool
        if ctx.accounts.token_a_mint.key() == ctx.accounts.pool.token_a_mint {
            ctx.accounts.pool.protocol_fee_a = ctx
                .accounts
                .pool
                .protocol_fee_a
                .checked_add(protocol_fee)
                .ok_or(ErrorCode::ArithmeticOverflow)?;
        } else {
            ctx.accounts.pool.protocol_fee_b = ctx
                .accounts
                .pool
                .protocol_fee_b
                .checked_add(protocol_fee)
                .ok_or(ErrorCode::ArithmeticOverflow)?;
        }

        // Transfer tokens from user to pool (full amount_in)
        let cpi_accounts = Transfer {
            from: ctx.accounts.user_token_in.to_account_info(),
            to: ctx.accounts.dex_token_in.to_account_info(),
            authority: ctx.accounts.user.to_account_info(),
        };
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
        token::transfer(cpi_ctx, amount_in)?;

        // Transfer tokens from pool to user
        let cpi_accounts = Transfer {
            from: ctx.accounts.dex_token_out.to_account_info(),
            to: ctx.accounts.user_token_out.to_account_info(),
            authority: ctx.accounts.pool.to_account_info(),
        };
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
        token::transfer(cpi_ctx, amount_out)?;

        // Update reserves: add amount_in (full), subtract amount_out
        // LP fees (0.2%) stay in reserves, protocol fees (0.1%) tracked separately
        ctx.accounts.pool.token_a_reserve = ctx
            .accounts
            .pool
            .token_a_reserve
            .checked_add(amount_in)
            .unwrap();
        ctx.accounts.pool.token_b_reserve = ctx
            .accounts
            .pool
            .token_b_reserve
            .checked_sub(amount_out)
            .unwrap();

        msg!(
            "Swap: amount_in={}, amount_out={}, protocol_fee={}, lp_fee={}",
            amount_in,
            amount_out,
            protocol_fee,
            pool_fee
        );

        Ok(amount_out)
    }

    pub fn add_liquidity(
        ctx: Context<AddLiquidity>,
        token_a_amount: u64,
        token_b_amount: u64,
    ) -> Result<()> {
        // Calculate LP tokens to mint
        let total_supply = ctx.accounts.lp_mint.supply;

        let lp_tokens_to_mint = if total_supply == 0 {
            // First liquidity: use sqrt() for fair calculation
            // Formula: sqrt(token_a * token_b) ensures fair representation
            sqrt(token_a_amount.checked_mul(token_b_amount).unwrap())
                .ok_or(ErrorCode::InvalidPool)?
        } else {
            // Subsequent liquidity: proportional to reserves
            let from_a = token_a_amount
                .checked_mul(total_supply)
                .unwrap()
                .checked_div(ctx.accounts.pool.token_a_reserve)
                .unwrap();

            let from_b = token_b_amount
                .checked_mul(total_supply)
                .unwrap()
                .checked_div(ctx.accounts.pool.token_b_reserve)
                .unwrap();

            std::cmp::min(from_a, from_b)
        };

        require!(lp_tokens_to_mint > 0, ErrorCode::InvalidPool);

        // Update total_lp_supply in pool
        ctx.accounts.pool.total_lp_supply = ctx
            .accounts
            .pool
            .total_lp_supply
            .checked_add(lp_tokens_to_mint)
            .ok_or(ErrorCode::ArithmeticOverflow)?;

        // Mint LP tokens to user
        let cpi_accounts = token::MintTo {
            mint: ctx.accounts.lp_mint.to_account_info(),
            to: ctx.accounts.user_lp_token.to_account_info(),
            authority: ctx.accounts.pool.to_account_info(),
        };
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
        token::mint_to(cpi_ctx, lp_tokens_to_mint)?;

        // Transfer tokens from user to pool
        let cpi_accounts = Transfer {
            from: ctx.accounts.user_token_a.to_account_info(),
            to: ctx.accounts.dex_token_a.to_account_info(),
            authority: ctx.accounts.user.to_account_info(),
        };
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
        token::transfer(cpi_ctx, token_a_amount)?;

        let cpi_accounts = Transfer {
            from: ctx.accounts.user_token_b.to_account_info(),
            to: ctx.accounts.dex_token_b.to_account_info(),
            authority: ctx.accounts.user.to_account_info(),
        };
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
        token::transfer(cpi_ctx, token_b_amount)?;

        // Update reserves
        ctx.accounts.pool.token_a_reserve = ctx
            .accounts
            .pool
            .token_a_reserve
            .checked_add(token_a_amount)
            .unwrap();
        ctx.accounts.pool.token_b_reserve = ctx
            .accounts
            .pool
            .token_b_reserve
            .checked_add(token_b_amount)
            .unwrap();

        Ok(())
    }

    pub fn remove_liquidity(ctx: Context<RemoveLiquidity>, lp_amount: u64) -> Result<()> {
        // Calculate amounts to return
        let token_a_amount = ctx
            .accounts
            .pool
            .token_a_reserve
            .checked_mul(lp_amount)
            .unwrap()
            .checked_div(ctx.accounts.lp_mint.supply)
            .unwrap();

        let token_b_amount = ctx
            .accounts
            .pool
            .token_b_reserve
            .checked_mul(lp_amount)
            .unwrap()
            .checked_div(ctx.accounts.lp_mint.supply)
            .unwrap();

        // Burn LP tokens from user
        let cpi_accounts = token::Burn {
            mint: ctx.accounts.lp_mint.to_account_info(),
            from: ctx.accounts.user_lp_token.to_account_info(),
            authority: ctx.accounts.user.to_account_info(),
        };
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
        token::burn(cpi_ctx, lp_amount)?;

        // Transfer tokens from pool to user
        let cpi_accounts = Transfer {
            from: ctx.accounts.dex_token_a.to_account_info(),
            to: ctx.accounts.user_token_a.to_account_info(),
            authority: ctx.accounts.pool.to_account_info(),
        };
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
        token::transfer(cpi_ctx, token_a_amount)?;

        let cpi_accounts = Transfer {
            from: ctx.accounts.dex_token_b.to_account_info(),
            to: ctx.accounts.user_token_b.to_account_info(),
            authority: ctx.accounts.pool.to_account_info(),
        };
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
        token::transfer(cpi_ctx, token_b_amount)?;

        // Update reserves
        ctx.accounts.pool.token_a_reserve = ctx
            .accounts
            .pool
            .token_a_reserve
            .checked_sub(token_a_amount)
            .unwrap();
        ctx.accounts.pool.token_b_reserve = ctx
            .accounts
            .pool
            .token_b_reserve
            .checked_sub(token_b_amount)
            .unwrap();

        Ok(())
    }

    /// Withdraw accumulated protocol fees
    ///
    /// Only the pool authority can withdraw fees.
    /// Fees are transferred from dex vaults to owner's token accounts.
    ///
    /// # Arguments
    /// * `ctx` - WithdrawProtocolFees context with all required accounts
    ///
    /// # Errors
    /// * `PoolNotInitialized` - If pool is not initialized
    /// * `Unauthorized` - If signer is not pool authority
    /// * `NoFeesToWithdraw` - If no fees are accumulated
    pub fn withdraw_protocol_fees(ctx: Context<WithdrawProtocolFees>) -> Result<()> {
        let pool = &ctx.accounts.pool;

        // Verify pool is initialized
        require!(pool.is_initialized, ErrorCode::PoolAlreadyInitialized);

        // Verify owner is pool authority
        require!(
            pool.authority == ctx.accounts.owner.key(),
            ErrorCode::Unauthorized
        );

        // Get fee amounts
        let fee_a = ctx.accounts.pool.protocol_fee_a;
        let fee_b = ctx.accounts.pool.protocol_fee_b;

        // Require at least one fee type to have amount
        require!(fee_a > 0 || fee_b > 0, ErrorCode::NoFeesToWithdraw);

        // Reset fees to 0
        ctx.accounts.pool.protocol_fee_a = 0;
        ctx.accounts.pool.protocol_fee_b = 0;

        // Transfer token A fees (if any)
        if fee_a > 0 {
            let cpi_accounts = Transfer {
                from: ctx.accounts.dex_token_a.to_account_info(),
                to: ctx.accounts.owner_token_a.to_account_info(),
                authority: ctx.accounts.pool.to_account_info(),
            };
            let cpi_ctx =
                CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
            token::transfer(cpi_ctx, fee_a)?;
        }

        // Transfer token B fees (if any)
        if fee_b > 0 {
            let cpi_accounts = Transfer {
                from: ctx.accounts.dex_token_b.to_account_info(),
                to: ctx.accounts.owner_token_b.to_account_info(),
                authority: ctx.accounts.pool.to_account_info(),
            };
            let cpi_ctx =
                CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
            token::transfer(cpi_ctx, fee_b)?;
        }

        msg!("Protocol fees withdrawn: fee_a={}, fee_b={}", fee_a, fee_b);

        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitializePool<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + 32 + 32 + 8 + 8 + 32 + 1 + 32 + 32 + 8 + 7, // 190 bytes total
        // Breakdown:
        // 8 = discriminator
        // 32 = token_a_mint
        // 32 = token_b_mint
        // 8 = token_a_reserve
        // 8 = token_b_reserve
        // 32 = authority
        // 1 = is_initialized
        // 32 = protocol_fee_a (NUEVO)
        // 32 = protocol_fee_b (NUEVO)
        // 8 = total_lp_supply (NUEVO)
        // 7 = padding for 8-byte alignment
        seeds = [b"pool", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
        bump
    )]
    pub pool: Account<'info, Pool>,
    pub token_a_mint: Account<'info, Mint>,
    pub token_b_mint: Account<'info, Mint>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Swap<'info> {
    #[account(
        mut,
        seeds = [b"pool", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
        bump
    )]
    pub pool: Account<'info, Pool>,
    pub token_a_mint: Account<'info, Mint>,
    pub token_b_mint: Account<'info, Mint>,
    #[account(mut)]
    pub user_token_in: Account<'info, TokenAccount>,
    #[account(mut)]
    pub user_token_out: Account<'info, TokenAccount>,
    #[account(mut)]
    pub dex_token_in: Account<'info, TokenAccount>,
    #[account(mut)]
    pub dex_token_out: Account<'info, TokenAccount>,
    pub user: Signer<'info>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AddLiquidity<'info> {
    #[account(
        mut,
        seeds = [b"pool", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
        bump
    )]
    pub pool: Account<'info, Pool>,
    pub token_a_mint: Account<'info, Mint>,
    pub token_b_mint: Account<'info, Mint>,
    #[account(mut)]
    pub user_token_a: Account<'info, TokenAccount>,
    #[account(mut)]
    pub user_token_b: Account<'info, TokenAccount>,
    #[account(mut)]
    pub dex_token_a: Account<'info, TokenAccount>,
    #[account(mut)]
    pub dex_token_b: Account<'info, TokenAccount>,
    #[account(
        mut,
        seeds = [b"lp", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
        bump
    )]
    pub lp_mint: Account<'info, Mint>,
    #[account(mut)]
    pub user_lp_token: Account<'info, TokenAccount>,
    pub user: Signer<'info>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RemoveLiquidity<'info> {
    #[account(
        mut,
        seeds = [b"pool", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
        bump
    )]
    pub pool: Account<'info, Pool>,
    pub token_a_mint: Account<'info, Mint>,
    pub token_b_mint: Account<'info, Mint>,
    #[account(mut)]
    pub user_token_a: Account<'info, TokenAccount>,
    #[account(mut)]
    pub user_token_b: Account<'info, TokenAccount>,
    #[account(mut)]
    pub dex_token_a: Account<'info, TokenAccount>,
    #[account(mut)]
    pub dex_token_b: Account<'info, TokenAccount>,
    #[account(
        mut,
        seeds = [b"lp", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
        bump
    )]
    pub lp_mint: Account<'info, Mint>,
    #[account(mut)]
    pub user_lp_token: Account<'info, TokenAccount>,
    pub user: Signer<'info>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[account]
pub struct Pool {
    pub token_a_mint: Pubkey, // 32 bytes
    pub token_b_mint: Pubkey, // 32 bytes
    pub token_a_reserve: u64, // 8 bytes
    pub token_b_reserve: u64, // 8 bytes
    pub authority: Pubkey,    // 32 bytes
    pub is_initialized: bool, // 1 byte
    pub protocol_fee_a: u64,  // Protocol fees in Token A
    pub protocol_fee_b: u64,  // Protocol fees in Token B
    pub total_lp_supply: u64, // Total LP tokens in circulation
                              // Padding: 7 bytes para alignment a 8 bytes
                              // Total: 175 bytes + discriminator (8) + padding (7) = 190 bytes
}

fn calculate_swap_amount(
    token_a_reserve: u64,
    token_b_reserve: u64,
    amount_in: u64,
) -> Result<u64> {
    // Constant product formula with 0.3% fee
    // x * y = k
    // After swap: (x + amount_in) * (y - amount_out) = k
    // amount_out = (amount_in * y) / (x + amount_in)

    // Apply 0.3% fee (0.3/1000)
    let fee_numerator = 3u64;
    let fee_denominator = 1000u64;

    let amount_in_with_fee = amount_in
        .checked_mul(fee_denominator - fee_numerator)
        .unwrap()
        .checked_div(fee_denominator)
        .unwrap();

    let numerator = amount_in_with_fee.checked_mul(token_b_reserve).unwrap();
    let denominator = token_a_reserve.checked_add(amount_in_with_fee).unwrap();

    Ok(numerator.checked_div(denominator).unwrap())
}

/// Context for withdrawing protocol fees
#[derive(Accounts)]
pub struct WithdrawProtocolFees<'info> {
    /// Owner/signer withdrawing fees
    #[account(mut)]
    pub owner: Signer<'info>,

    /// Pool account containing fee balances
    #[account(
        mut,
        seeds = [b"pool", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
        bump
    )]
    pub pool: Account<'info, Pool>,

    /// Token A mint
    pub token_a_mint: Account<'info, Mint>,

    /// Token B mint
    pub token_b_mint: Account<'info, Mint>,

    /// User's token A account (to receive fees)
    #[account(mut)]
    pub owner_token_a: Account<'info, TokenAccount>,

    /// User's token B account (to receive fees)
    #[account(mut)]
    pub owner_token_b: Account<'info, TokenAccount>,

    /// DEX vault for token A (source of fees)
    #[account(mut)]
    pub dex_token_a: Account<'info, TokenAccount>,

    /// DEX vault for token B (source of fees)
    #[account(mut)]
    pub dex_token_b: Account<'info, TokenAccount>,

    /// Token program for CPI
    pub token_program: Program<'info, Token>,

    /// System program (required by Anchor)
    pub system_program: Program<'info, System>,
}

/// Calculate square root of u64 value
///
/// Used for LP token calculation in first liquidity provision.
/// Implements Newton-Raphson method for integer square root.
///
/// # Arguments
/// * `value` - Number to calculate square root of
///
/// # Returns
/// * `Some(u64)` - Integer square root
/// * `None` - If value is 0
///
/// # Example
/// ```
/// assert_eq!(sqrt(4), Some(2));
/// assert_eq!(sqrt(9), Some(3));
/// assert_eq!(sqrt(1000000), Some(1000));
/// ```
fn sqrt(value: u64) -> Option<u64> {
    if value == 0 {
        return Some(0);
    }

    let mut x = value;
    let mut y = (x + 1) / 2;

    while y < x {
        x = y;
        y = (value / y + y) / 2;
    }

    Some(x)
}

#[error_code]
pub enum ErrorCode {
    #[msg("Slippage exceeded")]
    SlippageExceeded,
    #[msg("Invalid pool")]
    InvalidPool,
    #[msg("Pool already initialized")]
    PoolAlreadyInitialized,
    #[msg("Arithmetic overflow")]
    ArithmeticOverflow,
    #[msg("No fees to withdraw")]
    NoFeesToWithdraw,
    #[msg("Unauthorized")]
    Unauthorized,
}

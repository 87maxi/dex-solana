use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

mod fees;
use fees::FeeBreakdown;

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
        pool.protocol_fee_a = 0;
        pool.protocol_fee_b = 0;
        pool.total_lp_supply = 0;
        Ok(())
    }

    pub fn swap(ctx: Context<Swap>, amount_in: u64, minimum_amount_out: u64) -> Result<u64> {
        let fee_breakdown = FeeBreakdown::calculate_from_input(amount_in);
        let total_fee = fee_breakdown.total_fee;
        let protocol_fee = fee_breakdown.protocol_fee;
        let pool_fee = fee_breakdown.pool_fee;

        let amount_in_after_fee = amount_in
            .checked_sub(total_fee)
            .ok_or(ErrorCode::ArithmeticOverflow)?;

        let amount_out = calculate_swap_amount(
            ctx.accounts.pool.token_a_reserve,
            ctx.accounts.pool.token_b_reserve,
            amount_in_after_fee,
        )?;

        require!(
            amount_out >= minimum_amount_out,
            ErrorCode::SlippageExceeded
        );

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

        let cpi_accounts = Transfer {
            from: ctx.accounts.user_token_in.to_account_info(),
            to: ctx.accounts.dex_token_in.to_account_info(),
            authority: ctx.accounts.user.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
        token::transfer(cpi_ctx, amount_in)?;

        let cpi_accounts = Transfer {
            from: ctx.accounts.dex_token_out.to_account_info(),
            to: ctx.accounts.user_token_out.to_account_info(),
            authority: ctx.accounts.pool.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
        token::transfer(cpi_ctx, amount_out)?;

        ctx.accounts.pool.token_a_reserve = ctx
            .accounts
            .pool
            .token_a_reserve
            .checked_add(amount_in)
            .ok_or(ErrorCode::ArithmeticOverflow)?;
        ctx.accounts.pool.token_b_reserve = ctx
            .accounts
            .pool
            .token_b_reserve
            .checked_sub(amount_out)
            .ok_or(ErrorCode::ArithmeticOverflow)?;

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
        // Ensure pool is already initialized
        require!(ctx.accounts.pool.is_initialized, ErrorCode::InvalidPool);
        
        let total_supply = ctx.accounts.lp_mint.supply;

        let lp_tokens_to_mint = if total_supply == 0 {
            sqrt(token_a_amount.checked_mul(token_b_amount).ok_or(ErrorCode::ArithmeticOverflow)?)
                .ok_or(ErrorCode::InvalidPool)?
        } else {
            let from_a = token_a_amount
                .checked_mul(total_supply)
                .ok_or(ErrorCode::ArithmeticOverflow)?
                .checked_div(ctx.accounts.pool.token_a_reserve)
                .ok_or(ErrorCode::InvalidPool)?;

            let from_b = token_b_amount
                .checked_mul(total_supply)
                .ok_or(ErrorCode::ArithmeticOverflow)?
                .checked_div(ctx.accounts.pool.token_b_reserve)
                .ok_or(ErrorCode::InvalidPool)?;

            std::cmp::min(from_a, from_b)
        };

        require!(lp_tokens_to_mint > 0, ErrorCode::InvalidPool);

        ctx.accounts.pool.total_lp_supply = ctx
            .accounts
            .pool
            .total_lp_supply
            .checked_add(lp_tokens_to_mint)
            .ok_or(ErrorCode::ArithmeticOverflow)?;

        let cpi_accounts = token::MintTo {
            mint: ctx.accounts.lp_mint.to_account_info(),
            to: ctx.accounts.user_lp_token.to_account_info(),
            authority: ctx.accounts.pool.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
        token::mint_to(cpi_ctx, lp_tokens_to_mint)?;

        let cpi_accounts = Transfer {
            from: ctx.accounts.user_token_a.to_account_info(),
            to: ctx.accounts.dex_token_a.to_account_info(),
            authority: ctx.accounts.user.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
        token::transfer(cpi_ctx, token_a_amount)?;

        let cpi_accounts = Transfer {
            from: ctx.accounts.user_token_b.to_account_info(),
            to: ctx.accounts.dex_token_b.to_account_info(),
            authority: ctx.accounts.user.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
        token::transfer(cpi_ctx, token_b_amount)?;

        ctx.accounts.pool.token_a_reserve = ctx
            .accounts
            .pool
            .token_a_reserve
            .checked_add(token_a_amount)
            .ok_or(ErrorCode::ArithmeticOverflow)?;
        ctx.accounts.pool.token_b_reserve = ctx
            .accounts
            .pool
            .token_b_reserve
            .checked_add(token_b_amount)
            .ok_or(ErrorCode::ArithmeticOverflow)?;

        Ok(())
    }

    pub fn remove_liquidity(ctx: Context<RemoveLiquidity>, lp_amount: u64) -> Result<()> {
        let token_a_amount = ctx
            .accounts
            .pool
            .token_a_reserve
            .checked_mul(lp_amount)
            .ok_or(ErrorCode::ArithmeticOverflow)?
            .checked_div(ctx.accounts.lp_mint.supply)
            .ok_or(ErrorCode::InvalidPool)?;

        let token_b_amount = ctx
            .accounts
            .pool
            .token_b_reserve
            .checked_mul(lp_amount)
            .ok_or(ErrorCode::ArithmeticOverflow)?
            .checked_div(ctx.accounts.lp_mint.supply)
            .ok_or(ErrorCode::InvalidPool)?;

        let cpi_accounts = token::Burn {
            mint: ctx.accounts.lp_mint.to_account_info(),
            from: ctx.accounts.user_lp_token.to_account_info(),
            authority: ctx.accounts.user.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
        token::burn(cpi_ctx, lp_amount)?;

        let cpi_accounts = Transfer {
            from: ctx.accounts.dex_token_a.to_account_info(),
            to: ctx.accounts.user_token_a.to_account_info(),
            authority: ctx.accounts.pool.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
        token::transfer(cpi_ctx, token_a_amount)?;

        let cpi_accounts = Transfer {
            from: ctx.accounts.dex_token_b.to_account_info(),
            to: ctx.accounts.user_token_b.to_account_info(),
            authority: ctx.accounts.pool.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
        token::transfer(cpi_ctx, token_b_amount)?;

        ctx.accounts.pool.token_a_reserve = ctx
            .accounts
            .pool
            .token_a_reserve
            .checked_sub(token_a_amount)
            .ok_or(ErrorCode::ArithmeticOverflow)?;
        ctx.accounts.pool.token_b_reserve = ctx
            .accounts
            .pool
            .token_b_reserve
            .checked_sub(token_b_amount)
            .ok_or(ErrorCode::ArithmeticOverflow)?;

        Ok(())
    }

    /// Withdraw accumulated protocol fees
    pub fn withdraw_protocol_fees(ctx: Context<WithdrawProtocolFees>) -> Result<()> {
        let pool = &ctx.accounts.pool;

        require!(pool.is_initialized, ErrorCode::PoolAlreadyInitialized);
        require!(
            pool.authority == ctx.accounts.owner.key(),
            ErrorCode::Unauthorized
        );

        let fee_a = ctx.accounts.pool.protocol_fee_a;
        let fee_b = ctx.accounts.pool.protocol_fee_b;

        require!(fee_a > 0 || fee_b > 0, ErrorCode::NoFeesToWithdraw);

        ctx.accounts.pool.protocol_fee_a = 0;
        ctx.accounts.pool.protocol_fee_b = 0;

        if fee_a > 0 {
            let cpi_accounts = Transfer {
                from: ctx.accounts.dex_token_a.to_account_info(),
                to: ctx.accounts.owner_token_a.to_account_info(),
                authority: ctx.accounts.pool.to_account_info(),
            };
            let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
            token::transfer(cpi_ctx, fee_a)?;
        }

        if fee_b > 0 {
            let cpi_accounts = Transfer {
                from: ctx.accounts.dex_token_b.to_account_info(),
                to: ctx.accounts.owner_token_b.to_account_info(),
                authority: ctx.accounts.pool.to_account_info(),
            };
            let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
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
    pub token_a_mint: Pubkey,
    pub token_b_mint: Pubkey,
    pub token_a_reserve: u64,
    pub token_b_reserve: u64,
    pub authority: Pubkey,
    pub is_initialized: bool,
    pub protocol_fee_a: u64,
    pub protocol_fee_b: u64,
    pub total_lp_supply: u64,
}

fn calculate_swap_amount(
    token_a_reserve: u64,
    token_b_reserve: u64,
    amount_in: u64,
) -> Result<u64> {
    let fee_numerator = 3u64;
    let fee_denominator = 1000u64;

    let amount_in_with_fee = amount_in
        .checked_mul(fee_denominator - fee_numerator)
        .ok_or(ErrorCode::ArithmeticOverflow)?
        .checked_div(fee_denominator)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    let numerator = amount_in_with_fee.checked_mul(token_b_reserve).ok_or(ErrorCode::ArithmeticOverflow)?;
    let denominator = token_a_reserve.checked_add(amount_in_with_fee).ok_or(ErrorCode::ArithmeticOverflow)?;

    Ok(numerator.checked_div(denominator).ok_or(ErrorCode::ArithmeticOverflow)?)
}

#[derive(Accounts)]
pub struct WithdrawProtocolFees<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(
        mut,
        seeds = [b"pool", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
        bump
    )]
    pub pool: Account<'info, Pool>,
    pub token_a_mint: Account<'info, Mint>,
    pub token_b_mint: Account<'info, Mint>,
    #[account(mut)]
    pub owner_token_a: Account<'info, TokenAccount>,
    #[account(mut)]
    pub owner_token_b: Account<'info, TokenAccount>,
    #[account(mut)]
    pub dex_token_a: Account<'info, TokenAccount>,
    #[account(mut)]
    pub dex_token_b: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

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

// SPDX-License-Identifier: MIT
// Fee calculation module for DEX Solana
// Implements protocol fees (0.1%) and LP fees (0.2%) from total 0.3% fee

use anchor_lang::prelude::*;

/// Fee denominator for calculations (10000 = base)
pub const FEE_DENOMINATOR: u64 = 10000;

/// Total fee rate: 30/10000 = 0.3%
pub const TOTAL_FEE_RATE: u64 = 30;

/// Protocol fee rate: 10/10000 = 0.1%
pub const PROTOCOL_FEE_RATE: u64 = 10;

/// LP fee rate: 20/10000 = 0.2%
/// This fee stays in the pool and is distributed to liquidity providers
pub const LP_FEE_RATE: u64 = 20;

/// Breakdown of fees from total
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Default)]
pub struct FeeBreakdown {
    /// Total fee amount (0.3%)
    pub total_fee: u64,
    /// Protocol fee amount (0.1%) - accumulated in pool for admin withdrawal
    pub protocol_fee: u64,
    /// LP fee amount (0.2%) - stays in pool reserves for LPs
    pub pool_fee: u64,
}

impl FeeBreakdown {
    /// Calculate fees based on input amount
    ///
    /// # Arguments
    /// * `amount_in` - Input amount for swap
    ///
    /// # Returns
    /// FeeBreakdown with total, protocol, and pool fees
    ///
    /// # Example
    /// ```
    /// let fees = FeeBreakdown::calculate_from_input(1_000_000);
    /// assert_eq!(fees.total_fee, 3000);    // 0.3%
    /// assert_eq!(fees.protocol_fee, 1000); // 0.1%
    /// assert_eq!(fees.pool_fee, 2000);     // 0.2%
    /// ```
    pub fn calculate_from_input(amount_in: u64) -> Self {
        let total_fee = (amount_in * TOTAL_FEE_RATE) / FEE_DENOMINATOR;
        let protocol_fee = (total_fee * PROTOCOL_FEE_RATE) / TOTAL_FEE_RATE;
        let pool_fee = total_fee - protocol_fee;

        FeeBreakdown {
            total_fee,
            protocol_fee,
            pool_fee,
        }
    }

    /// Calculate fees based on output amount (used for reverse calculations)
    ///
    /// This is useful when estimating swap outcomes in reverse direction
    /// or when implementing advanced AMM features.
    ///
    /// # Arguments
    /// * `amount_out` - Expected output amount
    ///
    /// # Returns
    /// FeeBreakdown with total, protocol, and pool fees
    ///
    /// # Example
    /// ```
    /// let fees = FeeBreakdown::calculate_from_output(1_000_000);
    /// assert_eq!(fees.total_fee, 3000);    // 0.3%
    /// assert_eq!(fees.protocol_fee, 1000); // 0.1%
    /// assert_eq!(fees.pool_fee, 2000);     // 0.2%
    /// ```
    pub fn calculate_from_output(amount_out: u64) -> Self {
        let total_fee = (amount_out * TOTAL_FEE_RATE) / FEE_DENOMINATOR;
        let protocol_fee = (total_fee * PROTOCOL_FEE_RATE) / TOTAL_FEE_RATE;
        let pool_fee = total_fee - protocol_fee;

        FeeBreakdown {
            total_fee,
            protocol_fee,
            pool_fee,
        }
    }

    /// Get protocol fee from total fee amount
    ///
    /// # Arguments
    /// * `total_fee` - Total fee amount
    ///
    /// # Returns
    /// Protocol fee amount (1/3 of total)
    ///
    /// # Example
    /// ```
    /// let protocol_fee = FeeBreakdown::protocol_from_total(3000);
    /// assert_eq!(protocol_fee, 1000);
    /// ```
    pub fn protocol_from_total(total_fee: u64) -> u64 {
        (total_fee * PROTOCOL_FEE_RATE) / TOTAL_FEE_RATE
    }

    /// Get LP fee from total fee amount
    ///
    /// # Arguments
    /// * `total_fee` - Total fee amount
    ///
    /// # Returns
    /// LP fee amount (2/3 of total)
    ///
    /// # Example
    /// ```
    /// let lp_fee = FeeBreakdown::lp_from_total(3000);
    /// assert_eq!(lp_fee, 2000);
    /// ```
    pub fn lp_from_total(total_fee: u64) -> u64 {
        total_fee - Self::protocol_from_total(total_fee)
    }

    /// Get total fee amount from protocol fee
    ///
    /// # Arguments
    /// * `protocol_fee` - Protocol fee amount
    ///
    /// # Returns
    /// Total fee amount
    pub fn total_from_protocol(protocol_fee: u64) -> u64 {
        (protocol_fee * TOTAL_FEE_RATE) / PROTOCOL_FEE_RATE
    }

    /// Get total fee amount from LP fee
    ///
    /// # Arguments
    /// * `lp_fee` - LP fee amount
    ///
    /// # Returns
    /// Total fee amount
    pub fn total_from_lp(lp_fee: u64) -> u64 {
        (lp_fee * TOTAL_FEE_RATE) / LP_FEE_RATE
    }
}

/// Custom error codes for fee calculations
#[error_code]
pub enum FeeError {
    #[msg("Fee calculation overflow")]
    FeeCalculationOverflow,

    #[msg("Invalid fee rate")]
    InvalidFeeRate,

    #[msg("Fee amount cannot be negative")]
    NegativeFeeAmount,

    #[msg("Division by zero in fee calculation")]
    FeeDivisionByZero,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_fee_breakdown_from_input() {
        // Test with 1,000,000 input (should result in 3,000 total fee)
        let fees = FeeBreakdown::calculate_from_input(1_000_000);

        assert_eq!(fees.total_fee, 3_000); // 0.3%
        assert_eq!(fees.protocol_fee, 1_000); // 0.1%
        assert_eq!(fees.pool_fee, 2_000); // 0.2%
    }

    #[test]
    fn test_fee_breakdown_from_output() {
        // Test with 1,000,000 output
        let fees = FeeBreakdown::calculate_from_output(1_000_000);

        assert_eq!(fees.total_fee, 3_000);
        assert_eq!(fees.protocol_fee, 1_000);
        assert_eq!(fees.pool_fee, 2_000);
    }

    #[test]
    fn test_zero_amount() {
        let fees = FeeBreakdown::calculate_from_input(0);

        assert_eq!(fees.total_fee, 0);
        assert_eq!(fees.protocol_fee, 0);
        assert_eq!(fees.pool_fee, 0);
    }

    #[test]
    fn test_large_amount() {
        let fees = FeeBreakdown::calculate_from_input(1_000_000_000_000);

        assert_eq!(fees.total_fee, 3_000_000_000); // 0.3%
        assert_eq!(fees.protocol_fee, 1_000_000_000); // 0.1%
        assert_eq!(fees.pool_fee, 2_000_000_000); // 0.2%
    }

    #[test]
    fn test_constants() {
        assert_eq!(FEE_DENOMINATOR, 10_000);
        assert_eq!(TOTAL_FEE_RATE, 30);
        assert_eq!(PROTOCOL_FEE_RATE, 10);
        assert_eq!(LP_FEE_RATE, 20);

        // Verify rates sum correctly
        assert_eq!(PROTOCOL_FEE_RATE + LP_FEE_RATE, TOTAL_FEE_RATE);
    }

    #[test]
    fn test_protocol_from_total() {
        let protocol_fee = FeeBreakdown::protocol_from_total(3000);
        assert_eq!(protocol_fee, 1000);

        let protocol_fee = FeeBreakdown::protocol_from_total(100);
        assert_eq!(protocol_fee, 33); // 100 * 10 / 30 = 33.33 -> 33
    }

    #[test]
    fn test_lp_from_total() {
        let lp_fee = FeeBreakdown::lp_from_total(3000);
        assert_eq!(lp_fee, 2000);

        let lp_fee = FeeBreakdown::lp_from_total(100);
        assert_eq!(lp_fee, 66); // 100 * 20 / 30 = 66.66 -> 66
    }

    #[test]
    fn test_total_from_protocol() {
        let total = FeeBreakdown::total_from_protocol(1000);
        assert_eq!(total, 3000);
    }

    #[test]
    fn test_total_from_lp() {
        let total = FeeBreakdown::total_from_lp(2000);
        assert_eq!(total, 3000);
    }

    #[test]
    fn test_edge_cases() {
        // Test with minimum nonzero amount
        let fees = FeeBreakdown::calculate_from_input(1);
        assert_eq!(fees.total_fee, 0); // 1 * 30 / 10000 = 0
        assert_eq!(fees.protocol_fee, 0);
        assert_eq!(fees.pool_fee, 0);

        // Test with amount that results in exactly 1 fee
        let fees = FeeBreakdown::calculate_from_input(334); // 334 * 30 / 10000 = 1
        assert_eq!(fees.total_fee, 1);
    }
}

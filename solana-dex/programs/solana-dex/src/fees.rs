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

/// LP fee rate: 20/10000 = 0.2% (FUTURE USE)
#[allow(dead_code)]
pub const LP_FEE_RATE: u64 = 20;

/// Breakdown of fees from total
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Default)]
pub struct FeeBreakdown {
    /// Total fee amount (0.3%)
    pub total_fee: u64,
    /// Protocol fee amount (0.1%)
    pub protocol_fee: u64,
    /// LP fee amount (0.2%)
    pub pool_fee: u64,
}

// Allow unused constants for future use (FeeBreakdown implementation)
#[allow(dead_code)]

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

    /// Calculate fees based on output amount (FUTURE USE)
    #[allow(dead_code)]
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

    /// Get protocol fee from total fee amount (FUTURE USE)
    #[allow(dead_code)]
    pub fn protocol_from_total(total_fee: u64) -> u64 {
        (total_fee * PROTOCOL_FEE_RATE) / TOTAL_FEE_RATE
    }

    /// Get LP fee from total fee amount (FUTURE USE)
    #[allow(dead_code)]
    pub fn lp_from_total(total_fee: u64) -> u64 {
        total_fee - Self::protocol_from_total(total_fee)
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
}

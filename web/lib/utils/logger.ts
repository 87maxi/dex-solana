// =============================================================================
// DEX Solana - Structured Logger
// =============================================================================
// Centralized logging service for consistent error handling across the app
// =============================================================================

/**
 * Log levels
 */
export enum LogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error',
}

/**
 * Log data interface - can be any serializable data
 */
interface LogData {
  [key: string]: unknown;
}

/**
 * Log entry interface
 */
interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  context?: string;
  data?: LogData;
}

/**
 * Logger service
 * Client-side only - does not affect on-chain behavior
 */
class Logger {
  private isDevelopment: boolean;

  constructor() {
    // Check if running in development environment
    this.isDevelopment =
      typeof window !== 'undefined'
        ? window.location.hostname === 'localhost' ||
          window.location.hostname === '127.0.0.1'
        : process.env.NODE_ENV === 'development';
  }

  /**
   * Debug level - detailed information for debugging
   */
  debug(message: string, data?: LogData, context?: string): void {
    if (!this.isDevelopment) return;
    this.log(LogLevel.DEBUG, message, data, context);
  }

  /**
   * Info level - informational messages
   */
  info(message: string, data?: LogData, context?: string): void {
    this.log(LogLevel.INFO, message, data, context);
  }

  /**
   * Warn level - warning messages
   */
  warn(message: string, data?: LogData, context?: string): void {
    this.log(LogLevel.WARN, message, data, context);
  }

  /**
   * Error level - error messages
   */
  error(message: string, data?: LogData, context?: string): void {
    this.log(LogLevel.ERROR, message, data, context);
  }

  private log(
    level: LogLevel,
    message: string,
    data?: LogData,
    context?: string
  ): void {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const _entry: LogEntry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      context,
      data,
    };

    switch (level) {
      case LogLevel.DEBUG:
        // SSR-safe: works in browser and Node.js (server-side)
        if (typeof window !== 'undefined') {
          // Client-side
          if (typeof console !== 'undefined' && console.debug) {
            console.debug('[DEX]', message, data || '');
          }
        } else {
          // Server-side (Node.js)
          if (typeof console !== 'undefined' && console.log) {
            console.log('[DEX]', message, data || '');
          }
        }
        break;
      case LogLevel.INFO:
        if (typeof window !== 'undefined') {
          if (typeof console !== 'undefined' && console.info) {
            console.info('[DEX]', message, data || '');
          }
        } else {
          if (typeof console !== 'undefined' && console.log) {
            console.log('[DEX]', message, data || '');
          }
        }
        break;
      case LogLevel.WARN:
        if (typeof window !== 'undefined') {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[DEX]', message, data || '');
          }
        } else {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[DEX]', message, data || '');
          }
        }
        break;
      case LogLevel.ERROR:
        if (typeof window !== 'undefined') {
          if (typeof console !== 'undefined' && console.error) {
            console.error('[DEX]', message, data || '');
          }
        } else {
          if (typeof console !== 'undefined' && console.error) {
            console.error('[DEX]', message, data || '');
          }
        }
        break;
    }
  }
}

// Export singleton instance
export const logger = new Logger();

/**
 * Create a contextual logger with pre-set context
 */
export function createLogger(context: string): Logger {
  const loggerInstance = new Logger();
  const originalLog = loggerInstance.log.bind(loggerInstance);

  return {
    debug: (message: string, data?: LogData) => originalLog(LogLevel.DEBUG, message, data, context),
    info: (message: string, data?: LogData) => originalLog(LogLevel.INFO, message, data, context),
    warn: (message: string, data?: LogData) => originalLog(LogLevel.WARN, message, data, context),
    error: (message: string, data?: LogData) => originalLog(LogLevel.ERROR, message, data, context),
  };
}

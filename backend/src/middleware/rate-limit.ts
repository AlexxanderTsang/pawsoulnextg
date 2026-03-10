/**
 * Rate Limiting Middleware
 * Prevents API abuse by limiting request rates
 */

import { Request, Response, NextFunction } from 'express';

interface RateLimitConfig {
  windowMs: number; // Time window in milliseconds
  maxRequests: number; // Maximum requests per window
  message?: string;
}

interface RequestRecord {
  count: number;
  resetTime: number;
}

function readIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

class RateLimiter {
  private requests: Map<string, RequestRecord> = new Map();
  private config: RateLimitConfig;

  constructor(config: RateLimitConfig) {
    this.config = config;
    
    // Clean up old entries every minute
    setInterval(() => this.cleanup(), 60000);
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, record] of this.requests.entries()) {
      if (now > record.resetTime) {
        this.requests.delete(key);
      }
    }
  }

  private getKey(req: Request): string {
    const forwardedFor = req.headers['x-forwarded-for'];
    const forwardedIp = Array.isArray(forwardedFor)
      ? forwardedFor[0]
      : forwardedFor?.split(',')[0]?.trim();
    const clientIp = forwardedIp || req.ip || req.socket.remoteAddress || 'unknown';

    // Use user ID if authenticated, otherwise use IP address
    return req.user?.userId || clientIp;
  }

  check(req: Request): { allowed: boolean; remaining: number; resetTime: number } {
    const key = this.getKey(req);
    const now = Date.now();
    const record = this.requests.get(key);

    if (!record || now > record.resetTime) {
      // New window
      const resetTime = now + this.config.windowMs;
      this.requests.set(key, {
        count: 1,
        resetTime
      });
      return {
        allowed: true,
        remaining: this.config.maxRequests - 1,
        resetTime
      };
    }

    if (record.count >= this.config.maxRequests) {
      // Rate limit exceeded
      return {
        allowed: false,
        remaining: 0,
        resetTime: record.resetTime
      };
    }

    // Increment count
    record.count++;
    return {
      allowed: true,
      remaining: this.config.maxRequests - record.count,
      resetTime: record.resetTime
    };
  }
}

/**
 * Create rate limiting middleware
 * @param config Rate limit configuration
 */
export function createRateLimitMiddleware(config: RateLimitConfig) {
  const limiter = new RateLimiter(config);

  return (req: Request, res: Response, next: NextFunction) => {
    const result = limiter.check(req);

    // Add rate limit headers
    res.setHeader('X-RateLimit-Limit', config.maxRequests.toString());
    res.setHeader('X-RateLimit-Remaining', result.remaining.toString());
    res.setHeader('X-RateLimit-Reset', new Date(result.resetTime).toISOString());

    if (!result.allowed) {
      const retryAfter = Math.ceil((result.resetTime - Date.now()) / 1000);
      res.setHeader('Retry-After', retryAfter.toString());
      
      return res.status(429).json({
        success: false,
        error: config.message || 'Too many requests. Please try again later.',
        retryAfter
      });
    }

    next();
  };
}

/**
 * Predefined rate limiters for different endpoints
 */
export const rateLimiters = {
  // Strict rate limit for authentication endpoints
  auth: createRateLimitMiddleware({
    windowMs: readIntEnv('AUTH_RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000), // 15 minutes by default
    maxRequests: readIntEnv('AUTH_RATE_LIMIT_MAX_REQUESTS', 20),
    message: 'Too many authentication attempts. Please try again later.'
  }),

  // Standard rate limit for API endpoints
  api: createRateLimitMiddleware({
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 60,
    message: 'Too many requests. Please slow down.'
  }),

  // Relaxed rate limit for data retrieval
  read: createRateLimitMiddleware({
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 100,
    message: 'Too many requests. Please slow down.'
  }),

  // Strict rate limit for data modification
  write: createRateLimitMiddleware({
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 30,
    message: 'Too many write requests. Please slow down.'
  })
};

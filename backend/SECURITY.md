# Security Implementation Guide

## Overview

The PawSoul Backend API implements comprehensive security measures to protect sensitive pet health data, including glucose readings, voltage measurements, and user information.

## Data Encryption at Rest

### Encryption Service

The `EncryptionService` provides AES-256-GCM encryption for sensitive data at rest:

- **Algorithm**: AES-256-GCM (Galois/Counter Mode)
- **Key Length**: 256 bits
- **Authentication**: Built-in authentication tags for data integrity

### Configuration

Set the encryption key in your environment:

```bash
ENCRYPTION_KEY=your-secure-encryption-key-here
```

**IMPORTANT**: Never use the default encryption key in production!

### Usage

```typescript
import { EncryptionService } from './services/encryption';

const encryption = new EncryptionService();

// Encrypt sensitive data
const encrypted = encryption.encrypt('sensitive data');

// Decrypt data
const decrypted = encryption.decrypt(encrypted);

// Encrypt numeric values (voltage/glucose readings)
const encryptedValue = encryption.encryptNumber(123.45);
const decryptedValue = encryption.decryptNumber(encryptedValue);
```

### What Gets Encrypted

Currently, the encryption service is available for:
- Voltage readings (optional, can be enabled per deployment)
- Glucose test results (optional, can be enabled per deployment)
- Sensitive user data (as needed)

**Note**: Encryption at rest is implemented but not enforced by default to maintain backward compatibility. Enable it in production by modifying the voltage and glucose storage services.

## Secure MQTT Communication

### TLS/SSL Configuration

The `SecureMQTTService` supports encrypted MQTT connections:

```bash
# Enable TLS
MQTT_USE_TLS=true

# Certificate paths
MQTT_CA_PATH=/path/to/ca.crt
MQTT_CERT_PATH=/path/to/client.crt
MQTT_KEY_PATH=/path/to/client.key
```

### Features

- TLS/SSL encryption for all MQTT traffic
- Client certificate authentication
- Automatic reconnection with secure connections
- QoS level 1 for reliable message delivery

### Production Requirements

In production:
- **MUST** use TLS/SSL (`MQTT_USE_TLS=true`)
- **MUST** provide valid CA certificate
- **SHOULD** use client certificates for mutual TLS
- **MUST** set `rejectUnauthorized=true` (automatic in production mode)

## Authentication & Authorization

### Password Requirements

Strong password requirements are enforced:

- Minimum 12 characters
- At least one uppercase letter
- At least one lowercase letter
- At least one number
- At least one special character
- Cannot be a common weak password

### Rate Limiting

Multiple rate limiters protect against abuse:

#### Authentication Endpoints
- **Window**: 15 minutes
- **Max Requests**: 5
- **Applies to**: `/api/auth/login`, `/api/auth/register`

#### API Endpoints (Write)
- **Window**: 1 minute
- **Max Requests**: 30
- **Applies to**: POST, PUT, DELETE operations

#### API Endpoints (Read)
- **Window**: 1 minute
- **Max Requests**: 100
- **Applies to**: GET operations

### Account Lockout

Failed login attempts trigger account lockout:

- **Max Attempts**: 5
- **Lockout Duration**: 15 minutes
- **Automatic Reset**: After lockout period expires

### JWT Token Security

- **Algorithm**: HS256 (HMAC with SHA-256)
- **Expiration**: 7 days (configurable)
- **Secret**: Must be set via `JWT_SECRET` environment variable

**IMPORTANT**: Never use the default JWT secret in production!

## Pet Data Authorization

The `petAuthorizationMiddleware` ensures users can only access their own pets' data:

```typescript
import { authMiddleware } from './middleware/auth';
import { petAuthorizationMiddleware } from './middleware/pet-authorization';

// Protect endpoint
router.get('/api/pets/:petId/glucose', 
  authMiddleware,
  petAuthorizationMiddleware,
  handler
);
```

### How It Works

1. Verifies user is authenticated
2. Extracts `petId` from request params or body
3. Queries database to verify pet ownership
4. Returns 403 Forbidden if user doesn't own the pet
5. Adds pet info to request object for downstream use

## Rate Limiting Implementation

### Usage

```typescript
import { rateLimiters } from './middleware/rate-limit';

// Apply to authentication routes
router.post('/api/auth/login', rateLimiters.auth, loginHandler);

// Apply to API routes
router.post('/api/voltage-readings', rateLimiters.write, voltageHandler);
router.get('/api/glucose/:petId', rateLimiters.read, glucoseHandler);
```

### Custom Rate Limiters

```typescript
import { createRateLimitMiddleware } from './middleware/rate-limit';

const customLimiter = createRateLimitMiddleware({
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 10,
  message: 'Custom rate limit message'
});
```

## Security Headers

The API uses Helmet.js for security headers:

- Content Security Policy
- X-Frame-Options
- X-Content-Type-Options
- Strict-Transport-Security (HSTS)
- X-XSS-Protection

## Production Checklist

Before deploying to production:

- [ ] Set strong `JWT_SECRET` environment variable
- [ ] Set strong `ENCRYPTION_KEY` environment variable
- [ ] Enable MQTT TLS/SSL (`MQTT_USE_TLS=true`)
- [ ] Configure MQTT certificates (CA, client cert, client key)
- [ ] Set `NODE_ENV=production`
- [ ] Review and adjust rate limits for your use case
- [ ] Enable encryption at rest for sensitive data (modify storage services)
- [ ] Set up HTTPS/TLS for API endpoints
- [ ] Configure CORS for your frontend domain
- [ ] Review and update password requirements if needed
- [ ] Set up monitoring and alerting for security events
- [ ] Implement audit logging for sensitive operations

## Security Best Practices

### Environment Variables

Never commit sensitive environment variables to version control:

```bash
# .gitignore
.env
.env.local
.env.production
```

### Database Security

- Use parameterized queries (already implemented)
- Regular backups with encryption
- Restrict database file permissions
- Consider database encryption at rest

### API Security

- Always use HTTPS in production
- Implement CORS with specific origins
- Validate all input data
- Sanitize output data
- Log security events

### Monitoring

Monitor for:
- Failed authentication attempts
- Rate limit violations
- Unusual API access patterns
- MQTT connection failures
- Encryption/decryption errors

## Incident Response

If a security incident occurs:

1. **Immediate**: Rotate JWT secret and encryption keys
2. **Immediate**: Force logout all users (invalidate tokens)
3. **Immediate**: Review access logs
4. **Short-term**: Notify affected users
5. **Short-term**: Patch vulnerabilities
6. **Long-term**: Conduct security audit
7. **Long-term**: Update security procedures

## Contact

For security concerns or to report vulnerabilities, contact: [security@pawsoul.com]

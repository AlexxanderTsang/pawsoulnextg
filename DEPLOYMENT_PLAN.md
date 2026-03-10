# PawSoul NextG - UAT Deployment Plan

> Note: This is strategic planning documentation. For executable commands and the current deployable stack, use `DEPLOYMENT_EXECUTION_GUIDE.md`.

## Overview

This deployment plan outlines the infrastructure and deployment strategy for the PawSoul NextG User Acceptance Testing (UAT) environment. The system consists of three main components:
1. **Backend API** - Node.js/Express REST API with MQTT support
2. **Mobile App** - React-based mobile application
3. **Hardware Integration** - Glucose testing device communication via Bluetooth/MQTT

## Architecture Overview

```
┌─────────────────┐
│  Mobile App     │
│  (React)        │
└────────┬────────┘
         │ HTTPS/WSS
         ▼
┌─────────────────┐      ┌──────────────┐
│  Load Balancer  │◄────►│   MQTT       │
│  (ALB/NLB)      │      │   Broker     │
└────────┬────────┘      └──────────────┘
         │
         ▼
┌─────────────────┐      ┌──────────────┐
│  Backend API    │◄────►│  Database    │
│  (Node.js)      │      │  (SQLite/RDS)│
└─────────────────┘      └──────────────┘
```

---

## 1. Infrastructure Requirements

### 1.1 Cloud Provider Recommendation
**AWS** (Amazon Web Services) - Recommended for:
- Mature IoT services (AWS IoT Core for MQTT)
- Comprehensive monitoring (CloudWatch)
- Easy scaling and managed services
- Strong security features

**Alternative**: Google Cloud Platform or Azure

### 1.2 Compute Resources

#### Backend API Server
- **Service**: AWS ECS (Fargate) or EC2
- **Instance Type**: t3.medium (2 vCPU, 4GB RAM) for UAT
- **Scaling**: 2-3 instances for high availability
- **OS**: Amazon Linux 2 or Ubuntu 22.04 LTS

#### MQTT Broker
- **Service**: AWS IoT Core (managed) OR self-hosted Mosquitto
- **Instance Type**: t3.small (if self-hosted)
- **Connections**: Support for 100+ concurrent device connections

### 1.3 Database

#### Option A: SQLite (Current Development Setup)
- **Pros**: Simple, no additional infrastructure
- **Cons**: Not suitable for production, limited concurrency
- **Recommendation**: Use only for initial UAT if budget constrained

#### Option B: Amazon RDS PostgreSQL (Recommended)
- **Instance**: db.t3.micro (1 vCPU, 1GB RAM)
- **Storage**: 20GB SSD with auto-scaling
- **Backup**: Automated daily backups with 7-day retention
- **Multi-AZ**: Not required for UAT, but recommended for production

### 1.4 Storage
- **S3 Bucket**: For logs, backups, and static assets
- **Size**: 10GB initial allocation
- **Lifecycle**: 30-day retention for logs

### 1.5 Networking
- **VPC**: Dedicated VPC with public and private subnets
- **Load Balancer**: Application Load Balancer (ALB) for HTTPS termination
- **Security Groups**: Restrictive rules (see Security section)
- **DNS**: Route 53 for domain management

---

## 2. Backend API Deployment

### 2.1 Deployment Strategy: Docker Containerization

#### Dockerfile
```dockerfile
FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY backend/package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy application code
COPY backend/dist ./dist
COPY backend/src ./src

# Set environment
ENV NODE_ENV=uat
ENV PORT=3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

EXPOSE 3000

CMD ["node", "dist/index.js"]
```

### 2.2 Environment Configuration

Create `.env.uat` file:
```bash
# Server Configuration
NODE_ENV=uat
PORT=3000
API_BASE_URL=https://api-uat.pawsoul.com

# Database
DATABASE_URL=postgresql://user:pass@uat-db.region.rds.amazonaws.com:5432/pawsoul_uat
# OR for SQLite
DATABASE_PATH=/data/pawsoul-uat.db

# Security
JWT_SECRET=<generate-strong-secret-256-bit>
ENCRYPTION_KEY=<generate-strong-key-256-bit>
SESSION_SECRET=<generate-strong-secret>

# MQTT Configuration
MQTT_BROKER_URL=mqtts://mqtt-uat.pawsoul.com:8883
MQTT_USERNAME=pawsoul_uat
MQTT_PASSWORD=<secure-password>
MQTT_CLIENT_ID=pawsoul-backend-uat

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Logging
LOG_LEVEL=info
LOG_FORMAT=json

# Frontend URL (for CORS)
FRONTEND_URL=https://app-uat.pawsoul.com

# Monitoring
ENABLE_PERFORMANCE_MONITORING=true
ENABLE_ERROR_TRACKING=true

# AWS (if using AWS services)
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=<iam-access-key>
AWS_SECRET_ACCESS_KEY=<iam-secret-key>
```

### 2.3 Deployment Steps

#### Step 1: Build Application
```bash
cd backend
npm install
npm run build
npm test  # Ensure all tests pass
```

#### Step 2: Build Docker Image
```bash
docker build -t pawsoul-backend:uat -f Dockerfile.uat .
docker tag pawsoul-backend:uat <ecr-repo-url>:uat
```

#### Step 3: Push to Container Registry
```bash
# AWS ECR
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <account-id>.dkr.ecr.us-east-1.amazonaws.com
docker push <ecr-repo-url>:uat
```

#### Step 4: Deploy to ECS/Fargate
```bash
# Update ECS service with new task definition
aws ecs update-service \
  --cluster pawsoul-uat \
  --service backend-api \
  --task-definition pawsoul-backend:latest \
  --force-new-deployment
```

### 2.4 Database Migration

#### Initial Setup
```bash
# Connect to database
psql -h uat-db.region.rds.amazonaws.com -U pawsoul_admin -d pawsoul_uat

# Run initialization script
node dist/scripts/init-database.js
```

#### Migration Strategy
- Use database migration tool (e.g., `node-pg-migrate` or `knex`)
- Version control all schema changes
- Test migrations on staging before UAT

---

## 3. MQTT Broker Setup

### 3.1 Option A: AWS IoT Core (Recommended)

#### Configuration
```javascript
// MQTT connection settings
{
  host: 'xxxxx-ats.iot.us-east-1.amazonaws.com',
  port: 8883,
  protocol: 'mqtts',
  clientId: 'pawsoul-backend-uat',
  clean: true,
  reconnectPeriod: 1000,
  connectTimeout: 30000,
  cert: fs.readFileSync('./certs/device-cert.pem'),
  key: fs.readFileSync('./certs/device-key.pem'),
  ca: fs.readFileSync('./certs/root-ca.pem')
}
```

#### Topics Structure
```
pawsoul/uat/devices/{deviceId}/voltage
pawsoul/uat/devices/{deviceId}/glucose
pawsoul/uat/devices/{deviceId}/status
pawsoul/uat/devices/{deviceId}/commands
```

### 3.2 Option B: Self-Hosted Mosquitto

#### Docker Compose
```yaml
version: '3.8'
services:
  mosquitto:
    image: eclipse-mosquitto:2
    ports:
      - "1883:1883"
      - "8883:8883"
    volumes:
      - ./mosquitto/config:/mosquitto/config
      - ./mosquitto/data:/mosquitto/data
      - ./mosquitto/log:/mosquitto/log
      - ./certs:/mosquitto/certs
    restart: unless-stopped
```

#### Configuration (`mosquitto.conf`)
```conf
listener 1883
protocol mqtt

listener 8883
protocol mqtt
cafile /mosquitto/certs/ca.crt
certfile /mosquitto/certs/server.crt
keyfile /mosquitto/certs/server.key
require_certificate false

allow_anonymous false
password_file /mosquitto/config/passwd

log_dest file /mosquitto/log/mosquitto.log
log_type all
```

---

## 4. Mobile App Deployment

### 4.1 Build Configuration

#### Environment Variables (`.env.uat`)
```bash
VITE_API_BASE_URL=https://api-uat.pawsoul.com
VITE_MQTT_BROKER_URL=wss://mqtt-uat.pawsoul.com:8883
VITE_ENVIRONMENT=uat
VITE_ENABLE_ANALYTICS=true
VITE_LOG_LEVEL=debug
```

### 4.2 Build Process

```bash
# Install dependencies
npm install

# Build for UAT
npm run build -- --mode uat

# Output will be in dist/ folder
```

### 4.3 Hosting Options

#### Option A: AWS S3 + CloudFront (Recommended for Web)
```bash
# Sync to S3
aws s3 sync dist/ s3://pawsoul-uat-app/ --delete

# Invalidate CloudFront cache
aws cloudfront create-invalidation \
  --distribution-id E1234567890ABC \
  --paths "/*"
```

#### Option B: Mobile App Distribution

**iOS (TestFlight)**
1. Build with Xcode
2. Archive and upload to App Store Connect
3. Add internal testers
4. Distribute via TestFlight

**Android (Firebase App Distribution)**
1. Build APK/AAB
2. Upload to Firebase Console
3. Add tester emails
4. Distribute via Firebase

---

## 5. Security Configuration

### 5.1 SSL/TLS Certificates

#### AWS Certificate Manager
```bash
# Request certificate
aws acm request-certificate \
  --domain-name api-uat.pawsoul.com \
  --subject-alternative-names mqtt-uat.pawsoul.com app-uat.pawsoul.com \
  --validation-method DNS
```

### 5.2 Security Groups

#### Backend API Security Group
```
Inbound Rules:
- Port 443 (HTTPS) from 0.0.0.0/0
- Port 3000 (HTTP) from Load Balancer SG only
- Port 22 (SSH) from Admin IP only

Outbound Rules:
- All traffic to 0.0.0.0/0
```

#### Database Security Group
```
Inbound Rules:
- Port 5432 (PostgreSQL) from Backend API SG only

Outbound Rules:
- None required
```

### 5.3 IAM Roles and Policies

#### Backend API IAM Role
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject"
      ],
      "Resource": "arn:aws:s3:::pawsoul-uat-data/*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "iot:Publish",
        "iot:Subscribe",
        "iot:Connect"
      ],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "logs:CreateLogGroup",
        "logs:CreateLogStream",
        "logs:PutLogEvents"
      ],
      "Resource": "*"
    }
  ]
}
```

### 5.4 Secrets Management

Use AWS Secrets Manager or Parameter Store:
```bash
# Store secrets
aws secretsmanager create-secret \
  --name pawsoul/uat/jwt-secret \
  --secret-string "your-secret-here"

# Retrieve in application
const secret = await secretsManager.getSecretValue({
  SecretId: 'pawsoul/uat/jwt-secret'
}).promise();
```

---

## 6. Monitoring and Logging

### 6.1 Application Monitoring

#### CloudWatch Dashboards
- API response times
- Error rates
- MQTT connection status
- Database query performance
- Memory and CPU utilization

#### Metrics to Track
```javascript
// Custom metrics
- glucose_conversions_per_minute
- voltage_readings_received
- mqtt_messages_processed
- api_requests_by_endpoint
- authentication_failures
- database_connection_pool_usage
```

### 6.2 Logging Strategy

#### Log Aggregation
- **Service**: CloudWatch Logs or ELK Stack
- **Retention**: 30 days for UAT
- **Log Levels**: INFO, WARN, ERROR

#### Structured Logging Format
```json
{
  "timestamp": "2026-02-02T10:30:00Z",
  "level": "INFO",
  "service": "backend-api",
  "environment": "uat",
  "requestId": "req-123",
  "userId": "user-456",
  "message": "Voltage reading processed",
  "metadata": {
    "deviceId": "device-789",
    "voltageValue": 1500,
    "glucoseValue": 95
  }
}
```

### 6.3 Alerting

#### Critical Alerts (PagerDuty/SNS)
- API downtime > 2 minutes
- Database connection failures
- MQTT broker disconnection
- Error rate > 5%
- Memory usage > 90%

#### Warning Alerts (Email/Slack)
- Response time > 2 seconds
- Failed authentication attempts > 10/minute
- Disk usage > 80%

---

## 7. Backup and Disaster Recovery

### 7.1 Database Backups

#### Automated Backups
```bash
# RDS automated backups (configured in RDS settings)
- Backup window: 02:00-03:00 UTC
- Retention: 7 days
- Backup to S3

# Manual backup script
pg_dump -h uat-db.region.rds.amazonaws.com \
  -U pawsoul_admin \
  -d pawsoul_uat \
  -F c \
  -f backup-$(date +%Y%m%d).dump
```

### 7.2 Application State Backup
- MQTT message queue state
- In-flight glucose conversions
- User session data

### 7.3 Recovery Procedures

#### RTO (Recovery Time Objective): 1 hour
#### RPO (Recovery Point Objective): 15 minutes

**Recovery Steps:**
1. Restore database from latest backup
2. Deploy last known good container image
3. Verify MQTT broker connectivity
4. Run health checks
5. Notify stakeholders

---

## 8. CI/CD Pipeline

### 8.1 GitHub Actions Workflow

```yaml
name: Deploy to UAT

on:
  push:
    branches: [uat]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '20'
      - run: cd backend && npm ci
      - run: cd backend && npm test
      
  build-and-deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v2
        with:
          aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
          aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          aws-region: us-east-1
      
      - name: Build Docker image
        run: |
          docker build -t pawsoul-backend:uat .
          
      - name: Push to ECR
        run: |
          aws ecr get-login-password | docker login --username AWS --password-stdin $ECR_REGISTRY
          docker tag pawsoul-backend:uat $ECR_REGISTRY/pawsoul-backend:uat
          docker push $ECR_REGISTRY/pawsoul-backend:uat
          
      - name: Deploy to ECS
        run: |
          aws ecs update-service --cluster pawsoul-uat --service backend-api --force-new-deployment
```

---

## 9. Testing Strategy for UAT

### 9.1 Pre-Deployment Checklist
- [ ] All unit tests passing
- [ ] Integration tests passing
- [ ] Security scan completed
- [ ] Database migrations tested
- [ ] Environment variables configured
- [ ] SSL certificates valid
- [ ] Monitoring dashboards created
- [ ] Backup procedures tested

### 9.2 UAT Test Scenarios

#### Hardware Integration Tests
1. Device pairing and connection
2. Voltage reading transmission
3. Glucose conversion accuracy
4. Historical data sync (30 readings)
5. Offline mode and reconnection

#### API Functionality Tests
1. User registration and authentication
2. Pet profile management
3. Glucose test workflow
4. Wellness score calculation
5. Weekly report generation
6. Admin dashboard access

#### Performance Tests
- 100 concurrent users
- 1000 glucose readings/hour
- Response time < 500ms (p95)

### 9.3 User Acceptance Criteria
- Mobile app connects to hardware device
- Glucose readings display within 10 seconds
- AI insights are accurate and helpful
- No data loss during offline periods
- Admin can manage users and view analytics

---

## 10. Deployment Timeline

### Phase 1: Infrastructure Setup (Week 1)
- Day 1-2: Provision AWS resources
- Day 3-4: Configure networking and security
- Day 5: Set up monitoring and logging

### Phase 2: Application Deployment (Week 2)
- Day 1-2: Deploy backend API
- Day 3: Configure MQTT broker
- Day 4: Deploy mobile app
- Day 5: Integration testing

### Phase 3: UAT Preparation (Week 3)
- Day 1-2: Load test data
- Day 3: User training
- Day 4-5: UAT execution

### Phase 4: Feedback and Iteration (Week 4)
- Collect feedback
- Fix critical issues
- Prepare for production

---

## 11. Cost Estimation (Monthly)

### AWS Resources (UAT Environment)
| Resource | Specification | Monthly Cost |
|----------|--------------|--------------|
| ECS Fargate (2 tasks) | 0.5 vCPU, 1GB RAM | $30 |
| RDS PostgreSQL | db.t3.micro | $15 |
| Application Load Balancer | - | $20 |
| AWS IoT Core | 100 devices | $10 |
| S3 Storage | 50GB | $2 |
| CloudWatch Logs | 10GB | $5 |
| Data Transfer | 100GB | $10 |
| **Total** | | **~$92/month** |

*Note: Costs may vary based on actual usage*

---

## 12. Rollback Plan

### Rollback Triggers
- Critical bugs affecting core functionality
- Security vulnerabilities discovered
- Performance degradation > 50%
- Data corruption detected

### Rollback Procedure
1. Stop new deployments
2. Revert to previous ECS task definition
3. Restore database from backup (if needed)
4. Verify system health
5. Notify stakeholders
6. Post-mortem analysis

**Rollback Time**: < 15 minutes

---

## 13. Post-Deployment Checklist

- [ ] All services running and healthy
- [ ] Health check endpoints responding
- [ ] MQTT broker accepting connections
- [ ] Database queries executing normally
- [ ] Monitoring dashboards showing data
- [ ] Alerts configured and tested
- [ ] Backup jobs scheduled
- [ ] Documentation updated
- [ ] Team notified of deployment
- [ ] UAT users granted access

---

## 14. Support and Maintenance

### On-Call Rotation
- Primary: Backend engineer
- Secondary: DevOps engineer
- Escalation: Technical lead

### Maintenance Windows
- Weekly: Sunday 02:00-04:00 UTC
- Emergency: As needed with 2-hour notice

### Communication Channels
- Slack: #pawsoul-uat-alerts
- Email: uat-team@pawsoul.com
- Status Page: status.pawsoul.com

---

## Appendix A: Useful Commands

### Docker
```bash
# View logs
docker logs -f <container-id>

# Execute command in container
docker exec -it <container-id> sh

# Restart container
docker restart <container-id>
```

### AWS CLI
```bash
# View ECS service status
aws ecs describe-services --cluster pawsoul-uat --services backend-api

# View CloudWatch logs
aws logs tail /aws/ecs/pawsoul-backend --follow

# Check RDS status
aws rds describe-db-instances --db-instance-identifier pawsoul-uat-db
```

### Database
```bash
# Connect to database
psql -h uat-db.region.rds.amazonaws.com -U pawsoul_admin -d pawsoul_uat

# Check connections
SELECT count(*) FROM pg_stat_activity;

# View table sizes
SELECT schemaname, tablename, pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) 
FROM pg_tables WHERE schemaname = 'public';
```

---

## Appendix B: Troubleshooting Guide

### Issue: API not responding
1. Check ECS task status
2. Review CloudWatch logs
3. Verify security group rules
4. Check load balancer health checks

### Issue: MQTT connection failures
1. Verify broker is running
2. Check certificate validity
3. Review connection logs
4. Test with MQTT client tool

### Issue: Database connection errors
1. Check RDS instance status
2. Verify security group rules
3. Test connection from backend
4. Review connection pool settings

---

## Contact Information

**Project Lead**: [Name]
**DevOps Engineer**: [Name]
**Backend Lead**: [Name]
**QA Lead**: [Name]

**Emergency Contact**: +1-XXX-XXX-XXXX
**Email**: support@pawsoul.com

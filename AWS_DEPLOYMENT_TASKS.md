# PawSoul NextG - AWS UAT Deployment Tasks

## Overview
This document provides a step-by-step task list for deploying PawSoul NextG to AWS for User Acceptance Testing (UAT).

**Estimated Timeline**: 3-4 weeks
**Team Required**: DevOps Engineer, Backend Developer, QA Engineer

---

## Phase 1: AWS Account Setup and Prerequisites (Week 1, Days 1-2)

### 1.1 AWS Account Configuration
- [ ] Create or access AWS account for PawSoul UAT
- [ ] Set up AWS Organizations (if using multiple accounts)
- [ ] Configure billing alerts and budget limits ($200/month threshold)
- [ ] Enable AWS Cost Explorer
- [ ] Set up MFA for root account

### 1.2 IAM Setup
- [ ] Create IAM admin user for deployment team
- [ ] Create IAM roles for ECS tasks
- [ ] Create IAM roles for Lambda functions (if needed)
- [ ] Set up IAM policies for least-privilege access
- [ ] Configure AWS CLI credentials locally
- [ ] Test AWS CLI access: `aws sts get-caller-identity`

### 1.3 Domain and DNS Setup
- [ ] Verify access to existing domain: pawsoulcare.com (GoDaddy)
- [ ] Decide DNS management strategy:
  - Option A: Keep DNS at GoDaddy (simpler, manual management)
  - Option B: Transfer DNS to Route 53 (recommended, better AWS integration)
- [ ] If using Route 53: Create hosted zone for pawsoulcare.com
- [ ] If using Route 53: Update nameservers in GoDaddy to Route 53 nameservers
- [ ] Create DNS records for UAT:
  - `api-uat.pawsoulcare.com` (Backend API)
  - `mqtt-uat.pawsoulcare.com` (MQTT Broker)
  - `app-uat.pawsoulcare.com` (Mobile Web App)
  - `admin-uat.pawsoulcare.com` (Admin Dashboard)
- [ ] Plan DNS records for Production:
  - `api.pawsoulcare.com` (Backend API)
  - `mqtt.pawsoulcare.com` (MQTT Broker)
  - `www.pawsoulcare.com` (Mobile Web App)
  - `admin.pawsoulcare.com` (Admin Dashboard)

### 1.4 SSL/TLS Certificates
- [ ] Request wildcard certificate in AWS Certificate Manager for `*.pawsoulcare.com`
- [ ] Request certificate for apex domain `pawsoulcare.com`
- [ ] Validate certificate via DNS (add CNAME records in GoDaddy or Route 53)
- [ ] Wait for certificate validation (5-30 minutes)
- [ ] Verify certificate status is "Issued"
- [ ] Document certificate ARN for use in ALB and CloudFront

---

## Phase 2: Network Infrastructure (Week 1, Days 3-4)

### 2.1 VPC Creation
- [ ] Create VPC with CIDR block 10.0.0.0/16
- [ ] Name: `pawsoul-uat-vpc`
- [ ] Enable DNS hostnames
- [ ] Enable DNS resolution

### 2.2 Subnet Configuration
- [ ] Create public subnet 1: 10.0.1.0/24 (us-east-1a)
- [ ] Create public subnet 2: 10.0.2.0/24 (us-east-1b)
- [ ] Create private subnet 1: 10.0.10.0/24 (us-east-1a)
- [ ] Create private subnet 2: 10.0.11.0/24 (us-east-1b)
- [ ] Enable auto-assign public IP for public subnets

### 2.3 Internet Gateway and NAT
- [ ] Create and attach Internet Gateway to VPC
- [ ] Create Elastic IP for NAT Gateway
- [ ] Create NAT Gateway in public subnet 1
- [ ] Update route tables:
  - Public subnets → Internet Gateway
  - Private subnets → NAT Gateway

### 2.4 Security Groups
- [ ] Create ALB Security Group (allow 80, 443 from 0.0.0.0/0)
- [ ] Create ECS Security Group (allow 3000 from ALB SG)
- [ ] Create RDS Security Group (allow 5432 from ECS SG)
- [ ] Create MQTT Security Group (allow 1883, 8883 from 0.0.0.0/0)
- [ ] Document all security group IDs

---

## Phase 3: Database Setup (Week 1, Day 5)

### 3.1 RDS PostgreSQL Instance
- [ ] Create DB subnet group with private subnets
- [ ] Launch RDS PostgreSQL instance:
  - Instance class: db.t3.micro
  - Storage: 20GB GP2 SSD
  - PostgreSQL version: 15.x
  - Database name: `pawsoul_uat`
  - Master username: `pawsoul_admin`
  - Generate strong password (store in Secrets Manager)
- [ ] Configure automated backups (7-day retention)
- [ ] Set backup window: 02:00-03:00 UTC
- [ ] Enable encryption at rest
- [ ] Disable public accessibility
- [ ] Assign RDS Security Group
- [ ] Wait for instance to be available (~10 minutes)

### 3.2 Database Initialization
- [ ] Connect to RDS from bastion host or local machine with VPN
- [ ] Create database schema:
  ```bash
  psql -h <rds-endpoint> -U pawsoul_admin -d pawsoul_uat -f backend/schema.sql
  ```
- [ ] Verify tables created successfully
- [ ] Create read-only user for reporting (optional)
- [ ] Test connection from local environment

### 3.3 Database Secrets Management
- [ ] Store database credentials in AWS Secrets Manager:
  - Secret name: `pawsoul/uat/database`
  - Include: host, port, database, username, password
- [ ] Grant ECS task role access to secret
- [ ] Test secret retrieval via AWS CLI

---

## Phase 4: Container Registry and Image Build (Week 2, Days 1-2)

### 4.1 ECR Repository Setup
- [ ] Create ECR repository: `pawsoul-backend`
- [ ] Enable image scanning on push
- [ ] Set lifecycle policy (keep last 10 images)
- [ ] Note repository URI

### 4.2 Backend Application Preparation
- [ ] Create Dockerfile for backend:
  ```bash
  cd backend
  touch Dockerfile
  ```
- [ ] Create .dockerignore file
- [ ] Create environment configuration file `.env.uat`
- [ ] Generate secure secrets:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- [ ] Store secrets in AWS Secrets Manager:
  - `pawsoul/uat/jwt-secret`
  - `pawsoul/uat/encryption-key`
  - `pawsoul/uat/session-secret`

### 4.3 Build and Push Docker Image
- [ ] Build Docker image locally:
  ```bash
  cd backend
  npm install
  npm run build
  docker build -t pawsoul-backend:uat .
  ```
- [ ] Test image locally:
  ```bash
  docker run -p 3000:3000 pawsoul-backend:uat
  ```
- [ ] Authenticate with ECR:
  ```bash
  aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <account-id>.dkr.ecr.us-east-1.amazonaws.com
  ```
- [ ] Tag and push image:
  ```bash
  docker tag pawsoul-backend:uat <ecr-uri>:uat
  docker push <ecr-uri>:uat
  ```
- [ ] Verify image in ECR console

---

## Phase 5: Load Balancer Setup (Week 2, Day 2)

### 5.1 Application Load Balancer
- [ ] Create Application Load Balancer:
  - Name: `pawsoul-uat-alb`
  - Scheme: Internet-facing
  - IP address type: IPv4
  - Select public subnets (both AZs)
  - Assign ALB Security Group
- [ ] Create target group:
  - Name: `pawsoul-backend-tg`
  - Target type: IP
  - Protocol: HTTP
  - Port: 3000
  - VPC: pawsoul-uat-vpc
  - Health check path: `/health`
  - Health check interval: 30 seconds
- [ ] Configure ALB listeners:
  - HTTP (80) → Redirect to HTTPS
  - HTTPS (443) → Forward to target group
  - Attach ACM certificate
- [ ] Note ALB DNS name

### 5.2 DNS Configuration
- [ ] Create DNS A record (in GoDaddy or Route 53):
  - Name: `api-uat.pawsoulcare.com`
  - Type: A - Alias (if Route 53) or A record pointing to ALB IP
  - Alias target: ALB DNS name
- [ ] Test DNS resolution:
  ```bash
  nslookup api-uat.pawsoulcare.com
  ```
- [ ] Wait for DNS propagation (5-30 minutes)

---

## Phase 6: ECS Cluster and Service (Week 2, Days 3-4)

### 6.1 ECS Cluster Creation
- [ ] Create ECS cluster:
  - Name: `pawsoul-uat`
  - Infrastructure: AWS Fargate
  - Enable Container Insights
- [ ] Create CloudWatch log group: `/ecs/pawsoul-backend`

### 6.2 ECS Task Definition
- [ ] Create task definition:
  - Family: `pawsoul-backend`
  - Launch type: Fargate
  - Task role: Create with permissions for Secrets Manager, S3, IoT
  - Task execution role: ecsTaskExecutionRole
  - CPU: 512 (.5 vCPU)
  - Memory: 1024 (1 GB)
- [ ] Configure container:
  - Name: `backend-api`
  - Image: `<ecr-uri>:uat`
  - Port mappings: 3000
  - Environment variables from Secrets Manager
  - Log configuration: awslogs to CloudWatch
  - Health check: CMD-SHELL curl -f http://localhost:3000/health || exit 1
- [ ] Register task definition

### 6.3 ECS Service Creation
- [ ] Create ECS service:
  - Service name: `backend-api`
  - Task definition: pawsoul-backend:latest
  - Desired tasks: 2
  - Launch type: Fargate
  - Platform version: LATEST
  - VPC: pawsoul-uat-vpc
  - Subnets: Private subnets
  - Security group: ECS Security Group
  - Load balancer: pawsoul-uat-alb
  - Target group: pawsoul-backend-tg
  - Health check grace period: 60 seconds
- [ ] Enable service auto-scaling (optional):
  - Min: 2, Max: 4
  - Target CPU: 70%
- [ ] Wait for tasks to reach RUNNING state
- [ ] Verify healthy targets in target group

### 6.4 Service Verification
- [ ] Test health endpoint:
  ```bash
  curl https://api-uat.pawsoulcare.com/health
  ```
- [ ] Check CloudWatch logs for startup messages
- [ ] Verify database connection in logs
- [ ] Test authentication endpoint:
  ```bash
  curl -X POST https://api-uat.pawsoulcare.com/api/auth/register \
    -H "Content-Type: application/json" \
    -d '{"email":"test@example.com","password":"Test123!@#","confirmPassword":"Test123!@#"}'
  ```

---

## Phase 7: MQTT Broker Setup (Week 2, Day 4)

### 7.1 AWS IoT Core Configuration
- [ ] Navigate to AWS IoT Core console
- [ ] Note IoT endpoint: `<account-id>-ats.iot.us-east-1.amazonaws.com`
- [ ] Create IoT policy:
  - Name: `pawsoul-device-policy`
  - Allow: iot:Connect, iot:Publish, iot:Subscribe, iot:Receive
  - Resource: `arn:aws:iot:us-east-1:<account-id>:*`
- [ ] Create thing type: `pawsoul-glucose-device`

### 7.2 Device Certificates
- [ ] Create device certificate and keys
- [ ] Download certificate, private key, and root CA
- [ ] Attach policy to certificate
- [ ] Store certificates in S3 bucket (encrypted)
- [ ] Document certificate ARN

### 7.3 IoT Rules
- [ ] Create IoT rule for voltage readings:
  - Name: `pawsoul_voltage_readings`
  - SQL: `SELECT * FROM 'pawsoul/uat/devices/+/voltage'`
  - Action: Republish to topic or invoke Lambda
- [ ] Create IoT rule for device status:
  - Name: `pawsoul_device_status`
  - SQL: `SELECT * FROM 'pawsoul/uat/devices/+/status'`
- [ ] Test rules with MQTT test client

### 7.4 Backend MQTT Integration
- [ ] Update backend environment variables with IoT endpoint
- [ ] Deploy updated task definition
- [ ] Verify MQTT connection in CloudWatch logs
- [ ] Test message publishing from backend

---

## Phase 8: S3 Storage Setup (Week 2, Day 5)

### 8.1 S3 Buckets
- [ ] Create S3 bucket: `pawsoul-uat-data`
  - Region: us-east-1
  - Block public access: Enabled
  - Versioning: Enabled
  - Encryption: AES-256
- [ ] Create S3 bucket: `pawsoul-uat-logs`
  - Lifecycle policy: Delete after 30 days
- [ ] Create S3 bucket: `pawsoul-uat-backups`
  - Lifecycle policy: Transition to Glacier after 7 days

### 8.2 Bucket Policies
- [ ] Grant ECS task role access to data bucket
- [ ] Configure CORS for app bucket (if hosting web app)
- [ ] Enable access logging to logs bucket

---

## Phase 9: Monitoring and Alerting (Week 3, Days 1-2)

### 9.1 CloudWatch Dashboards
- [ ] Create dashboard: `PawSoul-UAT-Overview`
- [ ] Add widgets:
  - ECS CPU and Memory utilization
  - ALB request count and latency
  - RDS connections and CPU
  - API error rate (4xx, 5xx)
  - MQTT message count
- [ ] Create dashboard: `PawSoul-UAT-Business-Metrics`
- [ ] Add custom metrics widgets:
  - Glucose conversions per hour
  - Active users
  - Device connections

### 9.2 CloudWatch Alarms
- [ ] Create alarm: API High Error Rate
  - Metric: ALB 5xx errors
  - Threshold: > 10 in 5 minutes
  - Action: SNS topic
- [ ] Create alarm: High CPU Usage
  - Metric: ECS CPU utilization
  - Threshold: > 80% for 5 minutes
- [ ] Create alarm: Database Connections
  - Metric: RDS DatabaseConnections
  - Threshold: > 80
- [ ] Create alarm: API Response Time
  - Metric: ALB TargetResponseTime
  - Threshold: > 2 seconds (p95)
- [ ] Create alarm: ECS Task Count
  - Metric: ECS DesiredTaskCount
  - Threshold: < 1 (service down)

### 9.3 SNS Topics and Subscriptions
- [ ] Create SNS topic: `pawsoul-uat-critical-alerts`
- [ ] Subscribe email addresses for on-call team
- [ ] Create SNS topic: `pawsoul-uat-warning-alerts`
- [ ] Subscribe Slack webhook (optional)
- [ ] Test alert delivery

### 9.4 CloudWatch Logs Insights
- [ ] Create saved query: Error Analysis
  ```
  fields @timestamp, @message
  | filter @message like /ERROR/
  | sort @timestamp desc
  | limit 100
  ```
- [ ] Create saved query: Slow Requests
  ```
  fields @timestamp, requestId, duration
  | filter duration > 1000
  | sort duration desc
  ```
- [ ] Create saved query: Authentication Failures
  ```
  fields @timestamp, userId, @message
  | filter @message like /authentication failed/
  ```

---

## Phase 10: Backup and Disaster Recovery (Week 3, Day 2)

### 10.1 RDS Automated Backups
- [ ] Verify automated backups enabled (configured in Phase 3)
- [ ] Test manual snapshot creation
- [ ] Document snapshot restoration procedure
- [ ] Create backup retention policy document

### 10.2 Application State Backup
- [ ] Create Lambda function for database backup to S3
- [ ] Schedule Lambda with EventBridge (daily at 03:00 UTC)
- [ ] Test backup function execution
- [ ] Verify backup files in S3

### 10.3 Disaster Recovery Plan
- [ ] Document RTO (1 hour) and RPO (15 minutes)
- [ ] Create runbook for database restoration
- [ ] Create runbook for service rollback
- [ ] Test recovery procedure in isolated environment

---

## Phase 11: CI/CD Pipeline (Week 3, Days 3-4)

### 11.1 GitHub Repository Setup
- [ ] Create GitHub repository or use existing
- [ ] Create branch: `uat` for UAT deployments
- [ ] Set up branch protection rules
- [ ] Add team members as collaborators

### 11.2 GitHub Actions Secrets
- [ ] Add repository secrets:
  - `AWS_ACCESS_KEY_ID`
  - `AWS_SECRET_ACCESS_KEY`
  - `AWS_REGION`
  - `ECR_REPOSITORY`
  - `ECS_CLUSTER`
  - `ECS_SERVICE`
  - `ECS_TASK_DEFINITION`

### 11.3 GitHub Actions Workflow
- [ ] Create `.github/workflows/deploy-uat.yml`
- [ ] Configure workflow triggers (push to uat branch)
- [ ] Add jobs:
  - Run tests
  - Build Docker image
  - Push to ECR
  - Update ECS service
- [ ] Test workflow with dummy commit
- [ ] Verify deployment completes successfully

### 11.4 Deployment Verification
- [ ] Add post-deployment health checks to workflow
- [ ] Configure Slack notifications for deployments
- [ ] Document deployment process for team

---

## Phase 12: Mobile App Deployment (Week 3, Day 4)

### 12.1 Web App Hosting (S3 + CloudFront)
- [ ] Create S3 bucket: `pawsoul-uat-app`
- [ ] Enable static website hosting
- [ ] Build React app for UAT:
  ```bash
  npm run build -- --mode uat
  ```
- [ ] Upload build to S3:
  ```bash
  aws s3 sync dist/ s3://pawsoul-uat-app/ --delete
  ```
- [ ] Create CloudFront distribution:
  - Origin: S3 bucket
  - Viewer protocol: Redirect HTTP to HTTPS
  - Alternate domain: app-uat.pawsoulcare.com
  - SSL certificate: ACM certificate
  - Default root object: index.html
  - Error pages: 404 → /index.html (for SPA routing)
- [ ] Create DNS record for app-uat.pawsoulcare.com pointing to CloudFront
- [ ] Test web app access at https://app-uat.pawsoulcare.com

### 12.2 Mobile App Distribution (Optional)
- [ ] Set up TestFlight for iOS (if applicable)
- [ ] Set up Firebase App Distribution for Android
- [ ] Build and upload mobile app builds
- [ ] Add internal testers
- [ ] Send distribution invitations

---

## Phase 13: Security Hardening (Week 3, Day 5)

### 13.1 Security Audit
- [ ] Review all security group rules
- [ ] Verify no public database access
- [ ] Check S3 bucket policies
- [ ] Review IAM roles and policies
- [ ] Enable AWS GuardDuty
- [ ] Enable AWS Security Hub

### 13.2 Secrets Rotation
- [ ] Enable automatic rotation for database password
- [ ] Document manual rotation procedure for JWT secret
- [ ] Set calendar reminders for quarterly rotation

### 13.3 WAF Configuration (Optional)
- [ ] Create AWS WAF Web ACL
- [ ] Add rate limiting rules
- [ ] Add geo-blocking rules (if needed)
- [ ] Associate WAF with ALB
- [ ] Monitor WAF metrics

### 13.4 Security Compliance
- [ ] Run AWS Trusted Advisor checks
- [ ] Review and remediate findings
- [ ] Document security configuration
- [ ] Schedule quarterly security reviews

---

## Phase 14: Load Testing and Performance Tuning (Week 4, Days 1-2)

### 14.1 Load Testing Setup
- [ ] Install load testing tool (Artillery, k6, or JMeter)
- [ ] Create load test scenarios:
  - User registration
  - Authentication
  - Voltage reading submission
  - Glucose conversion
  - Wellness score retrieval
- [ ] Define performance targets:
  - Response time: < 500ms (p95)
  - Throughput: 100 requests/second
  - Error rate: < 1%

### 14.2 Execute Load Tests
- [ ] Run baseline test with 10 concurrent users
- [ ] Run stress test with 50 concurrent users
- [ ] Run spike test (sudden traffic increase)
- [ ] Monitor CloudWatch metrics during tests
- [ ] Document performance bottlenecks

### 14.3 Performance Optimization
- [ ] Adjust ECS task count if needed
- [ ] Optimize database queries
- [ ] Add database indexes
- [ ] Configure connection pooling
- [ ] Enable ALB connection draining
- [ ] Re-run load tests to verify improvements

---

## Phase 15: UAT Preparation (Week 4, Days 3-4)

### 15.1 Test Data Setup
- [ ] Create test user accounts (5-10 users)
- [ ] Create test pet profiles
- [ ] Generate sample glucose readings
- [ ] Create test device credentials
- [ ] Document test credentials securely

### 15.2 UAT Documentation
- [ ] Create UAT test plan document
- [ ] Define test scenarios and acceptance criteria
- [ ] Create user guide for UAT testers
- [ ] Document known issues and limitations
- [ ] Prepare feedback collection form

### 15.3 UAT Environment Validation
- [ ] Verify all API endpoints accessible
- [ ] Test complete user workflow:
  - Registration → Login → Pet creation → Device pairing → Glucose test
- [ ] Verify MQTT connectivity
- [ ] Test mobile app functionality
- [ ] Verify admin dashboard access
- [ ] Check monitoring dashboards

### 15.4 Stakeholder Communication
- [ ] Schedule UAT kickoff meeting
- [ ] Send UAT environment details to testers
- [ ] Provide access credentials
- [ ] Set up support channel (Slack/Email)
- [ ] Define UAT timeline (1-2 weeks)

---

## Phase 16: Go-Live Checklist (Week 4, Day 5)

### 16.1 Pre-Launch Verification
- [ ] All deployment tasks completed
- [ ] All tests passing
- [ ] Security audit completed
- [ ] Performance benchmarks met
- [ ] Monitoring and alerting configured
- [ ] Backup and recovery tested
- [ ] Documentation complete

### 16.2 Launch Activities
- [ ] Announce UAT environment availability
- [ ] Monitor system closely for first 24 hours
- [ ] Be available for immediate support
- [ ] Collect initial feedback
- [ ] Address critical issues promptly

### 16.3 Post-Launch
- [ ] Daily health checks for first week
- [ ] Weekly review meetings with stakeholders
- [ ] Track and prioritize feedback
- [ ] Plan production deployment based on UAT results

---

## Appendix: Quick Reference Commands

### AWS CLI Commands
```bash
# Check ECS service status
aws ecs describe-services --cluster pawsoul-uat --services backend-api

# View recent logs
aws logs tail /ecs/pawsoul-backend --follow

# Force new deployment
aws ecs update-service --cluster pawsoul-uat --service backend-api --force-new-deployment

# Check RDS status
aws rds describe-db-instances --db-instance-identifier pawsoul-uat-db

# List S3 buckets
aws s3 ls

# Invalidate CloudFront cache
aws cloudfront create-invalidation --distribution-id E1234567890 --paths "/*"
```

### Docker Commands
```bash
# Build image
docker build -t pawsoul-backend:uat .

# Run locally
docker run -p 3000:3000 --env-file .env.uat pawsoul-backend:uat

# View logs
docker logs -f <container-id>

# Execute shell in container
docker exec -it <container-id> sh
```

### Database Commands
```bash
# Connect to RDS
psql -h <rds-endpoint> -U pawsoul_admin -d pawsoul_uat

# Backup database
pg_dump -h <rds-endpoint> -U pawsoul_admin -d pawsoul_uat -F c -f backup.dump

# Restore database
pg_restore -h <rds-endpoint> -U pawsoul_admin -d pawsoul_uat backup.dump
```

---

## Support and Escalation

**Primary Contact**: DevOps Engineer
**Secondary Contact**: Backend Lead
**Emergency Escalation**: Technical Director

**Support Hours**: 9 AM - 6 PM EST (Monday-Friday)
**Emergency Support**: 24/7 via phone

**Communication Channels**:
- Slack: #pawsoul-uat
- Email: uat-support@pawsoul.com
- Phone: +1-XXX-XXX-XXXX

---

## Success Criteria

UAT deployment is considered successful when:
- [ ] All services running and healthy for 48 hours
- [ ] Zero critical bugs in core functionality
- [ ] Performance targets met (< 500ms response time)
- [ ] 95% uptime achieved
- [ ] All monitoring and alerts functioning
- [ ] Positive feedback from UAT testers
- [ ] Ready for production deployment planning

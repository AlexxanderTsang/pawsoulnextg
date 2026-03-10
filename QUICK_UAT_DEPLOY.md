# PawSoul NextG - Quick UAT Deployment Guide

> Note: This document is legacy planning content. For the executable UAT deployment flow aligned with current code, use `DEPLOYMENT_EXECUTION_GUIDE.md`.

## 🚀 Fast Track to UAT (2-3 Days)

This guide gets you from zero to a working UAT environment in the fastest way possible.

---

## Prerequisites (30 minutes)

### 1. AWS Account Access
```bash
# Install AWS CLI
brew install awscli  # macOS
# or: https://aws.amazon.com/cli/

# Configure AWS credentials
aws configure
# Enter: Access Key ID, Secret Access Key, Region (ap-east-1), Output (json)

# Test access
aws sts get-caller-identity
```

### 2. GoDaddy Domain Access
- [ ] Log into GoDaddy account
- [ ] Verify you can manage DNS for pawsoulcare.com
- [ ] Keep GoDaddy tab open for DNS changes

### 3. Local Tools
```bash
# Install Docker
# macOS: Download Docker Desktop from docker.com

# Verify Docker
docker --version

# Install Node.js 20+
node --version
npm --version
```

---

## Day 1: Infrastructure Setup (4-6 hours)

### Step 1: Create VPC and Networking (30 min)

```bash
# Set variables
export AWS_REGION=ap-east-1  # Hong Kong region
export PROJECT_NAME=pawsoul-uat

# Create VPC
VPC_ID=$(aws ec2 create-vpc \
  --cidr-block 10.0.0.0/16 \
  --tag-specifications "ResourceType=vpc,Tags=[{Key=Name,Value=$PROJECT_NAME-vpc}]" \
  --query 'Vpc.VpcId' --output text)

echo "VPC ID: $VPC_ID"

# Enable DNS
aws ec2 modify-vpc-attribute --vpc-id $VPC_ID --enable-dns-hostnames
aws ec2 modify-vpc-attribute --vpc-id $VPC_ID --enable-dns-support

# Create Internet Gateway
IGW_ID=$(aws ec2 create-internet-gateway \
  --tag-specifications "ResourceType=internet-gateway,Tags=[{Key=Name,Value=$PROJECT_NAME-igw}]" \
  --query 'InternetGateway.InternetGatewayId' --output text)

aws ec2 attach-internet-gateway --vpc-id $VPC_ID --internet-gateway-id $IGW_ID

# Create Public Subnets
SUBNET_PUB_1=$(aws ec2 create-subnet \
  --vpc-id $VPC_ID \
  --cidr-block 10.0.1.0/24 \
  --availability-zone ap-east-1a \
  --tag-specifications "ResourceType=subnet,Tags=[{Key=Name,Value=$PROJECT_NAME-public-1a}]" \
  --query 'Subnet.SubnetId' --output text)

SUBNET_PUB_2=$(aws ec2 create-subnet \
  --vpc-id $VPC_ID \
  --cidr-block 10.0.2.0/24 \
  --availability-zone ap-east-1b \
  --tag-specifications "ResourceType=subnet,Tags=[{Key=Name,Value=$PROJECT_NAME-public-1b}]" \
  --query 'Subnet.SubnetId' --output text)

# Create Private Subnets
SUBNET_PRIV_1=$(aws ec2 create-subnet \
  --vpc-id $VPC_ID \
  --cidr-block 10.0.10.0/24 \
  --availability-zone ap-east-1a \
  --tag-specifications "ResourceType=subnet,Tags=[{Key=Name,Value=$PROJECT_NAME-private-1a}]" \
  --query 'Subnet.SubnetId' --output text)

SUBNET_PRIV_2=$(aws ec2 create-subnet \
  --vpc-id $VPC_ID \
  --cidr-block 10.0.11.0/24 \
  --availability-zone ap-east-1b \
  --tag-specifications "ResourceType=subnet,Tags=[{Key=Name,Value=$PROJECT_NAME-private-1b}]" \
  --query 'Subnet.SubnetId' --output text)

# Create and configure route table for public subnets
RTB_PUBLIC=$(aws ec2 create-route-table \
  --vpc-id $VPC_ID \
  --tag-specifications "ResourceType=route-table,Tags=[{Key=Name,Value=$PROJECT_NAME-public-rtb}]" \
  --query 'RouteTable.RouteTableId' --output text)

aws ec2 create-route --route-table-id $RTB_PUBLIC --destination-cidr-block 0.0.0.0/0 --gateway-id $IGW_ID
aws ec2 associate-route-table --route-table-id $RTB_PUBLIC --subnet-id $SUBNET_PUB_1
aws ec2 associate-route-table --route-table-id $RTB_PUBLIC --subnet-id $SUBNET_PUB_2

# Save IDs for later
echo "VPC_ID=$VPC_ID" > uat-config.env
echo "SUBNET_PUB_1=$SUBNET_PUB_1" >> uat-config.env
echo "SUBNET_PUB_2=$SUBNET_PUB_2" >> uat-config.env
echo "SUBNET_PRIV_1=$SUBNET_PRIV_1" >> uat-config.env
echo "SUBNET_PRIV_2=$SUBNET_PRIV_2" >> uat-config.env

echo "✅ VPC and networking created!"
```

### Step 2: Create Security Groups (15 min)

```bash
# Load config
source uat-config.env

# ALB Security Group
SG_ALB=$(aws ec2 create-security-group \
  --group-name "$PROJECT_NAME-alb-sg" \
  --description "Security group for ALB" \
  --vpc-id $VPC_ID \
  --query 'GroupId' --output text)

aws ec2 authorize-security-group-ingress --group-id $SG_ALB --protocol tcp --port 80 --cidr 0.0.0.0/0
aws ec2 authorize-security-group-ingress --group-id $SG_ALB --protocol tcp --port 443 --cidr 0.0.0.0/0

# ECS Security Group
SG_ECS=$(aws ec2 create-security-group \
  --group-name "$PROJECT_NAME-ecs-sg" \
  --description "Security group for ECS tasks" \
  --vpc-id $VPC_ID \
  --query 'GroupId' --output text)

aws ec2 authorize-security-group-ingress --group-id $SG_ECS --protocol tcp --port 3000 --source-group $SG_ALB

# RDS Security Group
SG_RDS=$(aws ec2 create-security-group \
  --group-name "$PROJECT_NAME-rds-sg" \
  --description "Security group for RDS" \
  --vpc-id $VPC_ID \
  --query 'GroupId' --output text)

aws ec2 authorize-security-group-ingress --group-id $SG_RDS --protocol tcp --port 5432 --source-group $SG_ECS

# Save SG IDs
echo "SG_ALB=$SG_ALB" >> uat-config.env
echo "SG_ECS=$SG_ECS" >> uat-config.env
echo "SG_RDS=$SG_RDS" >> uat-config.env

echo "✅ Security groups created!"
```

### Step 3: Request SSL Certificate (10 min)

```bash
# Request wildcard certificate
CERT_ARN=$(aws acm request-certificate \
  --domain-name "*.pawsoulcare.com" \
  --subject-alternative-names "pawsoulcare.com" \
  --validation-method DNS \
  --query 'CertificateArn' --output text)

echo "CERT_ARN=$CERT_ARN" >> uat-config.env

# Get validation records
aws acm describe-certificate --certificate-arn $CERT_ARN

echo "⚠️  ACTION REQUIRED: Add DNS validation CNAME records in GoDaddy"
echo "Certificate ARN: $CERT_ARN"
echo ""
echo "Go to GoDaddy DNS management and add the CNAME records shown above"
echo "Wait 5-30 minutes for validation"
```

**Manual Step**: Add DNS validation records in GoDaddy
1. Go to GoDaddy DNS Management
2. Add CNAME records from the output above
3. Wait for certificate validation

### Step 4: Create RDS Database (20 min)

```bash
source uat-config.env

# Create DB subnet group
aws rds create-db-subnet-group \
  --db-subnet-group-name "$PROJECT_NAME-db-subnet" \
  --db-subnet-group-description "Subnet group for RDS" \
  --subnet-ids $SUBNET_PRIV_1 $SUBNET_PRIV_2

# Generate strong password
DB_PASSWORD=$(openssl rand -base64 32 | tr -d "=+/" | cut -c1-25)

# Create RDS instance
aws rds create-db-instance \
  --db-instance-identifier "$PROJECT_NAME-db" \
  --db-instance-class db.t3.micro \
  --engine postgres \
  --engine-version 15.4 \
  --master-username pawsoul_admin \
  --master-user-password "$DB_PASSWORD" \
  --allocated-storage 20 \
  --vpc-security-group-ids $SG_RDS \
  --db-subnet-group-name "$PROJECT_NAME-db-subnet" \
  --backup-retention-period 7 \
  --no-publicly-accessible \
  --storage-encrypted

echo "DB_PASSWORD=$DB_PASSWORD" >> uat-config.env

echo "⏳ RDS instance creating... (takes 10-15 minutes)"
echo "Run this to check status:"
echo "aws rds describe-db-instances --db-instance-identifier $PROJECT_NAME-db --query 'DBInstances[0].DBInstanceStatus'"
```

### Step 5: Create ECR Repository (5 min)

```bash
# Create ECR repository
ECR_URI=$(aws ecr create-repository \
  --repository-name pawsoul-backend \
  --image-scanning-configuration scanOnPush=true \
  --query 'repository.repositoryUri' --output text)

echo "ECR_URI=$ECR_URI" >> uat-config.env

echo "✅ ECR repository created: $ECR_URI"
```

---

## Day 2: Application Deployment (3-4 hours)

### Step 1: Build and Push Docker Image (30 min)

```bash
source uat-config.env

# Navigate to backend directory
cd backend

# Create Dockerfile
cat > Dockerfile << 'EOF'
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .
RUN npm run build

ENV NODE_ENV=uat
ENV PORT=3000

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=40s \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

CMD ["node", "dist/index.js"]
EOF

# Build image
docker build -t pawsoul-backend:uat .

# Authenticate with ECR
aws ecr get-login-password --region ap-east-1 | docker login --username AWS --password-stdin $ECR_URI

# Tag and push
docker tag pawsoul-backend:uat $ECR_URI:uat
docker push $ECR_URI:uat

echo "✅ Docker image pushed to ECR"
cd ..
```

### Step 2: Store Secrets (10 min)

```bash
source uat-config.env

# Generate secrets
JWT_SECRET=$(openssl rand -hex 32)
ENCRYPTION_KEY=$(openssl rand -hex 32)
SESSION_SECRET=$(openssl rand -hex 32)

# Get RDS endpoint (wait until available)
DB_ENDPOINT=$(aws rds describe-db-instances \
  --db-instance-identifier "$PROJECT_NAME-db" \
  --query 'DBInstances[0].Endpoint.Address' --output text)

# Store database credentials
aws secretsmanager create-secret \
  --name "pawsoul/uat/database" \
  --secret-string "{\"host\":\"$DB_ENDPOINT\",\"port\":\"5432\",\"database\":\"pawsoul_uat\",\"username\":\"pawsoul_admin\",\"password\":\"$DB_PASSWORD\"}"

# Store JWT secret
aws secretsmanager create-secret \
  --name "pawsoul/uat/jwt-secret" \
  --secret-string "$JWT_SECRET"

# Store encryption key
aws secretsmanager create-secret \
  --name "pawsoul/uat/encryption-key" \
  --secret-string "$ENCRYPTION_KEY"

echo "✅ Secrets stored in AWS Secrets Manager"
```

### Step 3: Create Load Balancer (20 min)

```bash
source uat-config.env

# Create target group
TG_ARN=$(aws elbv2 create-target-group \
  --name "$PROJECT_NAME-tg" \
  --protocol HTTP \
  --port 3000 \
  --vpc-id $VPC_ID \
  --target-type ip \
  --health-check-path /health \
  --health-check-interval-seconds 30 \
  --query 'TargetGroups[0].TargetGroupArn' --output text)

# Create ALB
ALB_ARN=$(aws elbv2 create-load-balancer \
  --name "$PROJECT_NAME-alb" \
  --subnets $SUBNET_PUB_1 $SUBNET_PUB_2 \
  --security-groups $SG_ALB \
  --scheme internet-facing \
  --type application \
  --query 'LoadBalancers[0].LoadBalancerArn' --output text)

# Get ALB DNS name
ALB_DNS=$(aws elbv2 describe-load-balancers \
  --load-balancer-arns $ALB_ARN \
  --query 'LoadBalancers[0].DNSName' --output text)

# Wait for certificate validation
echo "⏳ Waiting for SSL certificate validation..."
aws acm wait certificate-validated --certificate-arn $CERT_ARN

# Create HTTPS listener
aws elbv2 create-listener \
  --load-balancer-arn $ALB_ARN \
  --protocol HTTPS \
  --port 443 \
  --certificates CertificateArn=$CERT_ARN \
  --default-actions Type=forward,TargetGroupArn=$TG_ARN

# Create HTTP listener (redirect to HTTPS)
aws elbv2 create-listener \
  --load-balancer-arn $ALB_ARN \
  --protocol HTTP \
  --port 80 \
  --default-actions Type=redirect,RedirectConfig="{Protocol=HTTPS,Port=443,StatusCode=HTTP_301}"

echo "TG_ARN=$TG_ARN" >> uat-config.env
echo "ALB_ARN=$ALB_ARN" >> uat-config.env
echo "ALB_DNS=$ALB_DNS" >> uat-config.env

echo "✅ Load balancer created: $ALB_DNS"
```

### Step 4: Create DNS Record (5 min)

**Manual Step**: Add DNS record in GoDaddy
1. Go to GoDaddy DNS Management for pawsoulcare.com
2. Add A record (or CNAME):
   - **Type**: CNAME
   - **Name**: api-uat
   - **Value**: `[ALB_DNS from above]`
   - **TTL**: 600 seconds

```bash
source uat-config.env
echo "⚠️  ACTION REQUIRED: Add DNS record in GoDaddy"
echo "Type: CNAME"
echo "Name: api-uat"
echo "Value: $ALB_DNS"
echo ""
echo "After adding, test with: nslookup api-uat.pawsoulcare.com"
```

### Step 5: Deploy to ECS (30 min)

```bash
source uat-config.env

# Create ECS cluster
aws ecs create-cluster --cluster-name "$PROJECT_NAME-cluster"

# Create IAM role for ECS tasks
cat > trust-policy.json << EOF
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": {"Service": "ecs-tasks.amazonaws.com"},
    "Action": "sts:AssumeRole"
  }]
}
EOF

TASK_ROLE_ARN=$(aws iam create-role \
  --role-name "$PROJECT_NAME-task-role" \
  --assume-role-policy-document file://trust-policy.json \
  --query 'Role.Arn' --output text)

# Attach policies
aws iam attach-role-policy \
  --role-name "$PROJECT_NAME-task-role" \
  --policy-arn arn:aws:iam::aws:policy/SecretsManagerReadWrite

aws iam attach-role-policy \
  --role-name "$PROJECT_NAME-task-role" \
  --policy-arn arn:aws:iam::aws:policy/AWSIoTFullAccess

# Create task definition
cat > task-definition.json << EOF
{
  "family": "pawsoul-backend",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "512",
  "memory": "1024",
  "taskRoleArn": "$TASK_ROLE_ARN",
  "executionRoleArn": "arn:aws:iam::$(aws sts get-caller-identity --query Account --output text):role/ecsTaskExecutionRole",
  "containerDefinitions": [{
    "name": "backend-api",
    "image": "$ECR_URI:uat",
    "portMappings": [{"containerPort": 3000, "protocol": "tcp"}],
    "environment": [
      {"name": "NODE_ENV", "value": "uat"},
      {"name": "PORT", "value": "3000"},
      {"name": "API_BASE_URL", "value": "https://api-uat.pawsoulcare.com"}
    ],
    "secrets": [
      {"name": "DATABASE_URL", "valueFrom": "pawsoul/uat/database"},
      {"name": "JWT_SECRET", "valueFrom": "pawsoul/uat/jwt-secret"},
      {"name": "ENCRYPTION_KEY", "valueFrom": "pawsoul/uat/encryption-key"}
    ],
    "logConfiguration": {
      "logDriver": "awslogs",
      "options": {
        "awslogs-group": "/ecs/pawsoul-backend",
        "awslogs-region": "ap-east-1",
        "awslogs-stream-prefix": "ecs"
      }
    },
    "healthCheck": {
      "command": ["CMD-SHELL", "curl -f http://localhost:3000/health || exit 1"],
      "interval": 30,
      "timeout": 5,
      "retries": 3,
      "startPeriod": 60
    }
  }]
}
EOF

# Create CloudWatch log group
aws logs create-log-group --log-group-name /ecs/pawsoul-backend

# Register task definition
TASK_DEF_ARN=$(aws ecs register-task-definition \
  --cli-input-json file://task-definition.json \
  --query 'taskDefinition.taskDefinitionArn' --output text)

# Create ECS service
aws ecs create-service \
  --cluster "$PROJECT_NAME-cluster" \
  --service-name backend-api \
  --task-definition pawsoul-backend \
  --desired-count 2 \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[$SUBNET_PRIV_1,$SUBNET_PRIV_2],securityGroups=[$SG_ECS],assignPublicIp=DISABLED}" \
  --load-balancers "targetGroupArn=$TG_ARN,containerName=backend-api,containerPort=3000" \
  --health-check-grace-period-seconds 60

echo "✅ ECS service created and deploying..."
echo "⏳ Wait 2-3 minutes for tasks to start"
```

### Step 6: Initialize Database (10 min)

```bash
source uat-config.env

# Wait for tasks to be running
echo "Waiting for ECS tasks to be healthy..."
sleep 120

# Get task IP (for direct connection if needed)
TASK_ARN=$(aws ecs list-tasks \
  --cluster "$PROJECT_NAME-cluster" \
  --service-name backend-api \
  --query 'taskArns[0]' --output text)

# Database should auto-initialize on first API call
# Test the health endpoint
curl https://api-uat.pawsoulcare.com/health

echo "✅ Application deployed!"
```

---

## Day 3: Testing and Verification (1-2 hours)

### Step 1: Verify Deployment

```bash
# Check ECS service status
aws ecs describe-services \
  --cluster pawsoul-uat-cluster \
  --services backend-api \
  --query 'services[0].{Status:status,Running:runningCount,Desired:desiredCount}'

# Check task health
aws ecs list-tasks --cluster pawsoul-uat-cluster --service-name backend-api

# View logs
aws logs tail /ecs/pawsoul-backend --follow
```

### Step 2: Test API Endpoints

```bash
# Test health endpoint
curl https://api-uat.pawsoulcare.com/health

# Test registration
curl -X POST https://api-uat.pawsoulcare.com/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "TestPassword123!",
    "confirmPassword": "TestPassword123!"
  }'

# Test login
curl -X POST https://api-uat.pawsoulcare.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "TestPassword123!"
  }'
```

### Step 3: Set Up Basic Monitoring

```bash
# Create CloudWatch dashboard
aws cloudwatch put-dashboard \
  --dashboard-name PawSoul-UAT \
  --dashboard-body file://dashboard.json

# Create alarm for high error rate
aws cloudwatch put-metric-alarm \
  --alarm-name pawsoul-uat-high-errors \
  --alarm-description "Alert when error rate is high" \
  --metric-name HTTPCode_Target_5XX_Count \
  --namespace AWS/ApplicationELB \
  --statistic Sum \
  --period 300 \
  --threshold 10 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 1

echo "✅ Basic monitoring configured"
```

---

## Quick Reference

### Important URLs
- **API**: https://api-uat.pawsoulcare.com
- **Health Check**: https://api-uat.pawsoulcare.com/health
- **AWS Console**: https://console.aws.amazon.com

### View Logs
```bash
aws logs tail /ecs/pawsoul-backend --follow
```

### Restart Service
```bash
aws ecs update-service \
  --cluster pawsoul-uat-cluster \
  --service backend-api \
  --force-new-deployment
```

### Check Service Status
```bash
aws ecs describe-services \
  --cluster pawsoul-uat-cluster \
  --services backend-api
```

### Update Application
```bash
# Rebuild and push image
cd backend
docker build -t pawsoul-backend:uat .
docker tag pawsoul-backend:uat $ECR_URI:uat
docker push $ECR_URI:uat

# Force new deployment
aws ecs update-service \
  --cluster pawsoul-uat-cluster \
  --service backend-api \
  --force-new-deployment
```

---

## Troubleshooting

### Tasks Not Starting
```bash
# Check task status
aws ecs describe-tasks \
  --cluster pawsoul-uat-cluster \
  --tasks $(aws ecs list-tasks --cluster pawsoul-uat-cluster --query 'taskArns[0]' --output text)

# Check logs
aws logs tail /ecs/pawsoul-backend --since 10m
```

### Database Connection Issues
```bash
# Verify RDS is available
aws rds describe-db-instances \
  --db-instance-identifier pawsoul-uat-db \
  --query 'DBInstances[0].DBInstanceStatus'

# Check security group allows ECS to RDS
aws ec2 describe-security-groups --group-ids $SG_RDS
```

### SSL Certificate Issues
```bash
# Check certificate status
aws acm describe-certificate --certificate-arn $CERT_ARN

# If not validated, check DNS records in GoDaddy
```

### DNS Not Resolving
```bash
# Test DNS
nslookup api-uat.pawsoulcare.com

# Check ALB is healthy
aws elbv2 describe-target-health --target-group-arn $TG_ARN
```

---

## Cost Estimate

**Daily Cost**: ~$3/day
**Monthly Cost**: ~$92/month

Breakdown:
- ECS Fargate (2 tasks): $1/day
- RDS db.t3.micro: $0.50/day
- ALB: $0.67/day
- Data transfer: $0.33/day
- Other services: $0.50/day

---

## Next Steps

1. **Deploy Mobile App** to S3/CloudFront
2. **Set Up MQTT** with AWS IoT Core
3. **Configure Monitoring** dashboards and alerts
4. **Create Test Data** for UAT
5. **Invite UAT Testers**

---

## Support

If you encounter issues:
1. Check CloudWatch logs: `aws logs tail /ecs/pawsoul-backend --follow`
2. Verify all resources are in `ap-east-1` region (Hong Kong)
3. Ensure security groups allow proper traffic
4. Check the troubleshooting section above

**Important**: Hong Kong region (ap-east-1) must be enabled in your AWS account. 
Go to AWS Console → Account → AWS Regions and enable Asia Pacific (Hong Kong) if not already enabled.

**Need Help?** Review the full deployment docs:
- DEPLOYMENT_PLAN.md
- AWS_DEPLOYMENT_TASKS.md
- DEPLOYMENT_ENVIRONMENTS.md

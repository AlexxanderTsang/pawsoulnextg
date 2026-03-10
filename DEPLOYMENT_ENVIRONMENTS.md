# PawSoul NextG - Environment Configuration

> Note: This file is high-level environment planning. For current runnable UAT deployment instructions, follow `DEPLOYMENT_EXECUTION_GUIDE.md`.

## Domain Structure

**Primary Domain**: pawsoulcare.com (GoDaddy)

### UAT Environment
- **API**: `api-uat.pawsoulcare.com`
- **MQTT**: `mqtt-uat.pawsoulcare.com`
- **Web App**: `app-uat.pawsoulcare.com`
- **Admin**: `admin-uat.pawsoulcare.com`

### Production Environment
- **API**: `api.pawsoulcare.com`
- **MQTT**: `mqtt.pawsoulcare.com`
- **Web App**: `app.pawsoulcare.com` or `www.pawsoulcare.com`
- **Admin**: `admin.pawsoulcare.com`

---

## Environment Comparison

| Component | UAT | Production |
|-----------|-----|------------|
| **AWS Region** | ap-east-1 (Hong Kong) | ap-east-1 (Hong Kong) |
| **ECS Tasks** | 2 | 4-6 (auto-scaling) |
| **RDS Instance** | db.t3.micro | db.t3.small (Multi-AZ) |
| **RDS Storage** | 20GB | 100GB |
| **Backup Retention** | 7 days | 30 days |
| **CloudWatch Logs** | 30 days | 90 days |
| **WAF** | Optional | Required |
| **Multi-AZ** | No | Yes |
| **Auto-Scaling** | Optional | Required |
| **Estimated Cost** | $92/month | $350-450/month |

---

## DNS Migration from GoDaddy to Route 53

### Option 1: Keep DNS at GoDaddy (Simpler)
**Pros**: No domain transfer needed, familiar interface
**Cons**: Manual DNS management, no AWS integration

**Steps**:
1. Keep nameservers at GoDaddy
2. Add A records in GoDaddy pointing to AWS resources
3. Use AWS Certificate Manager with DNS validation

### Option 2: Transfer DNS to Route 53 (Recommended)
**Pros**: Better AWS integration, automated DNS management, health checks
**Cons**: Requires nameserver change, 24-48 hour propagation

**Steps**:
1. Create Route 53 hosted zone for pawsoulcare.com
2. Note Route 53 nameservers
3. Update nameservers in GoDaddy to Route 53 nameservers
4. Wait for DNS propagation (24-48 hours)
5. Manage all DNS records in Route 53

---

## Environment-Specific Configurations

### UAT Environment Variables
```bash
NODE_ENV=uat
API_BASE_URL=https://api-uat.pawsoulcare.com
FRONTEND_URL=https://app-uat.pawsoulcare.com
DATABASE_URL=<uat-rds-endpoint>
MQTT_BROKER_URL=mqtts://mqtt-uat.pawsoulcare.com:8883
LOG_LEVEL=debug
ENABLE_PERFORMANCE_MONITORING=true
RATE_LIMIT_MAX_REQUESTS=100
AWS_REGION=ap-east-1
```

### Production Environment Variables
```bash
NODE_ENV=production
API_BASE_URL=https://api.pawsoulcare.com
FRONTEND_URL=https://www.pawsoulcare.com
DATABASE_URL=<prod-rds-endpoint>
MQTT_BROKER_URL=mqtts://mqtt.pawsoulcare.com:8883
LOG_LEVEL=info
ENABLE_PERFORMANCE_MONITORING=true
RATE_LIMIT_MAX_REQUESTS=1000
AWS_REGION=ap-east-1
```

---

## Deployment Strategy

### Phase 1: UAT Deployment (Weeks 1-4)
- Deploy to AWS UAT environment
- Use subdomains: api-uat, app-uat, mqtt-uat
- Test with internal team and selected users
- Iterate based on feedback

### Phase 2: Production Preparation (Week 5)
- Security audit and penetration testing
- Performance optimization
- Production infrastructure setup
- Blue-green deployment preparation

### Phase 3: Production Deployment (Week 6)
- Deploy to production environment
- Use primary subdomains: api, app, mqtt
- Gradual rollout (10% → 50% → 100%)
- 24/7 monitoring for first week

### Phase 4: Post-Production (Week 7+)
- Monitor metrics and user feedback
- Optimize based on real usage patterns
- Plan for scaling and feature additions

---

## SSL Certificate Configuration

### AWS Certificate Manager
Request wildcard certificate for both environments:
- `*.pawsoulcare.com` (covers all subdomains)
- `pawsoulcare.com` (apex domain)

**Validation Method**: DNS (add CNAME records in GoDaddy or Route 53)

---

## Cost Breakdown

### UAT Environment (~$92/month)
- ECS Fargate (2 tasks): $30
- RDS db.t3.micro: $15
- Application Load Balancer: $20
- AWS IoT Core: $10
- S3 Storage: $2
- CloudWatch: $5
- Data Transfer: $10

### Production Environment (~$350-450/month)
- ECS Fargate (4-6 tasks): $120-180
- RDS db.t3.small Multi-AZ: $70
- Application Load Balancer: $20
- AWS IoT Core: $50
- S3 Storage: $10
- CloudWatch: $15
- CloudFront: $20
- WAF: $15
- Data Transfer: $30-50
- Backup Storage: $10
- Reserved capacity savings: -$40

---

## Rollout Timeline

### Week 1-2: Infrastructure Setup
- AWS account configuration
- Network infrastructure (VPC, subnets, security groups)
- Database setup (RDS)
- Container registry (ECR)

### Week 3: Application Deployment
- Backend API deployment
- MQTT broker configuration
- Mobile app deployment
- Monitoring setup

### Week 4: UAT Testing
- Internal testing
- Bug fixes and optimization
- User acceptance testing
- Feedback collection

### Week 5: Production Preparation
- Security hardening
- Performance tuning
- Production infrastructure setup
- Disaster recovery testing

### Week 6: Production Launch
- Blue-green deployment
- Gradual traffic migration
- 24/7 monitoring
- Immediate support

---

## Migration Checklist

### GoDaddy Domain Configuration
- [ ] Verify domain ownership and access
- [ ] Document current DNS records
- [ ] Decide on DNS management strategy (GoDaddy vs Route 53)
- [ ] If using Route 53: Create hosted zone and update nameservers
- [ ] If using GoDaddy: Add A records for AWS resources

### SSL Certificate Setup
- [ ] Request certificate in AWS Certificate Manager
- [ ] Add DNS validation records (CNAME) in GoDaddy or Route 53
- [ ] Wait for certificate validation
- [ ] Attach certificate to Load Balancers and CloudFront

### DNS Records to Create
**UAT Environment**:
- [ ] api-uat.pawsoulcare.com → ALB
- [ ] mqtt-uat.pawsoulcare.com → IoT Core endpoint
- [ ] app-uat.pawsoulcare.com → CloudFront or S3
- [ ] admin-uat.pawsoulcare.com → CloudFront or S3

**Production Environment**:
- [ ] api.pawsoulcare.com → ALB
- [ ] mqtt.pawsoulcare.com → IoT Core endpoint
- [ ] app.pawsoulcare.com → CloudFront
- [ ] www.pawsoulcare.com → CloudFront
- [ ] admin.pawsoulcare.com → CloudFront
- [ ] pawsoulcare.com → Redirect to www

---

## Monitoring and Alerting

### UAT Alerts
- Critical errors → Email
- Service downtime → Email
- Response time > 2s → Email

### Production Alerts
- Critical errors → PagerDuty + Email + Slack
- Service downtime → PagerDuty (immediate)
- Response time > 1s → Slack
- Error rate > 1% → Email + Slack
- Database connections > 80% → Email

---

## Support Structure

### UAT Support
- **Hours**: 9 AM - 6 PM EST (Mon-Fri)
- **Response Time**: 4 hours
- **Channels**: Email, Slack

### Production Support
- **Hours**: 24/7
- **Response Time**: 15 minutes (critical), 1 hour (high), 4 hours (medium)
- **Channels**: PagerDuty, Phone, Email, Slack
- **On-Call Rotation**: Required

---

## Disaster Recovery

### UAT Environment
- **RTO**: 4 hours
- **RPO**: 1 hour
- **Backup Frequency**: Daily
- **Backup Retention**: 7 days

### Production Environment
- **RTO**: 30 minutes
- **RPO**: 5 minutes
- **Backup Frequency**: Continuous (point-in-time recovery)
- **Backup Retention**: 30 days
- **Multi-Region**: Consider for future

---

## Compliance and Security

### UAT Environment
- Basic security controls
- Internal access only
- Standard encryption
- Weekly security scans

### Production Environment
- Full security hardening
- WAF with rate limiting
- DDoS protection (AWS Shield)
- Encryption at rest and in transit
- Regular penetration testing
- HIPAA compliance considerations (for health data)
- SOC 2 compliance preparation
- Data residency requirements

---

## Next Steps

1. **Immediate** (This Week):
   - Verify GoDaddy domain access
   - Decide on DNS management strategy
   - Set up AWS account and billing

2. **Short Term** (Next 2 Weeks):
   - Begin UAT infrastructure setup
   - Request SSL certificates
   - Configure DNS records

3. **Medium Term** (Weeks 3-4):
   - Complete UAT deployment
   - Begin user acceptance testing
   - Collect feedback

4. **Long Term** (Weeks 5-6):
   - Production infrastructure setup
   - Production deployment
   - Post-launch monitoring and optimization

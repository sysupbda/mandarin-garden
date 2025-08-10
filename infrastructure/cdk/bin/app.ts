#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { TaiwanMandarinStack } from '../lib/taiwan-mandarin-stack';
import { MandarinGardenBackendStack } from '../lib/backend-stack';
import { MandarinGardenCertificateStack } from '../lib/certificate-stack';
import { MandarinGardenMonitoringStack } from '../lib/monitoring-stack';
import { MandarinGardenCloudFrontStack } from '../lib/cloudfront-stack';

const app = new cdk.App();

// Get configuration from context or environment
const githubOwner = app.node.tryGetContext('githubOwner') || process.env.GITHUB_OWNER || 'sysupbda';
const githubRepo = app.node.tryGetContext('githubRepo') || process.env.GITHUB_REPO || 'mandarin-garden';
const githubBranch = app.node.tryGetContext('githubBranch') || process.env.GITHUB_BRANCH || 'main';
const notificationEmail = app.node.tryGetContext('notificationEmail') || process.env.NOTIFICATION_EMAIL;
const domainName = app.node.tryGetContext('domainName') || process.env.DOMAIN_NAME || 'taiwangardenapp.com';
const createHostedZone = app.node.tryGetContext('createHostedZone') === 'true' || process.env.CREATE_HOSTED_ZONE === 'true';

// Define environment for stacks
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION || 'us-west-2'
};

// Certificate Stack (deploy first - must be in us-east-1)
const certificateStack = new MandarinGardenCertificateStack(app, 'MandarinGardenCertificateStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: 'us-east-1' // Certificates for CloudFront must be in us-east-1
  },
  domainName,
  createHostedZone,
  description: 'Mandarin Garden TLS Certificate and DNS Configuration',
  crossRegionReferences: true, // Enable cross-region references
});

// Backend Infrastructure Stack (depends on certificate)
const backendStack = new MandarinGardenBackendStack(app, 'MandarinGardenBackendStack', {
  env,
  domainName,
  certificate: certificateStack.certificate,
  hostedZone: certificateStack.hostedZone,
  notificationEmail,
  description: 'Taiwan Garden Backend Infrastructure - ECS, ALB, DynamoDB, Cognito',
  crossRegionReferences: true, // Enable cross-region references
});

// CloudFront Distribution Stack (depends on certificate)
const cloudFrontStack = new MandarinGardenCloudFrontStack(app, 'MandarinGardenCloudFrontStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: 'us-east-1' // CloudFront must be deployed in us-east-1
  },
  domainName,
  certificate: certificateStack.certificate,
  hostedZone: certificateStack.hostedZone,
  description: 'Taiwan Garden CloudFront Distribution for Web Content Delivery',
  crossRegionReferences: true,
});

// CI/CD Pipeline Stack (depends on backend)
const pipelineStack = new TaiwanMandarinStack(app, 'MandarinGardenPipelineStack', {
  env,
  githubOwner,
  githubRepo,
  githubBranch,
  notificationEmail,
  domainName,
  description: 'Mandarin Garden CI/CD Pipeline Infrastructure'
});

// Monitoring Stack (depends on backend)
const monitoringStack = new MandarinGardenMonitoringStack(app, 'MandarinGardenMonitoringStack', {
  env,
  clusterName: 'mandarin-garden-cluster',
  albName: 'mandarin-garden-alb',
  notificationEmail,
  domainName,
  description: 'Mandarin Garden CloudWatch Monitoring and Alarms'
});

// Add stack dependencies
backendStack.addDependency(certificateStack);
cloudFrontStack.addDependency(certificateStack);
pipelineStack.addDependency(backendStack);
monitoringStack.addDependency(backendStack);

// Tag all resources
cdk.Tags.of(app).add('Project', 'TaiwanGarden');
cdk.Tags.of(app).add('Environment', process.env.ENVIRONMENT || 'production');
cdk.Tags.of(app).add('ManagedBy', 'CDK');
cdk.Tags.of(app).add('Domain', domainName);

app.synth();
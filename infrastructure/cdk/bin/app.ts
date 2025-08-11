#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { TaiwanGardenPipelineStack } from '../lib/taiwan-garden-pipeline-stack';
import { TaiwanGardenBackendStack } from '../lib/backend-stack';
import { TaiwanGardenCertificateStack } from '../lib/certificate-stack';
import { TaiwanGardenMonitoringStack } from '../lib/monitoring-stack';
import { TaiwanGardenCloudFrontStack } from '../lib/cloudfront-stack';

const app = new cdk.App();

// Get configuration from context or environment
const githubOwner = app.node.tryGetContext('githubOwner') || process.env.GITHUB_OWNER || 'sysupbda';
const githubRepo = app.node.tryGetContext('githubRepo') || process.env.GITHUB_REPO || 'taiwan-garden';
const githubBranch = app.node.tryGetContext('githubBranch') || process.env.GITHUB_BRANCH || 'main';
const notificationEmail = app.node.tryGetContext('notificationEmail') || process.env.NOTIFICATION_EMAIL;
const domainName = app.node.tryGetContext('domainName') || process.env.DOMAIN_NAME || 'taiwangardenapp.com';
const createHostedZone = app.node.tryGetContext('createHostedZone') !== 'false' && process.env.CREATE_HOSTED_ZONE !== 'false'; // Default to true

// Define environment for stacks
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION || 'us-west-2'
};

// Certificate Stack (deploy first - must be in us-east-1)
const certificateStack = new TaiwanGardenCertificateStack(app, 'TaiwanGardenCertificateStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: 'us-east-1' // Certificates for CloudFront must be in us-east-1
  },
  domainName,
  createHostedZone,
  description: 'Taiwan Garden TLS Certificate and DNS Configuration',
  crossRegionReferences: true, // Enable cross-region references
});

// Backend Infrastructure Stack (depends on certificate)
const backendStack = new TaiwanGardenBackendStack(app, 'TaiwanGardenBackendStack', {
  env,
  domainName,
  certificate: certificateStack.certificate,
  hostedZone: certificateStack.hostedZone,
  notificationEmail,
  description: 'Taiwan Garden Backend Infrastructure - ECS, ALB, DynamoDB, Cognito',
  crossRegionReferences: true, // Enable cross-region references
});

// CloudFront Distribution Stack (depends on certificate)
const cloudFrontStack = new TaiwanGardenCloudFrontStack(app, 'TaiwanGardenCloudFrontStack', {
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
const pipelineStack = new TaiwanGardenPipelineStack(app, 'TaiwanGardenPipelineStack', {
  env,
  githubOwner,
  githubRepo,
  githubBranch,
  notificationEmail,
  domainName,
  description: 'Taiwan Garden CI/CD Pipeline Infrastructure'
});

// Monitoring Stack (depends on backend)
const monitoringStack = new TaiwanGardenMonitoringStack(app, 'TaiwanGardenMonitoringStack', {
  env,
  clusterName: 'taiwan-garden-cluster',
  albName: 'taiwan-garden-alb',
  notificationEmail,
  domainName,
  description: 'Taiwan Garden CloudWatch Monitoring and Alarms'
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
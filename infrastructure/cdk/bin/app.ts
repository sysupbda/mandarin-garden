#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { TaiwanMandarinStack } from '../lib/taiwan-mandarin-stack';

const app = new cdk.App();

// Get configuration from context or environment
const githubOwner = app.node.tryGetContext('githubOwner') || process.env.GITHUB_OWNER || 'your-github-username';
const githubRepo = app.node.tryGetContext('githubRepo') || process.env.GITHUB_REPO || 'taiwan-mandarin-ios';
const githubBranch = app.node.tryGetContext('githubBranch') || process.env.GITHUB_BRANCH || 'main';
const notificationEmail = app.node.tryGetContext('notificationEmail') || process.env.NOTIFICATION_EMAIL;

new TaiwanMandarinStack(app, 'TaiwanMandarinCICDStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'us-west-2'
  },
  githubOwner,
  githubRepo,
  githubBranch,
  notificationEmail,
  description: 'Taiwan Mandarin Learning iOS App CI/CD Infrastructure'
});

app.synth();
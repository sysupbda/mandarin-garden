import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as ecs_patterns from 'aws-cdk-lib/aws-ecs-patterns';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as route53_targets from 'aws-cdk-lib/aws-route53-targets';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as ecr_assets from 'aws-cdk-lib/aws-ecr-assets';
import { Construct } from 'constructs';

export interface BackendStackProps extends cdk.StackProps {
  domainName: string;
  certificate?: acm.ICertificate;
  hostedZone?: route53.IHostedZone;
  notificationEmail?: string;
}

export class MandarinGardenBackendStack extends cdk.Stack {
  public readonly alb: elbv2.ApplicationLoadBalancer;
  public readonly cluster: ecs.Cluster;
  public readonly userPool: cognito.UserPool;
  
  constructor(scope: Construct, id: string, props: BackendStackProps) {
    super(scope, id, props);

    const { domainName, certificate, hostedZone, notificationEmail } = props;

    // ===========================================
    // VPC Configuration
    // ===========================================
    const vpc = new ec2.Vpc(this, 'BackendVPC', {
      vpcName: 'mandarin-garden-vpc',
      maxAzs: 2,
      natGateways: 1, // Cost optimization: single NAT
      subnetConfiguration: [
        {
          name: 'Public',
          subnetType: ec2.SubnetType.PUBLIC,
          cidrMask: 24,
        },
        {
          name: 'Private',
          subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
          cidrMask: 24,
        },
      ],
    });

    // ===========================================
    // ECS Cluster
    // ===========================================
    this.cluster = new ecs.Cluster(this, 'BackendCluster', {
      clusterName: 'mandarin-garden-cluster',
      vpc,
      containerInsights: true,
    });

    // ===========================================
    // DynamoDB Tables
    // ===========================================
    const usersTable = new dynamodb.Table(this, 'UsersTable', {
      tableName: 'TaiwanMandarinUsers',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
      pointInTimeRecovery: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    usersTable.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
    });

    const eventsTable = new dynamodb.Table(this, 'EventsTable', {
      tableName: 'TaiwanMandarinEvents',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'ttl',
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    eventsTable.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
    });

    const usageTable = new dynamodb.Table(this, 'UsageTable', {
      tableName: 'TaiwanMandarinUsage',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // ===========================================
    // Observer System Tables
    // ===========================================
    const invitationsTable = new dynamodb.Table(this, 'InvitationsTable', {
      tableName: 'TaiwanMandarinInvitations',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
      timeToLiveAttribute: 'expires_at',
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    invitationsTable.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
    });

    invitationsTable.addGlobalSecondaryIndex({
      indexName: 'GSI2',
      partitionKey: { name: 'GSI2PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI2SK', type: dynamodb.AttributeType.STRING },
    });

    const contributionsTable = new dynamodb.Table(this, 'ContributionsTable', {
      tableName: 'TaiwanMandarinContributions',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    contributionsTable.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
    });

    contributionsTable.addGlobalSecondaryIndex({
      indexName: 'GSI2',
      partitionKey: { name: 'GSI2PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI2SK', type: dynamodb.AttributeType.STRING },
    });

    const observerSessionsTable = new dynamodb.Table(this, 'ObserverSessionsTable', {
      tableName: 'TaiwanMandarinObserverSessions',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'expires_at',
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    observerSessionsTable.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
    });

    // ===========================================
    // Cognito User Pool
    // ===========================================
    this.userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: 'mandarin-garden-users',
      selfSignUpEnabled: true,
      signInAliases: {
        email: true,
        username: false,
      },
      autoVerify: {
        email: true,
      },
      standardAttributes: {
        email: {
          required: true,
          mutable: true,
        },
      },
      customAttributes: {
        subscription_tier: new cognito.StringAttribute({ mutable: true }),
        source_languages: new cognito.StringAttribute({ mutable: true }),
      },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    const userPoolClient = new cognito.UserPoolClient(this, 'UserPoolClient', {
      userPool: this.userPool,
      userPoolClientName: 'mandarin-garden-client',
      authFlows: {
        userPassword: true,
        userSrp: true,
      },
      generateSecret: true,
      refreshTokenValidity: cdk.Duration.days(30),
      accessTokenValidity: cdk.Duration.hours(24),
      idTokenValidity: cdk.Duration.hours(24),
    });

    // ===========================================
    // Secrets (Reference existing secrets)
    // ===========================================
    const claudeApiKey = secretsmanager.Secret.fromSecretNameV2(
      this,
      'ClaudeApiKey',
      'mandarin-garden/claude-api-key'
    );

    const openaiApiKey = secretsmanager.Secret.fromSecretNameV2(
      this,
      'OpenAIApiKey',
      'mandarin-garden/openai-api-key'
    );

    const jwtSecret = secretsmanager.Secret.fromSecretNameV2(
      this,
      'JWTSecret',
      'mandarin-garden/jwt-secret'
    );

    const natsCredentials = secretsmanager.Secret.fromSecretNameV2(
      this,
      'NATSCredentials',
      'mandarin-garden/nats-credentials'
    );

    // ===========================================
    // Application Load Balancer
    // ===========================================
    this.alb = new elbv2.ApplicationLoadBalancer(this, 'BackendALB', {
      loadBalancerName: 'mandarin-garden-alb',
      vpc,
      internetFacing: true,
    });

    // Certificate must be provided from the certificate stack
    if (!certificate) {
      throw new Error('Certificate must be provided. Deploy MandarinGardenCertificateStack first.');
    }

    // HTTPS Listener
    const httpsListener = this.alb.addListener('HttpsListener', {
      port: 443,
      certificates: [certificate],
      defaultAction: elbv2.ListenerAction.fixedResponse(404, {
        contentType: 'text/plain',
        messageBody: 'Not Found',
      }),
    });

    // HTTP Listener (redirect to HTTPS)
    this.alb.addListener('HttpListener', {
      port: 80,
      defaultAction: elbv2.ListenerAction.redirect({
        port: '443',
        protocol: 'HTTPS',
        permanent: true,
      }),
    });

    // ===========================================
    // NATS Cluster Service (3 nodes)
    // ===========================================
    const natsTaskDef = new ecs.FargateTaskDefinition(this, 'NATSTaskDef', {
      family: 'mandarin-garden-nats',
      memoryLimitMiB: 2048,
      cpu: 1024,
    });

    const natsContainer = natsTaskDef.addContainer('nats', {
      image: ecs.ContainerImage.fromRegistry('nats:2.10-alpine'),
      memoryLimitMiB: 2048,
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: 'nats',
        logRetention: logs.RetentionDays.ONE_WEEK,
      }),
      environment: {
        NATS_CONFIG: '/etc/nats/nats.conf',
      },
      secrets: {
        NATS_USER: ecs.Secret.fromSecretsManager(natsCredentials, 'user'),
        NATS_PASSWORD: ecs.Secret.fromSecretsManager(natsCredentials, 'password'),
      },
      portMappings: [
        { containerPort: 4222, protocol: ecs.Protocol.TCP }, // Client
        { containerPort: 6222, protocol: ecs.Protocol.TCP }, // Cluster
        { containerPort: 8222, protocol: ecs.Protocol.TCP }, // HTTP monitoring
        { containerPort: 7422, protocol: ecs.Protocol.TCP }, // Leaf node
      ],
    });

    const natsService = new ecs.FargateService(this, 'NATSService', {
      cluster: this.cluster,
      taskDefinition: natsTaskDef,
      desiredCount: 3, // 3-node cluster for HA
      serviceName: 'nats-cluster',
      assignPublicIp: false,
    });

    // ===========================================
    // LLM Proxy Service
    // ===========================================
    const llmProxyTaskDef = new ecs.FargateTaskDefinition(this, 'LLMProxyTaskDef', {
      family: 'mandarin-garden-llm-proxy',
      memoryLimitMiB: 1024,
      cpu: 512,
    });

    // Build Docker image from local source
    const llmProxyImage = new ecr_assets.DockerImageAsset(this, 'LLMProxyImage', {
      directory: '../../backend/services/llm-proxy',
      platform: ecr_assets.Platform.LINUX_AMD64,
    });

    const llmProxyContainer = llmProxyTaskDef.addContainer('llm-proxy', {
      image: ecs.ContainerImage.fromDockerImageAsset(llmProxyImage),
      memoryLimitMiB: 1024,
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: 'llm-proxy',
        logRetention: logs.RetentionDays.ONE_WEEK,
      }),
      environment: {
        RUST_LOG: 'llm_proxy=info',
        EVENTS_TABLE: eventsTable.tableName,
        USAGE_TABLE: usageTable.tableName,
      },
      secrets: {
        JWT_SECRET: ecs.Secret.fromSecretsManager(jwtSecret, 'secret'),
        CLAUDE_API_KEY: ecs.Secret.fromSecretsManager(claudeApiKey, 'api_key'),
        OPENAI_API_KEY: ecs.Secret.fromSecretsManager(openaiApiKey, 'api_key'),
      },
      portMappings: [
        { containerPort: 3000, protocol: ecs.Protocol.TCP },
      ],
    });

    const llmProxyService = new ecs.FargateService(this, 'LLMProxyService', {
      cluster: this.cluster,
      taskDefinition: llmProxyTaskDef,
      desiredCount: 2, // 2 instances for HA
      serviceName: 'llm-proxy',
      assignPublicIp: false,
      healthCheckGracePeriod: cdk.Duration.seconds(60),
    });

    // Configure auto-scaling
    const llmProxyScaling = llmProxyService.autoScaleTaskCount({
      minCapacity: 2,
      maxCapacity: 10,
    });

    llmProxyScaling.scaleOnCpuUtilization('CpuScaling', {
      targetUtilizationPercent: 70,
    });

    llmProxyScaling.scaleOnMemoryUtilization('MemoryScaling', {
      targetUtilizationPercent: 80,
    });

    // ===========================================
    // NATS-DynamoDB Bridge Service - COMMENTED OUT (service not yet implemented)
    // ===========================================
    // const natsBridgeTaskDef = new ecs.FargateTaskDefinition(this, 'NATSBridgeTaskDef', {
    //   family: 'mandarin-garden-nats-bridge',
    //   memoryLimitMiB: 512,
    //   cpu: 256,
    // });

    // const natsBridgeImage = new ecr_assets.DockerImageAsset(this, 'NATSBridgeImage', {
    //   directory: '../../backend/services/nats-bridge',
    //   platform: ecr_assets.Platform.LINUX_AMD64,
    // });

    // const natsBridgeContainer = natsBridgeTaskDef.addContainer('nats-bridge', {
    //   image: ecs.ContainerImage.fromDockerImageAsset(natsBridgeImage),
    //   memoryLimitMiB: 512,
    //   logging: ecs.LogDrivers.awsLogs({
    //     streamPrefix: 'nats-bridge',
    //     logRetention: logs.RetentionDays.ONE_WEEK,
    //   }),
    //   environment: {
    //     RUST_LOG: 'nats_bridge=info',
    //     NATS_URL: 'nats://nats-cluster:4222',
    //     EVENTS_TABLE: eventsTable.tableName,
    //   },
    //   secrets: {
    //     NATS_USER: ecs.Secret.fromSecretsManager(natsCredentials, 'user'),
    //     NATS_PASSWORD: ecs.Secret.fromSecretsManager(natsCredentials, 'password'),
    //   },
    // });

    // const natsBridgeService = new ecs.FargateService(this, 'NATSBridgeService', {
    //   cluster: this.cluster,
    //   taskDefinition: natsBridgeTaskDef,
    //   desiredCount: 1, // Single instance to avoid duplicate processing
    //   serviceName: 'nats-bridge',
    //   assignPublicIp: false,
    // });

    // ===========================================
    // ALB Target Groups and Routing
    // ===========================================
    
    // LLM Proxy Target Group
    const llmProxyTargetGroup = new elbv2.ApplicationTargetGroup(this, 'LLMProxyTarget', {
      targetGroupName: 'mandarin-garden-llm-proxy',
      vpc,
      port: 3000,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targetType: elbv2.TargetType.IP,
      healthCheck: {
        path: '/health',
        healthyHttpCodes: '200',
        interval: cdk.Duration.seconds(30),
        timeout: cdk.Duration.seconds(5),
        healthyThresholdCount: 2,
        unhealthyThresholdCount: 3,
      },
    });

    llmProxyService.attachToApplicationTargetGroup(llmProxyTargetGroup);

    // API routing
    httpsListener.addTargetGroups('LLMProxyRoute', {
      targetGroups: [llmProxyTargetGroup],
      conditions: [
        elbv2.ListenerCondition.hostHeaders([`api.${domainName}`]),
      ],
      priority: 1,
    });

    // NATS Target Group (for WebSocket/TCP connections)
    const natsTargetGroup = new elbv2.ApplicationTargetGroup(this, 'NATSTarget', {
      targetGroupName: 'mandarin-garden-nats',
      vpc,
      port: 4222,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targetType: elbv2.TargetType.IP,
      healthCheck: {
        path: '/',
        port: '8222', // Use HTTP monitoring port
        healthyHttpCodes: '200',
        interval: cdk.Duration.seconds(30),
        timeout: cdk.Duration.seconds(5),
        healthyThresholdCount: 2,
        unhealthyThresholdCount: 3,
      },
    });

    natsService.attachToApplicationTargetGroup(natsTargetGroup);

    // NATS routing
    httpsListener.addTargetGroups('NATSRoute', {
      targetGroups: [natsTargetGroup],
      conditions: [
        elbv2.ListenerCondition.hostHeaders([`nats.${domainName}`]),
      ],
      priority: 2,
    });

    // ===========================================
    // IAM Permissions
    // ===========================================
    
    // Grant DynamoDB permissions
    usersTable.grantReadWriteData(llmProxyTaskDef.taskRole);
    usageTable.grantReadWriteData(llmProxyTaskDef.taskRole);
    // eventsTable.grantReadWriteData(natsBridgeTaskDef.taskRole); // NATS Bridge commented out

    // Grant secrets access
    claudeApiKey.grantRead(llmProxyTaskDef.taskRole);
    openaiApiKey.grantRead(llmProxyTaskDef.taskRole);
    jwtSecret.grantRead(llmProxyTaskDef.taskRole);
    natsCredentials.grantRead(natsTaskDef.taskRole);
    // natsCredentials.grantRead(natsBridgeTaskDef.taskRole); // NATS Bridge commented out

    // ===========================================
    // Route53 DNS Configuration
    // ===========================================
    
    // Hosted zone must be provided from the certificate stack
    if (!hostedZone) {
      throw new Error('Hosted zone must be provided. Deploy MandarinGardenCertificateStack first.');
    }

    // API subdomain
    new route53.ARecord(this, 'ApiRecord', {
      recordName: `api.${domainName}`,
      zone: hostedZone,
      target: route53.RecordTarget.fromAlias(
        new route53_targets.LoadBalancerTarget(this.alb)
      ),
    });

    // NATS subdomain
    new route53.ARecord(this, 'NatsRecord', {
      recordName: `nats.${domainName}`,
      zone: hostedZone,
      target: route53.RecordTarget.fromAlias(
        new route53_targets.LoadBalancerTarget(this.alb)
      ),
    });

    // ===========================================
    // Outputs
    // ===========================================
    
    new cdk.CfnOutput(this, 'ALBDNSName', {
      value: this.alb.loadBalancerDnsName,
      description: 'ALB DNS Name',
    });

    new cdk.CfnOutput(this, 'APIEndpoint', {
      value: `https://api.${domainName}`,
      description: 'API Endpoint URL',
    });

    new cdk.CfnOutput(this, 'NATSEndpoint', {
      value: `nats://nats.${domainName}:4222`,
      description: 'NATS Connection URL',
    });

    new cdk.CfnOutput(this, 'UserPoolId', {
      value: this.userPool.userPoolId,
      description: 'Cognito User Pool ID',
    });

    new cdk.CfnOutput(this, 'UserPoolClientId', {
      value: userPoolClient.userPoolClientId,
      description: 'Cognito User Pool Client ID',
    });

    new cdk.CfnOutput(this, 'ClusterName', {
      value: this.cluster.clusterName,
      description: 'ECS Cluster Name',
    });
  }
}
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaiwanGardenBackendStack = void 0;
const cdk = require("aws-cdk-lib");
const ec2 = require("aws-cdk-lib/aws-ec2");
const ecs = require("aws-cdk-lib/aws-ecs");
const elbv2 = require("aws-cdk-lib/aws-elasticloadbalancingv2");
const dynamodb = require("aws-cdk-lib/aws-dynamodb");
const cognito = require("aws-cdk-lib/aws-cognito");
const secretsmanager = require("aws-cdk-lib/aws-secretsmanager");
const route53 = require("aws-cdk-lib/aws-route53");
const route53_targets = require("aws-cdk-lib/aws-route53-targets");
const logs = require("aws-cdk-lib/aws-logs");
const ecr_assets = require("aws-cdk-lib/aws-ecr-assets");
class TaiwanGardenBackendStack extends cdk.Stack {
    constructor(scope, id, props) {
        super(scope, id, props);
        const { domainName, certificate, hostedZone, notificationEmail } = props;
        // ===========================================
        // VPC Configuration
        // ===========================================
        const vpc = new ec2.Vpc(this, 'BackendVPC', {
            vpcName: 'taiwan-garden-vpc',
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
            clusterName: 'taiwan-garden-cluster',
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
            userPoolName: 'taiwan-garden-users',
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
            userPoolClientName: 'taiwan-garden-client',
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
        const claudeApiKey = secretsmanager.Secret.fromSecretNameV2(this, 'ClaudeApiKey', 'taiwan-garden/claude-api-key');
        const openaiApiKey = secretsmanager.Secret.fromSecretNameV2(this, 'OpenAIApiKey', 'taiwan-garden/openai-api-key');
        const jwtSecret = secretsmanager.Secret.fromSecretNameV2(this, 'JWTSecret', 'taiwan-garden/jwt-secret');
        const natsCredentials = secretsmanager.Secret.fromSecretNameV2(this, 'NATSCredentials', 'taiwan-garden/nats-credentials');
        // ===========================================
        // Application Load Balancer
        // ===========================================
        this.alb = new elbv2.ApplicationLoadBalancer(this, 'BackendALB', {
            loadBalancerName: 'taiwan-garden-alb',
            vpc,
            internetFacing: true,
        });
        // Certificate must be provided from the certificate stack
        if (!certificate) {
            throw new Error('Certificate must be provided. Deploy TaiwanGardenCertificateStack first.');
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
            family: 'taiwan-garden-nats',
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
            family: 'taiwan-garden-llm-proxy',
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
        //   family: 'taiwan-garden-nats-bridge',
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
            targetGroupName: 'taiwan-garden-llm-proxy',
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
            targetGroupName: 'taiwan-garden-nats',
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
            throw new Error('Hosted zone must be provided. Deploy TaiwanGardenCertificateStack first.');
        }
        // API subdomain
        new route53.ARecord(this, 'ApiRecord', {
            recordName: `api.${domainName}`,
            zone: hostedZone,
            target: route53.RecordTarget.fromAlias(new route53_targets.LoadBalancerTarget(this.alb)),
        });
        // NATS subdomain
        new route53.ARecord(this, 'NatsRecord', {
            recordName: `nats.${domainName}`,
            zone: hostedZone,
            target: route53.RecordTarget.fromAlias(new route53_targets.LoadBalancerTarget(this.alb)),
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
exports.TaiwanGardenBackendStack = TaiwanGardenBackendStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYmFja2VuZC1zdGFjay5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImJhY2tlbmQtc3RhY2sudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBQUEsbUNBQW1DO0FBQ25DLDJDQUEyQztBQUMzQywyQ0FBMkM7QUFFM0MsZ0VBQWdFO0FBQ2hFLHFEQUFxRDtBQUNyRCxtREFBbUQ7QUFDbkQsaUVBQWlFO0FBQ2pFLG1EQUFtRDtBQUNuRCxtRUFBbUU7QUFFbkUsNkNBQTZDO0FBRzdDLHlEQUF5RDtBQVV6RCxNQUFhLHdCQUF5QixTQUFRLEdBQUcsQ0FBQyxLQUFLO0lBS3JELFlBQVksS0FBZ0IsRUFBRSxFQUFVLEVBQUUsS0FBd0I7UUFDaEUsS0FBSyxDQUFDLEtBQUssRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7UUFFeEIsTUFBTSxFQUFFLFVBQVUsRUFBRSxXQUFXLEVBQUUsVUFBVSxFQUFFLGlCQUFpQixFQUFFLEdBQUcsS0FBSyxDQUFDO1FBRXpFLDhDQUE4QztRQUM5QyxvQkFBb0I7UUFDcEIsOENBQThDO1FBQzlDLE1BQU0sR0FBRyxHQUFHLElBQUksR0FBRyxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUUsWUFBWSxFQUFFO1lBQzFDLE9BQU8sRUFBRSxtQkFBbUI7WUFDNUIsTUFBTSxFQUFFLENBQUM7WUFDVCxXQUFXLEVBQUUsQ0FBQyxFQUFFLGdDQUFnQztZQUNoRCxtQkFBbUIsRUFBRTtnQkFDbkI7b0JBQ0UsSUFBSSxFQUFFLFFBQVE7b0JBQ2QsVUFBVSxFQUFFLEdBQUcsQ0FBQyxVQUFVLENBQUMsTUFBTTtvQkFDakMsUUFBUSxFQUFFLEVBQUU7aUJBQ2I7Z0JBQ0Q7b0JBQ0UsSUFBSSxFQUFFLFNBQVM7b0JBQ2YsVUFBVSxFQUFFLEdBQUcsQ0FBQyxVQUFVLENBQUMsbUJBQW1CO29CQUM5QyxRQUFRLEVBQUUsRUFBRTtpQkFDYjthQUNGO1NBQ0YsQ0FBQyxDQUFDO1FBRUgsOENBQThDO1FBQzlDLGNBQWM7UUFDZCw4Q0FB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O1lBQ3BDLEtBQUssRUFBRSxJQUFJLENBQUMsUUFBUSxDQUFDLFVBQVU7WUFDL0IsV0FBVyxFQUFFLHNCQUFzQjtTQUNwQyxDQUFDLENBQUM7UUFFSCxJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLGtCQUFrQixFQUFFO1lBQzFDLEtBQUssRUFBRSxjQUFjLENBQUMsZ0JBQWdCO1lBQ3RDLFdBQVcsRUFBRSw2QkFBNkI7U0FDM0MsQ0FBQyxDQUFDO1FBRUgsSUFBSSxHQUFHLENBQUMsU0FBUyxDQUFDLElBQUksRUFBRSxhQUFhLEVBQUU7WUFDckMsS0FBSyxFQUFFLElBQUksQ0FBQyxPQUFPLENBQUMsV0FBVztZQUMvQixXQUFXLEVBQUUsa0JBQWtCO1NBQ2hDLENBQUMsQ0FBQztJQUNMLENBQUM7Q0FDRjtBQWhoQkQsNERBZ2hCQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCAqIGFzIGNkayBmcm9tICdhd3MtY2RrLWxpYic7XG5pbXBvcnQgKiBhcyBlYzIgZnJvbSAnYXdzLWNkay1saWIvYXdzLWVjMic7XG5pbXBvcnQgKiBhcyBlY3MgZnJvbSAnYXdzLWNkay1saWIvYXdzLWVjcyc7XG5pbXBvcnQgKiBhcyBlY3NfcGF0dGVybnMgZnJvbSAnYXdzLWNkay1saWIvYXdzLWVjcy1wYXR0ZXJucyc7XG5pbXBvcnQgKiBhcyBlbGJ2MiBmcm9tICdhd3MtY2RrLWxpYi9hd3MtZWxhc3RpY2xvYWRiYWxhbmNpbmd2Mic7XG5pbXBvcnQgKiBhcyBkeW5hbW9kYiBmcm9tICdhd3MtY2RrLWxpYi9hd3MtZHluYW1vZGInO1xuaW1wb3J0ICogYXMgY29nbml0byBmcm9tICdhd3MtY2RrLWxpYi9hd3MtY29nbml0byc7XG5pbXBvcnQgKiBhcyBzZWNyZXRzbWFuYWdlciBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc2VjcmV0c21hbmFnZXInO1xuaW1wb3J0ICogYXMgcm91dGU1MyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtcm91dGU1Myc7XG5pbXBvcnQgKiBhcyByb3V0ZTUzX3RhcmdldHMgZnJvbSAnYXdzLWNkay1saWIvYXdzLXJvdXRlNTMtdGFyZ2V0cyc7XG5pbXBvcnQgKiBhcyBhY20gZnJvbSAnYXdzLWNkay1saWIvYXdzLWNlcnRpZmljYXRlbWFuYWdlcic7XG5pbXBvcnQgKiBhcyBsb2dzIGZyb20gJ2F3cy1jZGstbGliL2F3cy1sb2dzJztcbmltcG9ydCAqIGFzIGlhbSBmcm9tICdhd3MtY2RrLWxpYi9hd3MtaWFtJztcbmltcG9ydCAqIGFzIGVjciBmcm9tICdhd3MtY2RrLWxpYi9hd3MtZWNyJztcbmltcG9ydCAqIGFzIGVjcl9hc3NldHMgZnJvbSAnYXdzLWNkay1saWIvYXdzLWVjci1hc3NldHMnO1xuaW1wb3J0IHsgQ29uc3RydWN0IH0gZnJvbSAnY29uc3RydWN0cyc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgQmFja2VuZFN0YWNrUHJvcHMgZXh0ZW5kcyBjZGsuU3RhY2tQcm9wcyB7XG4gIGRvbWFpbk5hbWU6IHN0cmluZztcbiAgY2VydGlmaWNhdGU/OiBhY20uSUNlcnRpZmljYXRlO1xuICBob3N0ZWRab25lPzogcm91dGU1My5JSG9zdGVkWm9uZTtcbiAgbm90aWZpY2F0aW9uRW1haWw/OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBjbGFzcyBUYWl3YW5HYXJkZW5CYWNrZW5kU3RhY2sgZXh0ZW5kcyBjZGsuU3RhY2sge1xuICBwdWJsaWMgcmVhZG9ubHkgYWxiOiBlbGJ2Mi5BcHBsaWNhdGlvbkxvYWRCYWxhbmNlcjtcbiAgcHVibGljIHJlYWRvbmx5IGNsdXN0ZXI6IGVjcy5DbHVzdGVyO1xuICBwdWJsaWMgcmVhZG9ubHkgdXNlclBvb2w6IGNvZ25pdG8uVXNlclBvb2w7XG4gIFxuICBjb25zdHJ1Y3RvcihzY29wZTogQ29uc3RydWN0LCBpZDogc3RyaW5nLCBwcm9wczogQmFja2VuZFN0YWNrUHJvcHMpIHtcbiAgICBzdXBlcihzY29wZSwgaWQsIHByb3BzKTtcblxuICAgIGNvbnN0IHsgZG9tYWluTmFtZSwgY2VydGlmaWNhdGUsIGhvc3RlZFpvbmUsIG5vdGlmaWNhdGlvbkVtYWlsIH0gPSBwcm9wcztcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBWUEMgQ29uZmlndXJhdGlvblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICBjb25zdCB2cGMgPSBuZXcgZWMyLlZwYyh0aGlzLCAnQmFja2VuZFZQQycsIHtcbiAgICAgIHZwY05hbWU6ICd0YWl3YW4tZ2FyZGVuLXZwYycsXG4gICAgICBtYXhBenM6IDIsXG4gICAgICBuYXRHYXRld2F5czogMSwgLy8gQ29zdCBvcHRpbWl6YXRpb246IHNpbmdsZSBOQVRcbiAgICAgIHN1Ym5ldENvbmZpZ3VyYXRpb246IFtcbiAgICAgICAge1xuICAgICAgICAgIG5hbWU6ICdQdWJsaWMnLFxuICAgICAgICAgIHN1Ym5ldFR5cGU6IGVjMi5TdWJuZXRUeXBlLlBVQkxJQyxcbiAgICAgICAgICBjaWRyTWFzazogMjQsXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBuYW1lOiAnUHJpdmF0ZScsXG4gICAgICAgICAgc3VibmV0VHlwZTogZWMyLlN1Ym5ldFR5cGUuUFJJVkFURV9XSVRIX0VHUkVTUyxcbiAgICAgICAgICBjaWRyTWFzazogMjQsXG4gICAgICAgIH0sXG4gICAgICBdLFxuICAgIH0pO1xuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIEVDUyBDbHVzdGVyXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIHRoaXMuY2x1c3RlciA9IG5ldyBlY3MuQ2x1c3Rlcih0aGlzLCAnQmFja2VuZENsdXN0ZXInLCB7XG4gICAgICBjbHVzdGVyTmFtZTogJ3RhaXdhbi1nYXJkZW4tY2x1c3RlcicsXG4gICAgICB2cGMsXG4gICAgICBjb250YWluZXJJbnNpZ2h0czogdHJ1ZSxcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBEeW5hbW9EQiBUYWJsZXNcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgY29uc3QgdXNlcnNUYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnVXNlcnNUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZTogJ1RhaXdhbk1hbmRhcmluVXNlcnMnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7IG5hbWU6ICdQSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgICBzb3J0S2V5OiB7IG5hbWU6ICdTSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgICBiaWxsaW5nTW9kZTogZHluYW1vZGIuQmlsbGluZ01vZGUuUEFZX1BFUl9SRVFVRVNULFxuICAgICAgc3RyZWFtOiBkeW5hbW9kYi5TdHJlYW1WaWV3VHlwZS5ORVdfQU5EX09MRF9JTUFHRVMsXG4gICAgICBwb2ludEluVGltZVJlY292ZXJ5OiB0cnVlLFxuICAgICAgcmVtb3ZhbFBvbGljeTogY2RrLlJlbW92YWxQb2xpY3kuUkVUQUlOLFxuICAgIH0pO1xuXG4gICAgdXNlcnNUYWJsZS5hZGRHbG9iYWxTZWNvbmRhcnlJbmRleCh7XG4gICAgICBpbmRleE5hbWU6ICdHU0kxJyxcbiAgICAgIHBhcnRpdGlvbktleTogeyBuYW1lOiAnR1NJMVBLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIHNvcnRLZXk6IHsgbmFtZTogJ0dTSTFTSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgfSk7XG5cbiAgICBjb25zdCBldmVudHNUYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnRXZlbnRzVGFibGUnLCB7XG4gICAgICB0YWJsZU5hbWU6ICdUYWl3YW5NYW5kYXJpbkV2ZW50cycsXG4gICAgICBwYXJ0aXRpb25LZXk6IHsgbmFtZTogJ1BLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIHNvcnRLZXk6IHsgbmFtZTogJ1NLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIGJpbGxpbmdNb2RlOiBkeW5hbW9kYi5CaWxsaW5nTW9kZS5QQVlfUEVSX1JFUVVFU1QsXG4gICAgICB0aW1lVG9MaXZlQXR0cmlidXRlOiAndHRsJyxcbiAgICAgIHJlbW92YWxQb2xpY3k6IGNkay5SZW1vdmFsUG9saWN5LlJFVEFJTixcbiAgICB9KTtcblxuICAgIGV2ZW50c1RhYmxlLmFkZEdsb2JhbFNlY29uZGFyeUluZGV4KHtcbiAgICAgIGluZGV4TmFtZTogJ0dTSTEnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7IG5hbWU6ICdHU0kxUEsnLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgc29ydEtleTogeyBuYW1lOiAnR1NJMVNLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICB9KTtcblxuICAgIGNvbnN0IHVzYWdlVGFibGUgPSBuZXcgZHluYW1vZGIuVGFibGUodGhpcywgJ1VzYWdlVGFibGUnLCB7XG4gICAgICB0YWJsZU5hbWU6ICdUYWl3YW5NYW5kYXJpblVzYWdlJyxcbiAgICAgIHBhcnRpdGlvbktleTogeyBuYW1lOiAnUEsnLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgc29ydEtleTogeyBuYW1lOiAnU0snLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgYmlsbGluZ01vZGU6IGR5bmFtb2RiLkJpbGxpbmdNb2RlLlBBWV9QRVJfUkVRVUVTVCxcbiAgICAgIHJlbW92YWxQb2xpY3k6IGNkay5SZW1vdmFsUG9saWN5LlJFVEFJTixcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBPYnNlcnZlciBTeXN0ZW0gVGFibGVzXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIGNvbnN0IGludml0YXRpb25zVGFibGUgPSBuZXcgZHluYW1vZGIuVGFibGUodGhpcywgJ0ludml0YXRpb25zVGFibGUnLCB7XG4gICAgICB0YWJsZU5hbWU6ICdUYWl3YW5NYW5kYXJpbkludml0YXRpb25zJyxcbiAgICAgIHBhcnRpdGlvbktleTogeyBuYW1lOiAnUEsnLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgc29ydEtleTogeyBuYW1lOiAnU0snLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgYmlsbGluZ01vZGU6IGR5bmFtb2RiLkJpbGxpbmdNb2RlLlBBWV9QRVJfUkVRVUVTVCxcbiAgICAgIHN0cmVhbTogZHluYW1vZGIuU3RyZWFtVmlld1R5cGUuTkVXX0FORF9PTERfSU1BR0VTLFxuICAgICAgdGltZVRvTGl2ZUF0dHJpYnV0ZTogJ2V4cGlyZXNfYXQnLFxuICAgICAgcmVtb3ZhbFBvbGljeTogY2RrLlJlbW92YWxQb2xpY3kuUkVUQUlOLFxuICAgIH0pO1xuXG4gICAgaW52aXRhdGlvbnNUYWJsZS5hZGRHbG9iYWxTZWNvbmRhcnlJbmRleCh7XG4gICAgICBpbmRleE5hbWU6ICdHU0kxJyxcbiAgICAgIHBhcnRpdGlvbktleTogeyBuYW1lOiAnR1NJMVBLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIHNvcnRLZXk6IHsgbmFtZTogJ0dTSTFTSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgfSk7XG5cbiAgICBpbnZpdGF0aW9uc1RhYmxlLmFkZEdsb2JhbFNlY29uZGFyeUluZGV4KHtcbiAgICAgIGluZGV4TmFtZTogJ0dTSTInLFxuICAgICAgcGFydGl0aW9uS2V5OiB7IG5hbWU6ICdHU0kyUEsnLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgc29ydEtleTogeyBuYW1lOiAnR1NJMlNLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICB9KTtcblxuICAgIGNvbnN0IGNvbnRyaWJ1dGlvbnNUYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnQ29udHJpYnV0aW9uc1RhYmxlJywge1xuICAgICAgdGFibGVOYW1lOiAnVGFpd2FuTWFuZGFyaW5Db250cmlidXRpb25zJyxcbiAgICAgIHBhcnRpdGlvbktleTogeyBuYW1lOiAnUEsnLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgc29ydEtleTogeyBuYW1lOiAnU0snLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgYmlsbGluZ01vZGU6IGR5bmFtb2RiLkJpbGxpbmdNb2RlLlBBWV9QRVJfUkVRVUVTVCxcbiAgICAgIHN0cmVhbTogZHluYW1vZGIuU3RyZWFtVmlld1R5cGUuTkVXX0FORF9PTERfSU1BR0VTLFxuICAgICAgcmVtb3ZhbFBvbGljeTogY2RrLlJlbW92YWxQb2xpY3kuUkVUQUlOLFxuICAgIH0pO1xuXG4gICAgY29udHJpYnV0aW9uc1RhYmxlLmFkZEdsb2JhbFNlY29uZGFyeUluZGV4KHtcbiAgICAgIGluZGV4TmFtZTogJ0dTSTEnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7IG5hbWU6ICdHU0kxUEsnLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgc29ydEtleTogeyBuYW1lOiAnR1NJMVNLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICB9KTtcblxuICAgIGNvbnRyaWJ1dGlvbnNUYWJsZS5hZGRHbG9iYWxTZWNvbmRhcnlJbmRleCh7XG4gICAgICBpbmRleE5hbWU6ICdHU0kyJyxcbiAgICAgIHBhcnRpdGlvbktleTogeyBuYW1lOiAnR1NJMlBLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIHNvcnRLZXk6IHsgbmFtZTogJ0dTSTJTSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgfSk7XG5cbiAgICBjb25zdCBvYnNlcnZlclNlc3Npb25zVGFibGUgPSBuZXcgZHluYW1vZGIuVGFibGUodGhpcywgJ09ic2VydmVyU2Vzc2lvbnNUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZTogJ1RhaXdhbk1hbmRhcmluT2JzZXJ2ZXJTZXNzaW9ucycsXG4gICAgICBwYXJ0aXRpb25LZXk6IHsgbmFtZTogJ1BLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIHNvcnRLZXk6IHsgbmFtZTogJ1NLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIGJpbGxpbmdNb2RlOiBkeW5hbW9kYi5CaWxsaW5nTW9kZS5QQVlfUEVSX1JFUVVFU1QsXG4gICAgICB0aW1lVG9MaXZlQXR0cmlidXRlOiAnZXhwaXJlc19hdCcsXG4gICAgICByZW1vdmFsUG9saWN5OiBjZGsuUmVtb3ZhbFBvbGljeS5SRVRBSU4sXG4gICAgfSk7XG5cbiAgICBvYnNlcnZlclNlc3Npb25zVGFibGUuYWRkR2xvYmFsU2Vjb25kYXJ5SW5kZXgoe1xuICAgICAgaW5kZXhOYW1lOiAnR1NJMScsXG4gICAgICBwYXJ0aXRpb25LZXk6IHsgbmFtZTogJ0dTSTFQSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgICBzb3J0S2V5OiB7IG5hbWU6ICdHU0kxU0snLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgIH0pO1xuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIENvZ25pdG8gVXNlciBQb29sXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIHRoaXMudXNlclBvb2wgPSBuZXcgY29nbml0by5Vc2VyUG9vbCh0aGlzLCAnVXNlclBvb2wnLCB7XG4gICAgICB1c2VyUG9vbE5hbWU6ICd0YWl3YW4tZ2FyZGVuLXVzZXJzJyxcbiAgICAgIHNlbGZTaWduVXBFbmFibGVkOiB0cnVlLFxuICAgICAgc2lnbkluQWxpYXNlczoge1xuICAgICAgICBlbWFpbDogdHJ1ZSxcbiAgICAgICAgdXNlcm5hbWU6IGZhbHNlLFxuICAgICAgfSxcbiAgICAgIGF1dG9WZXJpZnk6IHtcbiAgICAgICAgZW1haWw6IHRydWUsXG4gICAgICB9LFxuICAgICAgc3RhbmRhcmRBdHRyaWJ1dGVzOiB7XG4gICAgICAgIGVtYWlsOiB7XG4gICAgICAgICAgcmVxdWlyZWQ6IHRydWUsXG4gICAgICAgICAgbXV0YWJsZTogdHJ1ZSxcbiAgICAgICAgfSxcbiAgICAgIH0sXG4gICAgICBjdXN0b21BdHRyaWJ1dGVzOiB7XG4gICAgICAgIHN1YnNjcmlwdGlvbl90aWVyOiBuZXcgY29nbml0by5TdHJpbmdBdHRyaWJ1dGUoeyBtdXRhYmxlOiB0cnVlIH0pLFxuICAgICAgICBzb3VyY2VfbGFuZ3VhZ2VzOiBuZXcgY29nbml0by5TdHJpbmdBdHRyaWJ1dGUoeyBtdXRhYmxlOiB0cnVlIH0pLFxuICAgICAgfSxcbiAgICAgIHBhc3N3b3JkUG9saWN5OiB7XG4gICAgICAgIG1pbkxlbmd0aDogOCxcbiAgICAgICAgcmVxdWlyZUxvd2VyY2FzZTogdHJ1ZSxcbiAgICAgICAgcmVxdWlyZVVwcGVyY2FzZTogdHJ1ZSxcbiAgICAgICAgcmVxdWlyZURpZ2l0czogdHJ1ZSxcbiAgICAgICAgcmVxdWlyZVN5bWJvbHM6IHRydWUsXG4gICAgICB9LFxuICAgICAgYWNjb3VudFJlY292ZXJ5OiBjb2duaXRvLkFjY291bnRSZWNvdmVyeS5FTUFJTF9PTkxZLFxuICAgICAgcmVtb3ZhbFBvbGljeTogY2RrLlJlbW92YWxQb2xpY3kuUkVUQUlOLFxuICAgIH0pO1xuXG4gICAgY29uc3QgdXNlclBvb2xDbGllbnQgPSBuZXcgY29nbml0by5Vc2VyUG9vbENsaWVudCh0aGlzLCAnVXNlclBvb2xDbGllbnQnLCB7XG4gICAgICB1c2VyUG9vbDogdGhpcy51c2VyUG9vbCxcbiAgICAgIHVzZXJQb29sQ2xpZW50TmFtZTogJ3RhaXdhbi1nYXJkZW4tY2xpZW50JyxcbiAgICAgIGF1dGhGbG93czoge1xuICAgICAgICB1c2VyUGFzc3dvcmQ6IHRydWUsXG4gICAgICAgIHVzZXJTcnA6IHRydWUsXG4gICAgICB9LFxuICAgICAgZ2VuZXJhdGVTZWNyZXQ6IHRydWUsXG4gICAgICByZWZyZXNoVG9rZW5WYWxpZGl0eTogY2RrLkR1cmF0aW9uLmRheXMoMzApLFxuICAgICAgYWNjZXNzVG9rZW5WYWxpZGl0eTogY2RrLkR1cmF0aW9uLmhvdXJzKDI0KSxcbiAgICAgIGlkVG9rZW5WYWxpZGl0eTogY2RrLkR1cmF0aW9uLmhvdXJzKDI0KSxcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBTZWNyZXRzIChSZWZlcmVuY2UgZXhpc3Rpbmcgc2VjcmV0cylcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgY29uc3QgY2xhdWRlQXBpS2V5ID0gc2VjcmV0c21hbmFnZXIuU2VjcmV0LmZyb21TZWNyZXROYW1lVjIoXG4gICAgICB0aGlzLFxuICAgICAgJ0NsYXVkZUFwaUtleScsXG4gICAgICAndGFpd2FuLWdhcmRlbi9jbGF1ZGUtYXBpLWtleSdcbiAgICApO1xuXG4gICAgY29uc3Qgb3BlbmFpQXBpS2V5ID0gc2VjcmV0c21hbmFnZXIuU2VjcmV0LmZyb21TZWNyZXROYW1lVjIoXG4gICAgICB0aGlzLFxuICAgICAgJ09wZW5BSUFwaUtleScsXG4gICAgICAndGFpd2FuLWdhcmRlbi9vcGVuYWktYXBpLWtleSdcbiAgICApO1xuXG4gICAgY29uc3Qgand0U2VjcmV0ID0gc2VjcmV0c21hbmFnZXIuU2VjcmV0LmZyb21TZWNyZXROYW1lVjIoXG4gICAgICB0aGlzLFxuICAgICAgJ0pXVFNlY3JldCcsXG4gICAgICAndGFpd2FuLWdhcmRlbi9qd3Qtc2VjcmV0J1xuICAgICk7XG5cbiAgICBjb25zdCBuYXRzQ3JlZGVudGlhbHMgPSBzZWNyZXRzbWFuYWdlci5TZWNyZXQuZnJvbVNlY3JldE5hbWVWMihcbiAgICAgIHRoaXMsXG4gICAgICAnTkFUU0NyZWRlbnRpYWxzJyxcbiAgICAgICd0YWl3YW4tZ2FyZGVuL25hdHMtY3JlZGVudGlhbHMnXG4gICAgKTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBBcHBsaWNhdGlvbiBMb2FkIEJhbGFuY2VyXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIHRoaXMuYWxiID0gbmV3IGVsYnYyLkFwcGxpY2F0aW9uTG9hZEJhbGFuY2VyKHRoaXMsICdCYWNrZW5kQUxCJywge1xuICAgICAgbG9hZEJhbGFuY2VyTmFtZTogJ3RhaXdhbi1nYXJkZW4tYWxiJyxcbiAgICAgIHZwYyxcbiAgICAgIGludGVybmV0RmFjaW5nOiB0cnVlLFxuICAgIH0pO1xuXG4gICAgLy8gQ2VydGlmaWNhdGUgbXVzdCBiZSBwcm92aWRlZCBmcm9tIHRoZSBjZXJ0aWZpY2F0ZSBzdGFja1xuICAgIGlmICghY2VydGlmaWNhdGUpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignQ2VydGlmaWNhdGUgbXVzdCBiZSBwcm92aWRlZC4gRGVwbG95IFRhaXdhbkdhcmRlbkNlcnRpZmljYXRlU3RhY2sgZmlyc3QuJyk7XG4gICAgfVxuXG4gICAgLy8gSFRUUFMgTGlzdGVuZXJcbiAgICBjb25zdCBodHRwc0xpc3RlbmVyID0gdGhpcy5hbGIuYWRkTGlzdGVuZXIoJ0h0dHBzTGlzdGVuZXInLCB7XG4gICAgICBwb3J0OiA0NDMsXG4gICAgICBjZXJ0aWZpY2F0ZXM6IFtjZXJ0aWZpY2F0ZV0sXG4gICAgICBkZWZhdWx0QWN0aW9uOiBlbGJ2Mi5MaXN0ZW5lckFjdGlvbi5maXhlZFJlc3BvbnNlKDQwNCwge1xuICAgICAgICBjb250ZW50VHlwZTogJ3RleHQvcGxhaW4nLFxuICAgICAgICBtZXNzYWdlQm9keTogJ05vdCBGb3VuZCcsXG4gICAgICB9KSxcbiAgICB9KTtcblxuICAgIC8vIEhUVFAgTGlzdGVuZXIgKHJlZGlyZWN0IHRvIEhUVFBTKVxuICAgIHRoaXMuYWxiLmFkZExpc3RlbmVyKCdIdHRwTGlzdGVuZXInLCB7XG4gICAgICBwb3J0OiA4MCxcbiAgICAgIGRlZmF1bHRBY3Rpb246IGVsYnYyLkxpc3RlbmVyQWN0aW9uLnJlZGlyZWN0KHtcbiAgICAgICAgcG9ydDogJzQ0MycsXG4gICAgICAgIHByb3RvY29sOiAnSFRUUFMnLFxuICAgICAgICBwZXJtYW5lbnQ6IHRydWUsXG4gICAgICB9KSxcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBOQVRTIENsdXN0ZXIgU2VydmljZSAoMyBub2RlcylcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgY29uc3QgbmF0c1Rhc2tEZWYgPSBuZXcgZWNzLkZhcmdhdGVUYXNrRGVmaW5pdGlvbih0aGlzLCAnTkFUU1Rhc2tEZWYnLCB7XG4gICAgICBmYW1pbHk6ICd0YWl3YW4tZ2FyZGVuLW5hdHMnLFxuICAgICAgbWVtb3J5TGltaXRNaUI6IDIwNDgsXG4gICAgICBjcHU6IDEwMjQsXG4gICAgfSk7XG5cbiAgICBjb25zdCBuYXRzQ29udGFpbmVyID0gbmF0c1Rhc2tEZWYuYWRkQ29udGFpbmVyKCduYXRzJywge1xuICAgICAgaW1hZ2U6IGVjcy5Db250YWluZXJJbWFnZS5mcm9tUmVnaXN0cnkoJ25hdHM6Mi4xMC1hbHBpbmUnKSxcbiAgICAgIG1lbW9yeUxpbWl0TWlCOiAyMDQ4LFxuICAgICAgbG9nZ2luZzogZWNzLkxvZ0RyaXZlcnMuYXdzTG9ncyh7XG4gICAgICAgIHN0cmVhbVByZWZpeDogJ25hdHMnLFxuICAgICAgICBsb2dSZXRlbnRpb246IGxvZ3MuUmV0ZW50aW9uRGF5cy5PTkVfV0VFSyxcbiAgICAgIH0pLFxuICAgICAgZW52aXJvbm1lbnQ6IHtcbiAgICAgICAgTkFUU19DT05GSUc6ICcvZXRjL25hdHMvbmF0cy5jb25mJyxcbiAgICAgIH0sXG4gICAgICBzZWNyZXRzOiB7XG4gICAgICAgIE5BVFNfVVNFUjogZWNzLlNlY3JldC5mcm9tU2VjcmV0c01hbmFnZXIobmF0c0NyZWRlbnRpYWxzLCAndXNlcicpLFxuICAgICAgICBOQVRTX1BBU1NXT1JEOiBlY3MuU2VjcmV0LmZyb21TZWNyZXRzTWFuYWdlcihuYXRzQ3JlZGVudGlhbHMsICdwYXNzd29yZCcpLFxuICAgICAgfSxcbiAgICAgIHBvcnRNYXBwaW5nczogW1xuICAgICAgICB7IGNvbnRhaW5lclBvcnQ6IDQyMjIsIHByb3RvY29sOiBlY3MuUHJvdG9jb2wuVENQIH0sIC8vIENsaWVudFxuICAgICAgICB7IGNvbnRhaW5lclBvcnQ6IDYyMjIsIHByb3RvY29sOiBlY3MuUHJvdG9jb2wuVENQIH0sIC8vIENsdXN0ZXJcbiAgICAgICAgeyBjb250YWluZXJQb3J0OiA4MjIyLCBwcm90b2NvbDogZWNzLlByb3RvY29sLlRDUCB9LCAvLyBIVFRQIG1vbml0b3JpbmdcbiAgICAgICAgeyBjb250YWluZXJQb3J0OiA3NDIyLCBwcm90b2NvbDogZWNzLlByb3RvY29sLlRDUCB9LCAvLyBMZWFmIG5vZGVcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICBjb25zdCBuYXRzU2VydmljZSA9IG5ldyBlY3MuRmFyZ2F0ZVNlcnZpY2UodGhpcywgJ05BVFNTZXJ2aWNlJywge1xuICAgICAgY2x1c3RlcjogdGhpcy5jbHVzdGVyLFxuICAgICAgdGFza0RlZmluaXRpb246IG5hdHNUYXNrRGVmLFxuICAgICAgZGVzaXJlZENvdW50OiAzLCAvLyAzLW5vZGUgY2x1c3RlciBmb3IgSEFcbiAgICAgIHNlcnZpY2VOYW1lOiAnbmF0cy1jbHVzdGVyJyxcbiAgICAgIGFzc2lnblB1YmxpY0lwOiBmYWxzZSxcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBMTE0gUHJveHkgU2VydmljZVxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICBjb25zdCBsbG1Qcm94eVRhc2tEZWYgPSBuZXcgZWNzLkZhcmdhdGVUYXNrRGVmaW5pdGlvbih0aGlzLCAnTExNUHJveHlUYXNrRGVmJywge1xuICAgICAgZmFtaWx5OiAndGFpd2FuLWdhcmRlbi1sbG0tcHJveHknLFxuICAgICAgbWVtb3J5TGltaXRNaUI6IDEwMjQsXG4gICAgICBjcHU6IDUxMixcbiAgICB9KTtcblxuICAgIC8vIEJ1aWxkIERvY2tlciBpbWFnZSBmcm9tIGxvY2FsIHNvdXJjZVxuICAgIGNvbnN0IGxsbVByb3h5SW1hZ2UgPSBuZXcgZWNyX2Fzc2V0cy5Eb2NrZXJJbWFnZUFzc2V0KHRoaXMsICdMTE1Qcm94eUltYWdlJywge1xuICAgICAgZGlyZWN0b3J5OiAnLi4vLi4vYmFja2VuZC9zZXJ2aWNlcy9sbG0tcHJveHknLFxuICAgICAgcGxhdGZvcm06IGVjcl9hc3NldHMuUGxhdGZvcm0uTElOVVhfQU1ENjQsXG4gICAgfSk7XG5cbiAgICBjb25zdCBsbG1Qcm94eUNvbnRhaW5lciA9IGxsbVByb3h5VGFza0RlZi5hZGRDb250YWluZXIoJ2xsbS1wcm94eScsIHtcbiAgICAgIGltYWdlOiBlY3MuQ29udGFpbmVySW1hZ2UuZnJvbURvY2tlckltYWdlQXNzZXQobGxtUHJveHlJbWFnZSksXG4gICAgICBtZW1vcnlMaW1pdE1pQjogMTAyNCxcbiAgICAgIGxvZ2dpbmc6IGVjcy5Mb2dEcml2ZXJzLmF3c0xvZ3Moe1xuICAgICAgICBzdHJlYW1QcmVmaXg6ICdsbG0tcHJveHknLFxuICAgICAgICBsb2dSZXRlbnRpb246IGxvZ3MuUmV0ZW50aW9uRGF5cy5PTkVfV0VFSyxcbiAgICAgIH0pLFxuICAgICAgZW52aXJvbm1lbnQ6IHtcbiAgICAgICAgUlVTVF9MT0c6ICdsbG1fcHJveHk9aW5mbycsXG4gICAgICAgIEVWRU5UU19UQUJMRTogZXZlbnRzVGFibGUudGFibGVOYW1lLFxuICAgICAgICBVU0FHRV9UQUJMRTogdXNhZ2VUYWJsZS50YWJsZU5hbWUsXG4gICAgICB9LFxuICAgICAgc2VjcmV0czoge1xuICAgICAgICBKV1RfU0VDUkVUOiBlY3MuU2VjcmV0LmZyb21TZWNyZXRzTWFuYWdlcihqd3RTZWNyZXQsICdzZWNyZXQnKSxcbiAgICAgICAgQ0xBVURFX0FQSV9LRVk6IGVjcy5TZWNyZXQuZnJvbVNlY3JldHNNYW5hZ2VyKGNsYXVkZUFwaUtleSwgJ2FwaV9rZXknKSxcbiAgICAgICAgT1BFTkFJX0FQSV9LRVk6IGVjcy5TZWNyZXQuZnJvbVNlY3JldHNNYW5hZ2VyKG9wZW5haUFwaUtleSwgJ2FwaV9rZXknKSxcbiAgICAgIH0sXG4gICAgICBwb3J0TWFwcGluZ3M6IFtcbiAgICAgICAgeyBjb250YWluZXJQb3J0OiAzMDAwLCBwcm90b2NvbDogZWNzLlByb3RvY29sLlRDUCB9LFxuICAgICAgXSxcbiAgICB9KTtcblxuICAgIGNvbnN0IGxsbVByb3h5U2VydmljZSA9IG5ldyBlY3MuRmFyZ2F0ZVNlcnZpY2UodGhpcywgJ0xMTVByb3h5U2VydmljZScsIHtcbiAgICAgIGNsdXN0ZXI6IHRoaXMuY2x1c3RlcixcbiAgICAgIHRhc2tEZWZpbml0aW9uOiBsbG1Qcm94eVRhc2tEZWYsXG4gICAgICBkZXNpcmVkQ291bnQ6IDIsIC8vIDIgaW5zdGFuY2VzIGZvciBIQVxuICAgICAgc2VydmljZU5hbWU6ICdsbG0tcHJveHknLFxuICAgICAgYXNzaWduUHVibGljSXA6IGZhbHNlLFxuICAgICAgaGVhbHRoQ2hlY2tHcmFjZVBlcmlvZDogY2RrLkR1cmF0aW9uLnNlY29uZHMoNjApLFxuICAgIH0pO1xuXG4gICAgLy8gQ29uZmlndXJlIGF1dG8tc2NhbGluZ1xuICAgIGNvbnN0IGxsbVByb3h5U2NhbGluZyA9IGxsbVByb3h5U2VydmljZS5hdXRvU2NhbGVUYXNrQ291bnQoe1xuICAgICAgbWluQ2FwYWNpdHk6IDIsXG4gICAgICBtYXhDYXBhY2l0eTogMTAsXG4gICAgfSk7XG5cbiAgICBsbG1Qcm94eVNjYWxpbmcuc2NhbGVPbkNwdVV0aWxpemF0aW9uKCdDcHVTY2FsaW5nJywge1xuICAgICAgdGFyZ2V0VXRpbGl6YXRpb25QZXJjZW50OiA3MCxcbiAgICB9KTtcblxuICAgIGxsbVByb3h5U2NhbGluZy5zY2FsZU9uTWVtb3J5VXRpbGl6YXRpb24oJ01lbW9yeVNjYWxpbmcnLCB7XG4gICAgICB0YXJnZXRVdGlsaXphdGlvblBlcmNlbnQ6IDgwLFxuICAgIH0pO1xuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIE5BVFMtRHluYW1vREIgQnJpZGdlIFNlcnZpY2UgLSBDT01NRU5URUQgT1VUIChzZXJ2aWNlIG5vdCB5ZXQgaW1wbGVtZW50ZWQpXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIGNvbnN0IG5hdHNCcmlkZ2VUYXNrRGVmID0gbmV3IGVjcy5GYXJnYXRlVGFza0RlZmluaXRpb24odGhpcywgJ05BVFNCcmlkZ2VUYXNrRGVmJywge1xuICAgIC8vICAgZmFtaWx5OiAndGFpd2FuLWdhcmRlbi1uYXRzLWJyaWRnZScsXG4gICAgLy8gICBtZW1vcnlMaW1pdE1pQjogNTEyLFxuICAgIC8vICAgY3B1OiAyNTYsXG4gICAgLy8gfSk7XG5cbiAgICAvLyBjb25zdCBuYXRzQnJpZGdlSW1hZ2UgPSBuZXcgZWNyX2Fzc2V0cy5Eb2NrZXJJbWFnZUFzc2V0KHRoaXMsICdOQVRTQnJpZGdlSW1hZ2UnLCB7XG4gICAgLy8gICBkaXJlY3Rvcnk6ICcuLi8uLi9iYWNrZW5kL3NlcnZpY2VzL25hdHMtYnJpZGdlJyxcbiAgICAvLyAgIHBsYXRmb3JtOiBlY3JfYXNzZXRzLlBsYXRmb3JtLkxJTlVYX0FNRDY0LFxuICAgIC8vIH0pO1xuXG4gICAgLy8gY29uc3QgbmF0c0JyaWRnZUNvbnRhaW5lciA9IG5hdHNCcmlkZ2VUYXNrRGVmLmFkZENvbnRhaW5lcignbmF0cy1icmlkZ2UnLCB7XG4gICAgLy8gICBpbWFnZTogZWNzLkNvbnRhaW5lckltYWdlLmZyb21Eb2NrZXJJbWFnZUFzc2V0KG5hdHNCcmlkZ2VJbWFnZSksXG4gICAgLy8gICBtZW1vcnlMaW1pdE1pQjogNTEyLFxuICAgIC8vICAgbG9nZ2luZzogZWNzLkxvZ0RyaXZlcnMuYXdzTG9ncyh7XG4gICAgLy8gICAgIHN0cmVhbVByZWZpeDogJ25hdHMtYnJpZGdlJyxcbiAgICAvLyAgICAgbG9nUmV0ZW50aW9uOiBsb2dzLlJldGVudGlvbkRheXMuT05FX1dFRUssXG4gICAgLy8gICB9KSxcbiAgICAvLyAgIGVudmlyb25tZW50OiB7XG4gICAgLy8gICAgIFJVU1RfTE9HOiAnbmF0c19icmlkZ2U9aW5mbycsXG4gICAgLy8gICAgIE5BVFNfVVJMOiAnbmF0czovL25hdHMtY2x1c3Rlcjo0MjIyJyxcbiAgICAvLyAgICAgRVZFTlRTX1RBQkxFOiBldmVudHNUYWJsZS50YWJsZU5hbWUsXG4gICAgLy8gICB9LFxuICAgIC8vICAgc2VjcmV0czoge1xuICAgIC8vICAgICBOQVRTX1VTRVI6IGVjcy5TZWNyZXQuZnJvbVNlY3JldHNNYW5hZ2VyKG5hdHNDcmVkZW50aWFscywgJ3VzZXInKSxcbiAgICAvLyAgICAgTkFUU19QQVNTV09SRDogZWNzLlNlY3JldC5mcm9tU2VjcmV0c01hbmFnZXIobmF0c0NyZWRlbnRpYWxzLCAncGFzc3dvcmQnKSxcbiAgICAvLyAgIH0sXG4gICAgLy8gfSk7XG5cbiAgICAvLyBjb25zdCBuYXRzQnJpZGdlU2VydmljZSA9IG5ldyBlY3MuRmFyZ2F0ZVNlcnZpY2UodGhpcywgJ05BVFNCcmlkZ2VTZXJ2aWNlJywge1xuICAgIC8vICAgY2x1c3RlcjogdGhpcy5jbHVzdGVyLFxuICAgIC8vICAgdGFza0RlZmluaXRpb246IG5hdHNCcmlkZ2VUYXNrRGVmLFxuICAgIC8vICAgZGVzaXJlZENvdW50OiAxLCAvLyBTaW5nbGUgaW5zdGFuY2UgdG8gYXZvaWQgZHVwbGljYXRlIHByb2Nlc3NpbmdcbiAgICAvLyAgIHNlcnZpY2VOYW1lOiAnbmF0cy1icmlkZ2UnLFxuICAgIC8vICAgYXNzaWduUHVibGljSXA6IGZhbHNlLFxuICAgIC8vIH0pO1xuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIEFMQiBUYXJnZXQgR3JvdXBzIGFuZCBSb3V0aW5nXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIFxuICAgIC8vIExMTSBQcm94eSBUYXJnZXQgR3JvdXBcbiAgICBjb25zdCBsbG1Qcm94eVRhcmdldEdyb3VwID0gbmV3IGVsYnYyLkFwcGxpY2F0aW9uVGFyZ2V0R3JvdXAodGhpcywgJ0xMTVByb3h5VGFyZ2V0Jywge1xuICAgICAgdGFyZ2V0R3JvdXBOYW1lOiAndGFpd2FuLWdhcmRlbi1sbG0tcHJveHknLFxuICAgICAgdnBjLFxuICAgICAgcG9ydDogMzAwMCxcbiAgICAgIHByb3RvY29sOiBlbGJ2Mi5BcHBsaWNhdGlvblByb3RvY29sLkhUVFAsXG4gICAgICB0YXJnZXRUeXBlOiBlbGJ2Mi5UYXJnZXRUeXBlLklQLFxuICAgICAgaGVhbHRoQ2hlY2s6IHtcbiAgICAgICAgcGF0aDogJy9oZWFsdGgnLFxuICAgICAgICBoZWFsdGh5SHR0cENvZGVzOiAnMjAwJyxcbiAgICAgICAgaW50ZXJ2YWw6IGNkay5EdXJhdGlvbi5zZWNvbmRzKDMwKSxcbiAgICAgICAgdGltZW91dDogY2RrLkR1cmF0aW9uLnNlY29uZHMoNSksXG4gICAgICAgIGhlYWx0aHlUaHJlc2hvbGRDb3VudDogMixcbiAgICAgICAgdW5oZWFsdGh5VGhyZXNob2xkQ291bnQ6IDMsXG4gICAgICB9LFxuICAgIH0pO1xuXG4gICAgbGxtUHJveHlTZXJ2aWNlLmF0dGFjaFRvQXBwbGljYXRpb25UYXJnZXRHcm91cChsbG1Qcm94eVRhcmdldEdyb3VwKTtcblxuICAgIC8vIEFQSSByb3V0aW5nXG4gICAgaHR0cHNMaXN0ZW5lci5hZGRUYXJnZXRHcm91cHMoJ0xMTVByb3h5Um91dGUnLCB7XG4gICAgICB0YXJnZXRHcm91cHM6IFtsbG1Qcm94eVRhcmdldEdyb3VwXSxcbiAgICAgIGNvbmRpdGlvbnM6IFtcbiAgICAgICAgZWxidjIuTGlzdGVuZXJDb25kaXRpb24uaG9zdEhlYWRlcnMoW2BhcGkuJHtkb21haW5OYW1lfWBdKSxcbiAgICAgIF0sXG4gICAgICBwcmlvcml0eTogMSxcbiAgICB9KTtcblxuICAgIC8vIE5BVFMgVGFyZ2V0IEdyb3VwIChmb3IgV2ViU29ja2V0L1RDUCBjb25uZWN0aW9ucylcbiAgICBjb25zdCBuYXRzVGFyZ2V0R3JvdXAgPSBuZXcgZWxidjIuQXBwbGljYXRpb25UYXJnZXRHcm91cCh0aGlzLCAnTkFUU1RhcmdldCcsIHtcbiAgICAgIHRhcmdldEdyb3VwTmFtZTogJ3RhaXdhbi1nYXJkZW4tbmF0cycsXG4gICAgICB2cGMsXG4gICAgICBwb3J0OiA0MjIyLFxuICAgICAgcHJvdG9jb2w6IGVsYnYyLkFwcGxpY2F0aW9uUHJvdG9jb2wuSFRUUCxcbiAgICAgIHRhcmdldFR5cGU6IGVsYnYyLlRhcmdldFR5cGUuSVAsXG4gICAgICBoZWFsdGhDaGVjazoge1xuICAgICAgICBwYXRoOiAnLycsXG4gICAgICAgIHBvcnQ6ICc4MjIyJywgLy8gVXNlIEhUVFAgbW9uaXRvcmluZyBwb3J0XG4gICAgICAgIGhlYWx0aHlIdHRwQ29kZXM6ICcyMDAnLFxuICAgICAgICBpbnRlcnZhbDogY2RrLkR1cmF0aW9uLnNlY29uZHMoMzApLFxuICAgICAgICB0aW1lb3V0OiBjZGsuRHVyYXRpb24uc2Vjb25kcyg1KSxcbiAgICAgICAgaGVhbHRoeVRocmVzaG9sZENvdW50OiAyLFxuICAgICAgICB1bmhlYWx0aHlUaHJlc2hvbGRDb3VudDogMyxcbiAgICAgIH0sXG4gICAgfSk7XG5cbiAgICBuYXRzU2VydmljZS5hdHRhY2hUb0FwcGxpY2F0aW9uVGFyZ2V0R3JvdXAobmF0c1RhcmdldEdyb3VwKTtcblxuICAgIC8vIE5BVFMgcm91dGluZ1xuICAgIGh0dHBzTGlzdGVuZXIuYWRkVGFyZ2V0R3JvdXBzKCdOQVRTUm91dGUnLCB7XG4gICAgICB0YXJnZXRHcm91cHM6IFtuYXRzVGFyZ2V0R3JvdXBdLFxuICAgICAgY29uZGl0aW9uczogW1xuICAgICAgICBlbGJ2Mi5MaXN0ZW5lckNvbmRpdGlvbi5ob3N0SGVhZGVycyhbYG5hdHMuJHtkb21haW5OYW1lfWBdKSxcbiAgICAgIF0sXG4gICAgICBwcmlvcml0eTogMixcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBJQU0gUGVybWlzc2lvbnNcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgXG4gICAgLy8gR3JhbnQgRHluYW1vREIgcGVybWlzc2lvbnNcbiAgICB1c2Vyc1RhYmxlLmdyYW50UmVhZFdyaXRlRGF0YShsbG1Qcm94eVRhc2tEZWYudGFza1JvbGUpO1xuICAgIHVzYWdlVGFibGUuZ3JhbnRSZWFkV3JpdGVEYXRhKGxsbVByb3h5VGFza0RlZi50YXNrUm9sZSk7XG4gICAgLy8gZXZlbnRzVGFibGUuZ3JhbnRSZWFkV3JpdGVEYXRhKG5hdHNCcmlkZ2VUYXNrRGVmLnRhc2tSb2xlKTsgLy8gTkFUUyBCcmlkZ2UgY29tbWVudGVkIG91dFxuXG4gICAgLy8gR3JhbnQgc2VjcmV0cyBhY2Nlc3NcbiAgICBjbGF1ZGVBcGlLZXkuZ3JhbnRSZWFkKGxsbVByb3h5VGFza0RlZi50YXNrUm9sZSk7XG4gICAgb3BlbmFpQXBpS2V5LmdyYW50UmVhZChsbG1Qcm94eVRhc2tEZWYudGFza1JvbGUpO1xuICAgIGp3dFNlY3JldC5ncmFudFJlYWQobGxtUHJveHlUYXNrRGVmLnRhc2tSb2xlKTtcbiAgICBuYXRzQ3JlZGVudGlhbHMuZ3JhbnRSZWFkKG5hdHNUYXNrRGVmLnRhc2tSb2xlKTtcbiAgICAvLyBuYXRzQ3JlZGVudGlhbHMuZ3JhbnRSZWFkKG5hdHNCcmlkZ2VUYXNrRGVmLnRhc2tSb2xlKTsgLy8gTkFUUyBCcmlkZ2UgY29tbWVudGVkIG91dFxuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIFJvdXRlNTMgRE5TIENvbmZpZ3VyYXRpb25cbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgXG4gICAgLy8gSG9zdGVkIHpvbmUgbXVzdCBiZSBwcm92aWRlZCBmcm9tIHRoZSBjZXJ0aWZpY2F0ZSBzdGFja1xuICAgIGlmICghaG9zdGVkWm9uZSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdIb3N0ZWQgem9uZSBtdXN0IGJlIHByb3ZpZGVkLiBEZXBsb3kgVGFpd2FuR2FyZGVuQ2VydGlmaWNhdGVTdGFjayBmaXJzdC4nKTtcbiAgICB9XG5cbiAgICAvLyBBUEkgc3ViZG9tYWluXG4gICAgbmV3IHJvdXRlNTMuQVJlY29yZCh0aGlzLCAnQXBpUmVjb3JkJywge1xuICAgICAgcmVjb3JkTmFtZTogYGFwaS4ke2RvbWFpbk5hbWV9YCxcbiAgICAgIHpvbmU6IGhvc3RlZFpvbmUsXG4gICAgICB0YXJnZXQ6IHJvdXRlNTMuUmVjb3JkVGFyZ2V0LmZyb21BbGlhcyhcbiAgICAgICAgbmV3IHJvdXRlNTNfdGFyZ2V0cy5Mb2FkQmFsYW5jZXJUYXJnZXQodGhpcy5hbGIpXG4gICAgICApLFxuICAgIH0pO1xuXG4gICAgLy8gTkFUUyBzdWJkb21haW5cbiAgICBuZXcgcm91dGU1My5BUmVjb3JkKHRoaXMsICdOYXRzUmVjb3JkJywge1xuICAgICAgcmVjb3JkTmFtZTogYG5hdHMuJHtkb21haW5OYW1lfWAsXG4gICAgICB6b25lOiBob3N0ZWRab25lLFxuICAgICAgdGFyZ2V0OiByb3V0ZTUzLlJlY29yZFRhcmdldC5mcm9tQWxpYXMoXG4gICAgICAgIG5ldyByb3V0ZTUzX3RhcmdldHMuTG9hZEJhbGFuY2VyVGFyZ2V0KHRoaXMuYWxiKVxuICAgICAgKSxcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBPdXRwdXRzXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIFxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdBTEJETlNOYW1lJywge1xuICAgICAgdmFsdWU6IHRoaXMuYWxiLmxvYWRCYWxhbmNlckRuc05hbWUsXG4gICAgICBkZXNjcmlwdGlvbjogJ0FMQiBETlMgTmFtZScsXG4gICAgfSk7XG5cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnQVBJRW5kcG9pbnQnLCB7XG4gICAgICB2YWx1ZTogYGh0dHBzOi8vYXBpLiR7ZG9tYWluTmFtZX1gLFxuICAgICAgZGVzY3JpcHRpb246ICdBUEkgRW5kcG9pbnQgVVJMJyxcbiAgICB9KTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdOQVRTRW5kcG9pbnQnLCB7XG4gICAgICB2YWx1ZTogYG5hdHM6Ly9uYXRzLiR7ZG9tYWluTmFtZX06NDIyMmAsXG4gICAgICBkZXNjcmlwdGlvbjogJ05BVFMgQ29ubmVjdGlvbiBVUkwnLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ1VzZXJQb29sSWQnLCB7XG4gICAgICB2YWx1ZTogdGhpcy51c2VyUG9vbC51c2VyUG9vbElkLFxuICAgICAgZGVzY3JpcHRpb246ICdDb2duaXRvIFVzZXIgUG9vbCBJRCcsXG4gICAgfSk7XG5cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnVXNlclBvb2xDbGllbnRJZCcsIHtcbiAgICAgIHZhbHVlOiB1c2VyUG9vbENsaWVudC51c2VyUG9vbENsaWVudElkLFxuICAgICAgZGVzY3JpcHRpb246ICdDb2duaXRvIFVzZXIgUG9vbCBDbGllbnQgSUQnLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0NsdXN0ZXJOYW1lJywge1xuICAgICAgdmFsdWU6IHRoaXMuY2x1c3Rlci5jbHVzdGVyTmFtZSxcbiAgICAgIGRlc2NyaXB0aW9uOiAnRUNTIENsdXN0ZXIgTmFtZScsXG4gICAgfSk7XG4gIH1cbn0iXX0=
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaiwanGardenPipelineStack = void 0;
const cdk = require("aws-cdk-lib");
const s3 = require("aws-cdk-lib/aws-s3");
const dynamodb = require("aws-cdk-lib/aws-dynamodb");
const codebuild = require("aws-cdk-lib/aws-codebuild");
const codepipeline = require("aws-cdk-lib/aws-codepipeline");
const codepipeline_actions = require("aws-cdk-lib/aws-codepipeline-actions");
const iam = require("aws-cdk-lib/aws-iam");
const secretsmanager = require("aws-cdk-lib/aws-secretsmanager");
const cloudwatch = require("aws-cdk-lib/aws-cloudwatch");
const sns = require("aws-cdk-lib/aws-sns");
const subscriptions = require("aws-cdk-lib/aws-sns-subscriptions");
class TaiwanGardenPipelineStack extends cdk.Stack {
    constructor(scope, id, props) {
        super(scope, id, props);
        const { githubOwner, githubRepo, githubBranch = 'main', notificationEmail } = props;
        // S3 Buckets
        const artifactBucket = new s3.Bucket(this, 'ArtifactBucket', {
            bucketName: `taiwan-garden-artifacts-${this.account}`,
            versioned: true,
            encryption: s3.BucketEncryption.S3_MANAGED,
            blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
            lifecycleRules: [{
                    id: 'delete-old-artifacts',
                    expiration: cdk.Duration.days(30),
                    noncurrentVersionExpiration: cdk.Duration.days(7)
                }],
            removalPolicy: cdk.RemovalPolicy.DESTROY,
            autoDeleteObjects: true
        });
        const cacheBucket = new s3.Bucket(this, 'CacheBucket', {
            bucketName: `taiwan-garden-cache-${this.account}`,
            lifecycleRules: [{
                    id: 'delete-old-cache',
                    expiration: cdk.Duration.days(7)
                }],
            removalPolicy: cdk.RemovalPolicy.DESTROY,
            autoDeleteObjects: true
        });
        // Secrets Manager for sensitive credentials
        const appleCredentials = new secretsmanager.Secret(this, 'AppleCredentials', {
            secretName: 'taiwan-garden/apple-credentials',
            description: 'Apple Developer certificates and provisioning profiles',
            generateSecretString: {
                secretStringTemplate: JSON.stringify({
                    username: 'REPLACE_ME',
                    password: 'REPLACE_ME',
                    teamId: 'REPLACE_ME',
                    matchPassword: 'REPLACE_ME'
                }),
                generateStringKey: 'temp'
            }
        });
        const llmApiKeys = new secretsmanager.Secret(this, 'LLMApiKeys', {
            secretName: 'taiwan-garden/llm-api-keys',
            description: 'API keys for Claude and GPT-4',
            generateSecretString: {
                secretStringTemplate: JSON.stringify({
                    claudeApiKey: 'REPLACE_ME',
                    openaiApiKey: 'REPLACE_ME'
                }),
                generateStringKey: 'temp'
            }
        });
        // Removed NATS credentials - using DynamoDB directly
        // GitHub Token (stored in Secrets Manager)
        const githubToken = new secretsmanager.Secret(this, 'GitHubToken', {
            secretName: 'taiwan-garden/github-token',
            description: 'GitHub personal access token for private repo access'
        });
        // Create DynamoDB tables for direct iOS access
        const learningEventsTable = new dynamodb.Table(this, 'LearningEventsTable', {
            tableName: 'TaiwanMandarinLearningEvents',
            partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
            sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
            billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
            timeToLiveAttribute: 'ttl',
            removalPolicy: cdk.RemovalPolicy.RETAIN,
        });
        const progressTable = new dynamodb.Table(this, 'ProgressTable', {
            tableName: 'TaiwanMandarinProgress',
            partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
            sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
            billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
            removalPolicy: cdk.RemovalPolicy.RETAIN,
        });
        const scheduleTable = new dynamodb.Table(this, 'ScheduleTable', {
            tableName: 'TaiwanMandarinSchedule',
            partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
            sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
            billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
            removalPolicy: cdk.RemovalPolicy.RETAIN,
        });
        const contentTable = new dynamodb.Table(this, 'ContentTable', {
            tableName: 'TaiwanMandarinContent',
            partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
            sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
            billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
            timeToLiveAttribute: 'ttl',
            removalPolicy: cdk.RemovalPolicy.RETAIN,
        });
        const gameScoresTable = new dynamodb.Table(this, 'GameScoresTable', {
            tableName: 'TaiwanMandarinGameScores',
            partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
            sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
            billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
            removalPolicy: cdk.RemovalPolicy.RETAIN,
        });
        // CodeBuild Project for iOS builds
        const buildProject = new codebuild.Project(this, 'iOSBuildProject', {
            projectName: 'taiwan-garden-ios-build',
            source: codebuild.Source.gitHub({
                owner: githubOwner,
                repo: githubRepo,
                webhook: true,
                webhookFilters: [
                    codebuild.FilterGroup
                        .inEventOf(codebuild.EventAction.PUSH)
                        .andBranchIs(githubBranch)
                ]
            }),
            environment: {
                buildImage: codebuild.LinuxBuildImage.STANDARD_7_0,
                computeType: codebuild.ComputeType.LARGE,
                privileged: true,
                environmentVariables: {
                    APPLE_USERNAME: {
                        type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER,
                        value: `${appleCredentials.secretArn}:username`
                    },
                    APPLE_PASSWORD: {
                        type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER,
                        value: `${appleCredentials.secretArn}:password`
                    },
                    MATCH_PASSWORD: {
                        type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER,
                        value: `${appleCredentials.secretArn}:matchPassword`
                    },
                    CLAUDE_API_KEY: {
                        type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER,
                        value: `${llmApiKeys.secretArn}:claudeApiKey`
                    },
                    OPENAI_API_KEY: {
                        type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER,
                        value: `${llmApiKeys.secretArn}:openaiApiKey`
                    },
                    // NATS configuration removed - using DynamoDB directly
                }
            },
            artifacts: codebuild.Artifacts.s3({
                bucket: artifactBucket,
                path: 'builds',
                name: 'taiwan-garden-${CODEBUILD_BUILD_NUMBER}',
                packageZip: true,
                encryption: true
            }),
            // Cache configuration using local storage
            cache: codebuild.Cache.local(codebuild.LocalCacheMode.SOURCE),
            timeout: cdk.Duration.minutes(60)
        });
        // Grant permissions
        artifactBucket.grantReadWrite(buildProject);
        cacheBucket.grantReadWrite(buildProject);
        appleCredentials.grantRead(buildProject);
        llmApiKeys.grantRead(buildProject);
        // Device Farm permissions (simplified - using emulators in CodeBuild)
        buildProject.addToRolePolicy(new iam.PolicyStatement({
            actions: [
                'devicefarm:CreateProject',
                'devicefarm:CreateUpload',
                'devicefarm:GetUpload',
                'devicefarm:ScheduleRun',
                'devicefarm:GetRun',
                'devicefarm:ListArtifacts'
            ],
            resources: ['*']
        }));
        // CodePipeline for orchestration
        const sourceOutput = new codepipeline.Artifact();
        const buildOutput = new codepipeline.Artifact();
        const pipeline = new codepipeline.Pipeline(this, 'Pipeline', {
            pipelineName: 'taiwan-garden-pipeline',
            artifactBucket: artifactBucket,
            stages: [
                {
                    stageName: 'Source',
                    actions: [
                        new codepipeline_actions.GitHubSourceAction({
                            actionName: 'GitHub_Source',
                            owner: githubOwner,
                            repo: githubRepo,
                            branch: githubBranch,
                            oauthToken: githubToken.secretValueFromJson('token'),
                            output: sourceOutput
                        })
                    ]
                },
                {
                    stageName: 'Build',
                    actions: [
                        new codepipeline_actions.CodeBuildAction({
                            actionName: 'Build_iOS_App',
                            project: buildProject,
                            input: sourceOutput,
                            outputs: [buildOutput]
                        })
                    ]
                },
                {
                    stageName: 'Deploy',
                    actions: [
                        new codepipeline_actions.S3DeployAction({
                            actionName: 'Deploy_to_S3',
                            bucket: artifactBucket,
                            input: buildOutput,
                            objectKey: 'latest/TaiwanMandarin.ipa'
                        })
                    ]
                }
            ]
        });
        // SNS Topic for notifications
        if (notificationEmail) {
            const notificationTopic = new sns.Topic(this, 'NotificationTopic', {
                topicName: 'taiwan-garden-build-notifications'
            });
            notificationTopic.addSubscription(new subscriptions.EmailSubscription(notificationEmail));
            // CloudWatch Alarms
            new cloudwatch.Alarm(this, 'BuildFailureAlarm', {
                metric: buildProject.metricFailedBuilds(),
                threshold: 1,
                evaluationPeriods: 1,
                alarmDescription: 'Alert when build fails'
            });
            // Pipeline failure notification
            pipeline.onStateChange('PipelineStateChange', {
                target: new cdk.aws_events_targets.SnsTopic(notificationTopic),
                description: 'Pipeline state change notification',
                eventPattern: {
                    detail: {
                        state: ['FAILED']
                    }
                }
            });
        }
        // CloudWatch Dashboard
        const dashboard = new cloudwatch.Dashboard(this, 'CICDDashboard', {
            dashboardName: 'taiwan-garden-cicd',
            widgets: [
                [
                    new cloudwatch.GraphWidget({
                        title: 'Build Metrics',
                        left: [buildProject.metricSucceededBuilds()],
                        right: [buildProject.metricFailedBuilds()],
                        width: 12,
                        height: 6
                    }),
                    new cloudwatch.GraphWidget({
                        title: 'Build Duration',
                        left: [buildProject.metricDuration()],
                        width: 12,
                        height: 6
                    })
                ],
                [
                    new cloudwatch.SingleValueWidget({
                        title: 'Total Builds',
                        metrics: [buildProject.metricBuilds()],
                        width: 6,
                        height: 4
                    }),
                    new cloudwatch.SingleValueWidget({
                        title: 'Failed Builds',
                        metrics: [buildProject.metricFailedBuilds()],
                        width: 6,
                        height: 4
                    }),
                    new cloudwatch.SingleValueWidget({
                        title: 'Succeeded Builds',
                        metrics: [buildProject.metricSucceededBuilds()],
                        width: 6,
                        height: 4
                    }),
                    new cloudwatch.SingleValueWidget({
                        title: 'Avg Duration',
                        metrics: [buildProject.metricDuration()],
                        width: 6,
                        height: 4
                    })
                ]
            ]
        });
        // Outputs
        new cdk.CfnOutput(this, 'ArtifactBucketName', {
            value: artifactBucket.bucketName,
            description: 'S3 bucket for build artifacts'
        });
        new cdk.CfnOutput(this, 'PipelineUrl', {
            value: `https://console.aws.amazon.com/codesuite/codepipeline/pipelines/${pipeline.pipelineName}/view`,
            description: 'CodePipeline console URL'
        });
        new cdk.CfnOutput(this, 'DashboardUrl', {
            value: `https://console.aws.amazon.com/cloudwatch/home?region=${this.region}#dashboards:name=${dashboard.dashboardName}`,
            description: 'CloudWatch dashboard URL'
        });
    }
}
exports.TaiwanGardenPipelineStack = TaiwanGardenPipelineStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGFpd2FuLWdhcmRlbi1waXBlbGluZS1zdGFjay5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInRhaXdhbi1nYXJkZW4tcGlwZWxpbmUtc3RhY2sudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBQUEsbUNBQW1DO0FBQ25DLHlDQUF5QztBQUN6QyxxREFBcUQ7QUFDckQsdURBQXVEO0FBQ3ZELDZEQUE2RDtBQUM3RCw2RUFBNkU7QUFDN0UsMkNBQTJDO0FBQzNDLGlFQUFpRTtBQUNqRSx5REFBeUQ7QUFDekQsMkNBQTJDO0FBQzNDLG1FQUFtRTtBQVduRSxNQUFhLHlCQUEwQixTQUFRLEdBQUcsQ0FBQyxLQUFLO0lBQ3RELFlBQVksS0FBZ0IsRUFBRSxFQUFVLEVBQUUsS0FBcUM7UUFDN0UsS0FBSyxDQUFDLEtBQUssRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7UUFFeEIsTUFBTSxFQUFFLFdBQVcsRUFBRSxVQUFVLEVBQUUsWUFBWSxHQUFHLE1BQU0sRUFBRSxpQkFBaUIsRUFBRSxHQUFHLEtBQUssQ0FBQztRQUVwRixhQUFhO1FBQ2IsTUFBTSxjQUFjLEdBQUcsSUFBSSxFQUFFLENBQUMsTUFBTSxDQUFDLElBQUksRUFBRSxnQkFBZ0IsRUFBRTtZQUMzRCxVQUFVLEVBQUUsMkJBQTJCLElBQUksQ0FBQyxPQUFPLEVBQUU7WUFDckQsU0FBUyxFQUFFLElBQUk7WUFDZixVQUFVLEVBQUUsRUFBRSxDQUFDLGdCQUFnQixDQUFDLFVBQVU7WUFDMUMsaUJBQWlCLEVBQUUsRUFBRSxDQUFDLGlCQUFpQixDQUFDLFNBQVM7WUFDakQsY0FBYyxFQUFFLENBQUM7b0JBQ2YsRUFBRSxFQUFFLHNCQUFzQjtvQkFDMUIsVUFBVSxFQUFFLEdBQUcsQ0FBQyxRQUFRLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQztvQkFDakMsMkJBQTJCLEVBQUUsR0FBRyxDQUFDLFFBQVEsQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDO2lCQUNsRCxDQUFDO1lBQ0Ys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QkFDL0MsS0FBSyxFQUFFLENBQUM7d0JBQ1IsTUFBTSxFQUFFLENBQUM7cUJBQ1YsQ0FBQztvQkFDRixJQUFJLFVBQVUsQ0FBQyxpQkFBaUIsQ0FBQzt3QkFDL0IsS0FBSyxFQUFFLGNBQWM7d0JBQ3JCLE9BQU8sRUFBRSxDQUFDLFlBQVksQ0FBQyxjQUFjLEVBQUUsQ0FBQzt3QkFDeEMsS0FBSyxFQUFFLENBQUM7d0JBQ1IsTUFBTSxFQUFFLENBQUM7cUJBQ1YsQ0FBQztpQkFDSDthQUNGO1NBQ0YsQ0FBQyxDQUFDO1FBRUgsVUFBVTtRQUNWLElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsb0JBQW9CLEVBQUU7WUFDNUMsS0FBSyxFQUFFLGNBQWMsQ0FBQyxVQUFVO1lBQ2hDLFdBQVcsRUFBRSwrQkFBK0I7U0FDN0MsQ0FBQyxDQUFDO1FBRUgsSUFBSSxHQUFHLENBQUMsU0FBUyxDQUFDLElBQUksRUFBRSxhQUFhLEVBQUU7WUFDckMsS0FBSyxFQUFFLG1FQUFtRSxRQUFRLENBQUMsWUFBWSxPQUFPO1lBQ3RHLFdBQVcsRUFBRSwwQkFBMEI7U0FDeEMsQ0FBQyxDQUFDO1FBRUgsSUFBSSxHQUFHLENBQUMsU0FBUyxDQUFDLElBQUksRUFBRSxjQUFjLEVBQUU7WUFDdEMsS0FBSyxFQUFFLHlEQUF5RCxJQUFJLENBQUMsTUFBTSxvQkFBb0IsU0FBUyxDQUFDLGFBQWEsRUFBRTtZQUN4SCxXQUFXLEVBQUUsMEJBQTBCO1NBQ3hDLENBQUMsQ0FBQztJQUNMLENBQUM7Q0FDRjtBQWpVRCw4REFpVUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgKiBhcyBjZGsgZnJvbSAnYXdzLWNkay1saWInO1xuaW1wb3J0ICogYXMgczMgZnJvbSAnYXdzLWNkay1saWIvYXdzLXMzJztcbmltcG9ydCAqIGFzIGR5bmFtb2RiIGZyb20gJ2F3cy1jZGstbGliL2F3cy1keW5hbW9kYic7XG5pbXBvcnQgKiBhcyBjb2RlYnVpbGQgZnJvbSAnYXdzLWNkay1saWIvYXdzLWNvZGVidWlsZCc7XG5pbXBvcnQgKiBhcyBjb2RlcGlwZWxpbmUgZnJvbSAnYXdzLWNkay1saWIvYXdzLWNvZGVwaXBlbGluZSc7XG5pbXBvcnQgKiBhcyBjb2RlcGlwZWxpbmVfYWN0aW9ucyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtY29kZXBpcGVsaW5lLWFjdGlvbnMnO1xuaW1wb3J0ICogYXMgaWFtIGZyb20gJ2F3cy1jZGstbGliL2F3cy1pYW0nO1xuaW1wb3J0ICogYXMgc2VjcmV0c21hbmFnZXIgZnJvbSAnYXdzLWNkay1saWIvYXdzLXNlY3JldHNtYW5hZ2VyJztcbmltcG9ydCAqIGFzIGNsb3Vkd2F0Y2ggZnJvbSAnYXdzLWNkay1saWIvYXdzLWNsb3Vkd2F0Y2gnO1xuaW1wb3J0ICogYXMgc25zIGZyb20gJ2F3cy1jZGstbGliL2F3cy1zbnMnO1xuaW1wb3J0ICogYXMgc3Vic2NyaXB0aW9ucyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc25zLXN1YnNjcmlwdGlvbnMnO1xuaW1wb3J0IHsgQ29uc3RydWN0IH0gZnJvbSAnY29uc3RydWN0cyc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgVGFpd2FuR2FyZGVuUGlwZWxpbmVTdGFja1Byb3BzIGV4dGVuZHMgY2RrLlN0YWNrUHJvcHMge1xuICBnaXRodWJPd25lcjogc3RyaW5nO1xuICBnaXRodWJSZXBvOiBzdHJpbmc7XG4gIGdpdGh1YkJyYW5jaD86IHN0cmluZztcbiAgbm90aWZpY2F0aW9uRW1haWw/OiBzdHJpbmc7XG4gIGRvbWFpbk5hbWU/OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBjbGFzcyBUYWl3YW5HYXJkZW5QaXBlbGluZVN0YWNrIGV4dGVuZHMgY2RrLlN0YWNrIHtcbiAgY29uc3RydWN0b3Ioc2NvcGU6IENvbnN0cnVjdCwgaWQ6IHN0cmluZywgcHJvcHM6IFRhaXdhbkdhcmRlblBpcGVsaW5lU3RhY2tQcm9wcykge1xuICAgIHN1cGVyKHNjb3BlLCBpZCwgcHJvcHMpO1xuXG4gICAgY29uc3QgeyBnaXRodWJPd25lciwgZ2l0aHViUmVwbywgZ2l0aHViQnJhbmNoID0gJ21haW4nLCBub3RpZmljYXRpb25FbWFpbCB9ID0gcHJvcHM7XG5cbiAgICAvLyBTMyBCdWNrZXRzXG4gICAgY29uc3QgYXJ0aWZhY3RCdWNrZXQgPSBuZXcgczMuQnVja2V0KHRoaXMsICdBcnRpZmFjdEJ1Y2tldCcsIHtcbiAgICAgIGJ1Y2tldE5hbWU6IGB0YWl3YW4tZ2FyZGVuLWFydGlmYWN0cy0ke3RoaXMuYWNjb3VudH1gLFxuICAgICAgdmVyc2lvbmVkOiB0cnVlLFxuICAgICAgZW5jcnlwdGlvbjogczMuQnVja2V0RW5jcnlwdGlvbi5TM19NQU5BR0VELFxuICAgICAgYmxvY2tQdWJsaWNBY2Nlc3M6IHMzLkJsb2NrUHVibGljQWNjZXNzLkJMT0NLX0FMTCxcbiAgICAgIGxpZmVjeWNsZVJ1bGVzOiBbe1xuICAgICAgICBpZDogJ2RlbGV0ZS1vbGQtYXJ0aWZhY3RzJyxcbiAgICAgICAgZXhwaXJhdGlvbjogY2RrLkR1cmF0aW9uLmRheXMoMzApLFxuICAgICAgICBub25jdXJyZW50VmVyc2lvbkV4cGlyYXRpb246IGNkay5EdXJhdGlvbi5kYXlzKDcpXG4gICAgICB9XSxcbiAgICAgIHJlbW92YWxQb2xpY3k6IGNkay5SZW1vdmFsUG9saWN5LkRFU1RST1ksXG4gICAgICBhdXRvRGVsZXRlT2JqZWN0czogdHJ1ZVxuICAgIH0pO1xuXG4gICAgY29uc3QgY2FjaGVCdWNrZXQgPSBuZXcgczMuQnVja2V0KHRoaXMsICdDYWNoZUJ1Y2tldCcsIHtcbiAgICAgIGJ1Y2tldE5hbWU6IGB0YWl3YW4tZ2FyZGVuLWNhY2hlLSR7dGhpcy5hY2NvdW50fWAsXG4gICAgICBsaWZlY3ljbGVSdWxlczogW3tcbiAgICAgICAgaWQ6ICdkZWxldGUtb2xkLWNhY2hlJyxcbiAgICAgICAgZXhwaXJhdGlvbjogY2RrLkR1cmF0aW9uLmRheXMoNylcbiAgICAgIH1dLFxuICAgICAgcmVtb3ZhbFBvbGljeTogY2RrLlJlbW92YWxQb2xpY3kuREVTVFJPWSxcbiAgICAgIGF1dG9EZWxldGVPYmplY3RzOiB0cnVlXG4gICAgfSk7XG5cbiAgICAvLyBTZWNyZXRzIE1hbmFnZXIgZm9yIHNlbnNpdGl2ZSBjcmVkZW50aWFsc1xuICAgIGNvbnN0IGFwcGxlQ3JlZGVudGlhbHMgPSBuZXcgc2VjcmV0c21hbmFnZXIuU2VjcmV0KHRoaXMsICdBcHBsZUNyZWRlbnRpYWxzJywge1xuICAgICAgc2VjcmV0TmFtZTogJ3RhaXdhbi1nYXJkZW4vYXBwbGUtY3JlZGVudGlhbHMnLFxuICAgICAgZGVzY3JpcHRpb246ICdBcHBsZSBEZXZlbG9wZXIgY2VydGlmaWNhdGVzIGFuZCBwcm92aXNpb25pbmcgcHJvZmlsZXMnLFxuICAgICAgZ2VuZXJhdGVTZWNyZXRTdHJpbmc6IHtcbiAgICAgICAgc2VjcmV0U3RyaW5nVGVtcGxhdGU6IEpTT04uc3RyaW5naWZ5KHtcbiAgICAgICAgICB1c2VybmFtZTogJ1JFUExBQ0VfTUUnLFxuICAgICAgICAgIHBhc3N3b3JkOiAnUkVQTEFDRV9NRScsXG4gICAgICAgICAgdGVhbUlkOiAnUkVQTEFDRV9NRScsXG4gICAgICAgICAgbWF0Y2hQYXNzd29yZDogJ1JFUExBQ0VfTUUnXG4gICAgICAgIH0pLFxuICAgICAgICBnZW5lcmF0ZVN0cmluZ0tleTogJ3RlbXAnXG4gICAgICB9XG4gICAgfSk7XG5cbiAgICBjb25zdCBsbG1BcGlLZXlzID0gbmV3IHNlY3JldHNtYW5hZ2VyLlNlY3JldCh0aGlzLCAnTExNQXBpS2V5cycsIHtcbiAgICAgIHNlY3JldE5hbWU6ICd0YWl3YW4tZ2FyZGVuL2xsbS1hcGkta2V5cycsXG4gICAgICBkZXNjcmlwdGlvbjogJ0FQSSBrZXlzIGZvciBDbGF1ZGUgYW5kIEdQVC00JyxcbiAgICAgIGdlbmVyYXRlU2VjcmV0U3RyaW5nOiB7XG4gICAgICAgIHNlY3JldFN0cmluZ1RlbXBsYXRlOiBKU09OLnN0cmluZ2lmeSh7XG4gICAgICAgICAgY2xhdWRlQXBpS2V5OiAnUkVQTEFDRV9NRScsXG4gICAgICAgICAgb3BlbmFpQXBpS2V5OiAnUkVQTEFDRV9NRSdcbiAgICAgICAgfSksXG4gICAgICAgIGdlbmVyYXRlU3RyaW5nS2V5OiAndGVtcCdcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIC8vIFJlbW92ZWQgTkFUUyBjcmVkZW50aWFscyAtIHVzaW5nIER5bmFtb0RCIGRpcmVjdGx5XG5cbiAgICAvLyBHaXRIdWIgVG9rZW4gKHN0b3JlZCBpbiBTZWNyZXRzIE1hbmFnZXIpXG4gICAgY29uc3QgZ2l0aHViVG9rZW4gPSBuZXcgc2VjcmV0c21hbmFnZXIuU2VjcmV0KHRoaXMsICdHaXRIdWJUb2tlbicsIHtcbiAgICAgIHNlY3JldE5hbWU6ICd0YWl3YW4tZ2FyZGVuL2dpdGh1Yi10b2tlbicsXG4gICAgICBkZXNjcmlwdGlvbjogJ0dpdEh1YiBwZXJzb25hbCBhY2Nlc3MgdG9rZW4gZm9yIHByaXZhdGUgcmVwbyBhY2Nlc3MnXG4gICAgfSk7XG5cbiAgICAvLyBDcmVhdGUgRHluYW1vREIgdGFibGVzIGZvciBkaXJlY3QgaU9TIGFjY2Vzc1xuICAgIGNvbnN0IGxlYXJuaW5nRXZlbnRzVGFibGUgPSBuZXcgZHluYW1vZGIuVGFibGUodGhpcywgJ0xlYXJuaW5nRXZlbnRzVGFibGUnLCB7XG4gICAgICB0YWJsZU5hbWU6ICdUYWl3YW5NYW5kYXJpbkxlYXJuaW5nRXZlbnRzJyxcbiAgICAgIHBhcnRpdGlvbktleTogeyBuYW1lOiAnUEsnLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgc29ydEtleTogeyBuYW1lOiAnU0snLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgYmlsbGluZ01vZGU6IGR5bmFtb2RiLkJpbGxpbmdNb2RlLlBBWV9QRVJfUkVRVUVTVCxcbiAgICAgIHRpbWVUb0xpdmVBdHRyaWJ1dGU6ICd0dGwnLFxuICAgICAgcmVtb3ZhbFBvbGljeTogY2RrLlJlbW92YWxQb2xpY3kuUkVUQUlOLFxuICAgIH0pO1xuXG4gICAgY29uc3QgcHJvZ3Jlc3NUYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnUHJvZ3Jlc3NUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZTogJ1RhaXdhbk1hbmRhcmluUHJvZ3Jlc3MnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7IG5hbWU6ICdQSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgICBzb3J0S2V5OiB7IG5hbWU6ICdTSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgICBiaWxsaW5nTW9kZTogZHluYW1vZGIuQmlsbGluZ01vZGUuUEFZX1BFUl9SRVFVRVNULFxuICAgICAgcmVtb3ZhbFBvbGljeTogY2RrLlJlbW92YWxQb2xpY3kuUkVUQUlOLFxuICAgIH0pO1xuXG4gICAgY29uc3Qgc2NoZWR1bGVUYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnU2NoZWR1bGVUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZTogJ1RhaXdhbk1hbmRhcmluU2NoZWR1bGUnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7IG5hbWU6ICdQSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgICBzb3J0S2V5OiB7IG5hbWU6ICdTSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgICBiaWxsaW5nTW9kZTogZHluYW1vZGIuQmlsbGluZ01vZGUuUEFZX1BFUl9SRVFVRVNULFxuICAgICAgcmVtb3ZhbFBvbGljeTogY2RrLlJlbW92YWxQb2xpY3kuUkVUQUlOLFxuICAgIH0pO1xuXG4gICAgY29uc3QgY29udGVudFRhYmxlID0gbmV3IGR5bmFtb2RiLlRhYmxlKHRoaXMsICdDb250ZW50VGFibGUnLCB7XG4gICAgICB0YWJsZU5hbWU6ICdUYWl3YW5NYW5kYXJpbkNvbnRlbnQnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7IG5hbWU6ICdQSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgICBzb3J0S2V5OiB7IG5hbWU6ICdTSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgICBiaWxsaW5nTW9kZTogZHluYW1vZGIuQmlsbGluZ01vZGUuUEFZX1BFUl9SRVFVRVNULFxuICAgICAgdGltZVRvTGl2ZUF0dHJpYnV0ZTogJ3R0bCcsXG4gICAgICByZW1vdmFsUG9saWN5OiBjZGsuUmVtb3ZhbFBvbGljeS5SRVRBSU4sXG4gICAgfSk7XG5cbiAgICBjb25zdCBnYW1lU2NvcmVzVGFibGUgPSBuZXcgZHluYW1vZGIuVGFibGUodGhpcywgJ0dhbWVTY29yZXNUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZTogJ1RhaXdhbk1hbmRhcmluR2FtZVNjb3JlcycsXG4gICAgICBwYXJ0aXRpb25LZXk6IHsgbmFtZTogJ1BLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIHNvcnRLZXk6IHsgbmFtZTogJ1NLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIGJpbGxpbmdNb2RlOiBkeW5hbW9kYi5CaWxsaW5nTW9kZS5QQVlfUEVSX1JFUVVFU1QsXG4gICAgICByZW1vdmFsUG9saWN5OiBjZGsuUmVtb3ZhbFBvbGljeS5SRVRBSU4sXG4gICAgfSk7XG5cbiAgICAvLyBDb2RlQnVpbGQgUHJvamVjdCBmb3IgaU9TIGJ1aWxkc1xuICAgIGNvbnN0IGJ1aWxkUHJvamVjdCA9IG5ldyBjb2RlYnVpbGQuUHJvamVjdCh0aGlzLCAnaU9TQnVpbGRQcm9qZWN0Jywge1xuICAgICAgcHJvamVjdE5hbWU6ICd0YWl3YW4tZ2FyZGVuLWlvcy1idWlsZCcsXG4gICAgICBzb3VyY2U6IGNvZGVidWlsZC5Tb3VyY2UuZ2l0SHViKHtcbiAgICAgICAgb3duZXI6IGdpdGh1Yk93bmVyLFxuICAgICAgICByZXBvOiBnaXRodWJSZXBvLFxuICAgICAgICB3ZWJob29rOiB0cnVlLFxuICAgICAgICB3ZWJob29rRmlsdGVyczogW1xuICAgICAgICAgIGNvZGVidWlsZC5GaWx0ZXJHcm91cFxuICAgICAgICAgICAgLmluRXZlbnRPZihjb2RlYnVpbGQuRXZlbnRBY3Rpb24uUFVTSClcbiAgICAgICAgICAgIC5hbmRCcmFuY2hJcyhnaXRodWJCcmFuY2gpXG4gICAgICAgIF1cbiAgICAgIH0pLFxuICAgICAgZW52aXJvbm1lbnQ6IHtcbiAgICAgICAgYnVpbGRJbWFnZTogY29kZWJ1aWxkLkxpbnV4QnVpbGRJbWFnZS5TVEFOREFSRF83XzAsXG4gICAgICAgIGNvbXB1dGVUeXBlOiBjb2RlYnVpbGQuQ29tcHV0ZVR5cGUuTEFSR0UsXG4gICAgICAgIHByaXZpbGVnZWQ6IHRydWUsXG4gICAgICAgIGVudmlyb25tZW50VmFyaWFibGVzOiB7XG4gICAgICAgICAgQVBQTEVfVVNFUk5BTUU6IHtcbiAgICAgICAgICAgIHR5cGU6IGNvZGVidWlsZC5CdWlsZEVudmlyb25tZW50VmFyaWFibGVUeXBlLlNFQ1JFVFNfTUFOQUdFUixcbiAgICAgICAgICAgIHZhbHVlOiBgJHthcHBsZUNyZWRlbnRpYWxzLnNlY3JldEFybn06dXNlcm5hbWVgXG4gICAgICAgICAgfSxcbiAgICAgICAgICBBUFBMRV9QQVNTV09SRDoge1xuICAgICAgICAgICAgdHlwZTogY29kZWJ1aWxkLkJ1aWxkRW52aXJvbm1lbnRWYXJpYWJsZVR5cGUuU0VDUkVUU19NQU5BR0VSLFxuICAgICAgICAgICAgdmFsdWU6IGAke2FwcGxlQ3JlZGVudGlhbHMuc2VjcmV0QXJufTpwYXNzd29yZGBcbiAgICAgICAgICB9LFxuICAgICAgICAgIE1BVENIX1BBU1NXT1JEOiB7XG4gICAgICAgICAgICB0eXBlOiBjb2RlYnVpbGQuQnVpbGRFbnZpcm9ubWVudFZhcmlhYmxlVHlwZS5TRUNSRVRTX01BTkFHRVIsXG4gICAgICAgICAgICB2YWx1ZTogYCR7YXBwbGVDcmVkZW50aWFscy5zZWNyZXRBcm59Om1hdGNoUGFzc3dvcmRgXG4gICAgICAgICAgfSxcbiAgICAgICAgICBDTEFVREVfQVBJX0tFWToge1xuICAgICAgICAgICAgdHlwZTogY29kZWJ1aWxkLkJ1aWxkRW52aXJvbm1lbnRWYXJpYWJsZVR5cGUuU0VDUkVUU19NQU5BR0VSLFxuICAgICAgICAgICAgdmFsdWU6IGAke2xsbUFwaUtleXMuc2VjcmV0QXJufTpjbGF1ZGVBcGlLZXlgXG4gICAgICAgICAgfSxcbiAgICAgICAgICBPUEVOQUlfQVBJX0tFWToge1xuICAgICAgICAgICAgdHlwZTogY29kZWJ1aWxkLkJ1aWxkRW52aXJvbm1lbnRWYXJpYWJsZVR5cGUuU0VDUkVUU19NQU5BR0VSLFxuICAgICAgICAgICAgdmFsdWU6IGAke2xsbUFwaUtleXMuc2VjcmV0QXJufTpvcGVuYWlBcGlLZXlgXG4gICAgICAgICAgfSxcbiAgICAgICAgICAvLyBOQVRTIGNvbmZpZ3VyYXRpb24gcmVtb3ZlZCAtIHVzaW5nIER5bmFtb0RCIGRpcmVjdGx5XG4gICAgICAgIH1cbiAgICAgIH0sXG4gICAgICBhcnRpZmFjdHM6IGNvZGVidWlsZC5BcnRpZmFjdHMuczMoe1xuICAgICAgICBidWNrZXQ6IGFydGlmYWN0QnVja2V0LFxuICAgICAgICBwYXRoOiAnYnVpbGRzJyxcbiAgICAgICAgbmFtZTogJ3RhaXdhbi1nYXJkZW4tJHtDT0RFQlVJTERfQlVJTERfTlVNQkVSfScsXG4gICAgICAgIHBhY2thZ2VaaXA6IHRydWUsXG4gICAgICAgIGVuY3J5cHRpb246IHRydWVcbiAgICAgIH0pLFxuICAgICAgLy8gQ2FjaGUgY29uZmlndXJhdGlvbiB1c2luZyBsb2NhbCBzdG9yYWdlXG4gICAgICBjYWNoZTogY29kZWJ1aWxkLkNhY2hlLmxvY2FsKGNvZGVidWlsZC5Mb2NhbENhY2hlTW9kZS5TT1VSQ0UpLFxuICAgICAgdGltZW91dDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNjApXG4gICAgfSk7XG5cbiAgICAvLyBHcmFudCBwZXJtaXNzaW9uc1xuICAgIGFydGlmYWN0QnVja2V0LmdyYW50UmVhZFdyaXRlKGJ1aWxkUHJvamVjdCk7XG4gICAgY2FjaGVCdWNrZXQuZ3JhbnRSZWFkV3JpdGUoYnVpbGRQcm9qZWN0KTtcbiAgICBhcHBsZUNyZWRlbnRpYWxzLmdyYW50UmVhZChidWlsZFByb2plY3QpO1xuICAgIGxsbUFwaUtleXMuZ3JhbnRSZWFkKGJ1aWxkUHJvamVjdCk7XG5cbiAgICAvLyBEZXZpY2UgRmFybSBwZXJtaXNzaW9ucyAoc2ltcGxpZmllZCAtIHVzaW5nIGVtdWxhdG9ycyBpbiBDb2RlQnVpbGQpXG4gICAgYnVpbGRQcm9qZWN0LmFkZFRvUm9sZVBvbGljeShuZXcgaWFtLlBvbGljeVN0YXRlbWVudCh7XG4gICAgICBhY3Rpb25zOiBbXG4gICAgICAgICdkZXZpY2VmYXJtOkNyZWF0ZVByb2plY3QnLFxuICAgICAgICAnZGV2aWNlZmFybTpDcmVhdGVVcGxvYWQnLFxuICAgICAgICAnZGV2aWNlZmFybTpHZXRVcGxvYWQnLFxuICAgICAgICAnZGV2aWNlZmFybTpTY2hlZHVsZVJ1bicsXG4gICAgICAgICdkZXZpY2VmYXJtOkdldFJ1bicsXG4gICAgICAgICdkZXZpY2VmYXJtOkxpc3RBcnRpZmFjdHMnXG4gICAgICBdLFxuICAgICAgcmVzb3VyY2VzOiBbJyonXVxuICAgIH0pKTtcblxuICAgIC8vIENvZGVQaXBlbGluZSBmb3Igb3JjaGVzdHJhdGlvblxuICAgIGNvbnN0IHNvdXJjZU91dHB1dCA9IG5ldyBjb2RlcGlwZWxpbmUuQXJ0aWZhY3QoKTtcbiAgICBjb25zdCBidWlsZE91dHB1dCA9IG5ldyBjb2RlcGlwZWxpbmUuQXJ0aWZhY3QoKTtcblxuICAgIGNvbnN0IHBpcGVsaW5lID0gbmV3IGNvZGVwaXBlbGluZS5QaXBlbGluZSh0aGlzLCAnUGlwZWxpbmUnLCB7XG4gICAgICBwaXBlbGluZU5hbWU6ICd0YWl3YW4tZ2FyZGVuLXBpcGVsaW5lJyxcbiAgICAgIGFydGlmYWN0QnVja2V0OiBhcnRpZmFjdEJ1Y2tldCxcbiAgICAgIHN0YWdlczogW1xuICAgICAgICB7XG4gICAgICAgICAgc3RhZ2VOYW1lOiAnU291cmNlJyxcbiAgICAgICAgICBhY3Rpb25zOiBbXG4gICAgICAgICAgICBuZXcgY29kZXBpcGVsaW5lX2FjdGlvbnMuR2l0SHViU291cmNlQWN0aW9uKHtcbiAgICAgICAgICAgICAgYWN0aW9uTmFtZTogJ0dpdEh1Yl9Tb3VyY2UnLFxuICAgICAgICAgICAgICBvd25lcjogZ2l0aHViT3duZXIsXG4gICAgICAgICAgICAgIHJlcG86IGdpdGh1YlJlcG8sXG4gICAgICAgICAgICAgIGJyYW5jaDogZ2l0aHViQnJhbmNoLFxuICAgICAgICAgICAgICBvYXV0aFRva2VuOiBnaXRodWJUb2tlbi5zZWNyZXRWYWx1ZUZyb21Kc29uKCd0b2tlbicpLFxuICAgICAgICAgICAgICBvdXRwdXQ6IHNvdXJjZU91dHB1dFxuICAgICAgICAgICAgfSlcbiAgICAgICAgICBdXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBzdGFnZU5hbWU6ICdCdWlsZCcsXG4gICAgICAgICAgYWN0aW9uczogW1xuICAgICAgICAgICAgbmV3IGNvZGVwaXBlbGluZV9hY3Rpb25zLkNvZGVCdWlsZEFjdGlvbih7XG4gICAgICAgICAgICAgIGFjdGlvbk5hbWU6ICdCdWlsZF9pT1NfQXBwJyxcbiAgICAgICAgICAgICAgcHJvamVjdDogYnVpbGRQcm9qZWN0LFxuICAgICAgICAgICAgICBpbnB1dDogc291cmNlT3V0cHV0LFxuICAgICAgICAgICAgICBvdXRwdXRzOiBbYnVpbGRPdXRwdXRdXG4gICAgICAgICAgICB9KVxuICAgICAgICAgIF1cbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIHN0YWdlTmFtZTogJ0RlcGxveScsXG4gICAgICAgICAgYWN0aW9uczogW1xuICAgICAgICAgICAgbmV3IGNvZGVwaXBlbGluZV9hY3Rpb25zLlMzRGVwbG95QWN0aW9uKHtcbiAgICAgICAgICAgICAgYWN0aW9uTmFtZTogJ0RlcGxveV90b19TMycsXG4gICAgICAgICAgICAgIGJ1Y2tldDogYXJ0aWZhY3RCdWNrZXQsXG4gICAgICAgICAgICAgIGlucHV0OiBidWlsZE91dHB1dCxcbiAgICAgICAgICAgICAgb2JqZWN0S2V5OiAnbGF0ZXN0L1RhaXdhbk1hbmRhcmluLmlwYSdcbiAgICAgICAgICAgIH0pXG4gICAgICAgICAgXVxuICAgICAgICB9XG4gICAgICBdXG4gICAgfSk7XG5cbiAgICAvLyBTTlMgVG9waWMgZm9yIG5vdGlmaWNhdGlvbnNcbiAgICBpZiAobm90aWZpY2F0aW9uRW1haWwpIHtcbiAgICAgIGNvbnN0IG5vdGlmaWNhdGlvblRvcGljID0gbmV3IHNucy5Ub3BpYyh0aGlzLCAnTm90aWZpY2F0aW9uVG9waWMnLCB7XG4gICAgICAgIHRvcGljTmFtZTogJ3RhaXdhbi1nYXJkZW4tYnVpbGQtbm90aWZpY2F0aW9ucydcbiAgICAgIH0pO1xuXG4gICAgICBub3RpZmljYXRpb25Ub3BpYy5hZGRTdWJzY3JpcHRpb24oXG4gICAgICAgIG5ldyBzdWJzY3JpcHRpb25zLkVtYWlsU3Vic2NyaXB0aW9uKG5vdGlmaWNhdGlvbkVtYWlsKVxuICAgICAgKTtcblxuICAgICAgLy8gQ2xvdWRXYXRjaCBBbGFybXNcbiAgICAgIG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsICdCdWlsZEZhaWx1cmVBbGFybScsIHtcbiAgICAgICAgbWV0cmljOiBidWlsZFByb2plY3QubWV0cmljRmFpbGVkQnVpbGRzKCksXG4gICAgICAgIHRocmVzaG9sZDogMSxcbiAgICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDEsXG4gICAgICAgIGFsYXJtRGVzY3JpcHRpb246ICdBbGVydCB3aGVuIGJ1aWxkIGZhaWxzJ1xuICAgICAgfSk7XG5cbiAgICAgIC8vIFBpcGVsaW5lIGZhaWx1cmUgbm90aWZpY2F0aW9uXG4gICAgICBwaXBlbGluZS5vblN0YXRlQ2hhbmdlKCdQaXBlbGluZVN0YXRlQ2hhbmdlJywge1xuICAgICAgICB0YXJnZXQ6IG5ldyBjZGsuYXdzX2V2ZW50c190YXJnZXRzLlNuc1RvcGljKG5vdGlmaWNhdGlvblRvcGljKSxcbiAgICAgICAgZGVzY3JpcHRpb246ICdQaXBlbGluZSBzdGF0ZSBjaGFuZ2Ugbm90aWZpY2F0aW9uJyxcbiAgICAgICAgZXZlbnRQYXR0ZXJuOiB7XG4gICAgICAgICAgZGV0YWlsOiB7XG4gICAgICAgICAgICBzdGF0ZTogWydGQUlMRUQnXVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgLy8gQ2xvdWRXYXRjaCBEYXNoYm9hcmRcbiAgICBjb25zdCBkYXNoYm9hcmQgPSBuZXcgY2xvdWR3YXRjaC5EYXNoYm9hcmQodGhpcywgJ0NJQ0REYXNoYm9hcmQnLCB7XG4gICAgICBkYXNoYm9hcmROYW1lOiAndGFpd2FuLWdhcmRlbi1jaWNkJyxcbiAgICAgIHdpZGdldHM6IFtcbiAgICAgICAgW1xuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgICAgICAgIHRpdGxlOiAnQnVpbGQgTWV0cmljcycsXG4gICAgICAgICAgICBsZWZ0OiBbYnVpbGRQcm9qZWN0Lm1ldHJpY1N1Y2NlZWRlZEJ1aWxkcygpXSxcbiAgICAgICAgICAgIHJpZ2h0OiBbYnVpbGRQcm9qZWN0Lm1ldHJpY0ZhaWxlZEJ1aWxkcygpXSxcbiAgICAgICAgICAgIHdpZHRoOiAxMixcbiAgICAgICAgICAgIGhlaWdodDogNlxuICAgICAgICAgIH0pLFxuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgICAgICAgIHRpdGxlOiAnQnVpbGQgRHVyYXRpb24nLFxuICAgICAgICAgICAgbGVmdDogW2J1aWxkUHJvamVjdC5tZXRyaWNEdXJhdGlvbigpXSxcbiAgICAgICAgICAgIHdpZHRoOiAxMixcbiAgICAgICAgICAgIGhlaWdodDogNlxuICAgICAgICAgIH0pXG4gICAgICAgIF0sXG4gICAgICAgIFtcbiAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5TaW5nbGVWYWx1ZVdpZGdldCh7XG4gICAgICAgICAgICB0aXRsZTogJ1RvdGFsIEJ1aWxkcycsXG4gICAgICAgICAgICBtZXRyaWNzOiBbYnVpbGRQcm9qZWN0Lm1ldHJpY0J1aWxkcygpXSxcbiAgICAgICAgICAgIHdpZHRoOiA2LFxuICAgICAgICAgICAgaGVpZ2h0OiA0XG4gICAgICAgICAgfSksXG4gICAgICAgICAgbmV3IGNsb3Vkd2F0Y2guU2luZ2xlVmFsdWVXaWRnZXQoe1xuICAgICAgICAgICAgdGl0bGU6ICdGYWlsZWQgQnVpbGRzJyxcbiAgICAgICAgICAgIG1ldHJpY3M6IFtidWlsZFByb2plY3QubWV0cmljRmFpbGVkQnVpbGRzKCldLFxuICAgICAgICAgICAgd2lkdGg6IDYsXG4gICAgICAgICAgICBoZWlnaHQ6IDRcbiAgICAgICAgICB9KSxcbiAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5TaW5nbGVWYWx1ZVdpZGdldCh7XG4gICAgICAgICAgICB0aXRsZTogJ1N1Y2NlZWRlZCBCdWlsZHMnLFxuICAgICAgICAgICAgbWV0cmljczogW2J1aWxkUHJvamVjdC5tZXRyaWNTdWNjZWVkZWRCdWlsZHMoKV0sXG4gICAgICAgICAgICB3aWR0aDogNixcbiAgICAgICAgICAgIGhlaWdodDogNFxuICAgICAgICAgIH0pLFxuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLlNpbmdsZVZhbHVlV2lkZ2V0KHtcbiAgICAgICAgICAgIHRpdGxlOiAnQXZnIER1cmF0aW9uJyxcbiAgICAgICAgICAgIG1ldHJpY3M6IFtidWlsZFByb2plY3QubWV0cmljRHVyYXRpb24oKV0sXG4gICAgICAgICAgICB3aWR0aDogNixcbiAgICAgICAgICAgIGhlaWdodDogNFxuICAgICAgICAgIH0pXG4gICAgICAgIF1cbiAgICAgIF1cbiAgICB9KTtcblxuICAgIC8vIE91dHB1dHNcbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnQXJ0aWZhY3RCdWNrZXROYW1lJywge1xuICAgICAgdmFsdWU6IGFydGlmYWN0QnVja2V0LmJ1Y2tldE5hbWUsXG4gICAgICBkZXNjcmlwdGlvbjogJ1MzIGJ1Y2tldCBmb3IgYnVpbGQgYXJ0aWZhY3RzJ1xuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ1BpcGVsaW5lVXJsJywge1xuICAgICAgdmFsdWU6IGBodHRwczovL2NvbnNvbGUuYXdzLmFtYXpvbi5jb20vY29kZXN1aXRlL2NvZGVwaXBlbGluZS9waXBlbGluZXMvJHtwaXBlbGluZS5waXBlbGluZU5hbWV9L3ZpZXdgLFxuICAgICAgZGVzY3JpcHRpb246ICdDb2RlUGlwZWxpbmUgY29uc29sZSBVUkwnXG4gICAgfSk7XG5cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnRGFzaGJvYXJkVXJsJywge1xuICAgICAgdmFsdWU6IGBodHRwczovL2NvbnNvbGUuYXdzLmFtYXpvbi5jb20vY2xvdWR3YXRjaC9ob21lP3JlZ2lvbj0ke3RoaXMucmVnaW9ufSNkYXNoYm9hcmRzOm5hbWU9JHtkYXNoYm9hcmQuZGFzaGJvYXJkTmFtZX1gLFxuICAgICAgZGVzY3JpcHRpb246ICdDbG91ZFdhdGNoIGRhc2hib2FyZCBVUkwnXG4gICAgfSk7XG4gIH1cbn0iXX0=
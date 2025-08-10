"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaiwanMandarinStack = void 0;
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
class TaiwanMandarinStack extends cdk.Stack {
    constructor(scope, id, props) {
        super(scope, id, props);
        const { githubOwner, githubRepo, githubBranch = 'main', notificationEmail } = props;
        // S3 Buckets
        const artifactBucket = new s3.Bucket(this, 'ArtifactBucket', {
            bucketName: `taiwan-mandarin-artifacts-${this.account}`,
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
            bucketName: `taiwan-mandarin-cache-${this.account}`,
            lifecycleRules: [{
                    id: 'delete-old-cache',
                    expiration: cdk.Duration.days(7)
                }],
            removalPolicy: cdk.RemovalPolicy.DESTROY,
            autoDeleteObjects: true
        });
        // Secrets Manager for sensitive credentials
        const appleCredentials = new secretsmanager.Secret(this, 'AppleCredentials', {
            secretName: 'taiwan-mandarin/apple-credentials',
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
            secretName: 'taiwan-mandarin/llm-api-keys',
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
            secretName: 'taiwan-mandarin/github-token',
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
            projectName: 'taiwan-mandarin-ios-build',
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
                name: 'taiwan-mandarin-${CODEBUILD_BUILD_NUMBER}',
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
            pipelineName: 'taiwan-mandarin-pipeline',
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
                topicName: 'taiwan-mandarin-build-notifications'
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
            dashboardName: 'taiwan-mandarin-cicd',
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
exports.TaiwanMandarinStack = TaiwanMandarinStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGFpd2FuLW1hbmRhcmluLXN0YWNrLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsidGFpd2FuLW1hbmRhcmluLXN0YWNrLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7OztBQUFBLG1DQUFtQztBQUNuQyx5Q0FBeUM7QUFDekMscURBQXFEO0FBQ3JELHVEQUF1RDtBQUN2RCw2REFBNkQ7QUFDN0QsNkVBQTZFO0FBQzdFLDJDQUEyQztBQUMzQyxpRUFBaUU7QUFDakUseURBQXlEO0FBQ3pELDJDQUEyQztBQUMzQyxtRUFBbUU7QUFXbkUsTUFBYSxtQkFBb0IsU0FBUSxHQUFHLENBQUMsS0FBSztJQUNoRCxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLEtBQStCO1FBQ3ZFLEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBRXhCLE1BQU0sRUFBRSxXQUFXLEVBQUUsVUFBVSxFQUFFLFlBQVksR0FBRyxNQUFNLEVBQUUsaUJBQWlCLEVBQUUsR0FBRyxLQUFLLENBQUM7UUFFcEYsYUFBYTtRQUNiLE1BQU0sY0FBYyxHQUFHLElBQUksRUFBRSxDQUFDLE1BQU0sQ0FBQyxJQUFJLEVBQUUsZ0JBQWdCLEVBQUU7WUFDM0QsVUFBVSxFQUFFLDZCQUE2QixJQUFJLENBQUMsT0FBTyxFQUFFO1lBQ3ZELFNBQVMsRUFBRSxJQUFJO1lBQ2YsVUFBVSxFQUFFLEVBQUUsQ0FBQyxnQkFBZ0IsQ0FBQyxVQUFVO1lBQzFDLGlCQUFpQixFQUFFLEVBQUUsQ0FBQyxpQkFBaUIsQ0FBQyxTQUFTO1lBQ2pELGNBQWMsRUFBRSxDQUFDO29CQUNmLEVBQUUsRUFBRSxzQkFBc0I7b0JBQzFCLFVBQVUsRUFBRSxHQUFHLENBQUMsUUFBUSxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUM7b0JBQ2pDLDJCQUEyQixFQUFFLEdBQUcsQ0FBQyxRQUFRLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQztpQkFDbEQsQ0FBQztZQUNGLGFBQWEsRUFBRSxHQUFHLENBQUMsYUFBYSxDQUFDLE9BQU87WUFDeEMsaUJBQWlCLEVBQUUsSUFBSTtTQUN4QixDQUFDLENBQUM7UUFFSCxNQUFNLFdBQVcsR0FBRyxJQUFJLEVBQUUsQ0FBQyxNQUFNLENBQUMsSUFBSSxFQUFFLGFBQWEsRUFBRTtZQUNyRCxVQUFVLEVBQUUseUJBQXlCLElBQUksQ0FBQyxPQUFPLEVBQUU7WUFDbkQsY0FBYyxFQUFFLENBQUM7b0JBQ2YsRUFBRSxFQUFFLGtCQUFrQjtvQkFDdEIsVUFBVSxFQUFFLEdBQUcsQ0FBQyxRQUFRLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQztpQkFDakMsQ0FBQztZQUNGLGFBQWEsRUFBRSxHQUFHLENBQUMsYUFBYSxDQUFDLE9BQU87WUFDeEMsaUJBQWlCLEVBQUUsSUFBSTtTQUN4QixDQUFDLENBQUM7UUFFSCw0Q0FBNEM7UUFDNUMsTUFBTSxnQkFBZ0IsR0FBRyxJQUFJLGNBQWMsQ0FBQyxNQUFNLENBQUMsSUFBSSxFQUFFLGtCQUFrQixFQUFFO1lBQzNFLFVBQVUsRUFBRSxtQ0FBbUM7WUFDL0MsV0FBVyxFQUFFLHdEQUF3RDtZQUNyRSxvQkFBb0IsRUFBRTtnQkFDcEIsb0JBQW9CLEVBQUUsSUFBSSxDQUFDLFNBQVMsQ0FBQztvQkFDbkMsUUFBUSxFQUFFLFlBQVk7b0JBQ3RCLFFBQVEsRUFBRSxZQUFZO29CQUN0QixNQUFNLEVBQUUsWUFBWTtvQkFDcEIsYUFBYSxFQUFFLFlBQVk7aUJBQzVCLENBQUM7Z0JBQ0YsaUJBQWlCLEVBQUUsTUFBTTthQUMxQjtTQUNGLENBQUMsQ0FBQztRQUVILE1BQU0sVUFBVSxHQUFHLElBQUksY0FBYyxDQUFDLE1BQU0sQ0FBQyxJQUFJLEVBQUUsWUFBWSxFQUFFO1lBQy9ELFVBQVUsRUFBRSw4QkFBOEI7WUFDMUMsV0FBVyxFQUFFLCtCQUErQjtZQUM1QyxvQkFBb0IsRUFBRTtnQkFDcEIsb0JBQW9CLEVBQUUsSUFBSSxDQUFDLFNBQVMsQ0FBQztvQkFDbkMsWUFBWSxFQUFFLFlBQVk7b0JBQzFCLFlBQVksRUFBRSxZQUFZO2lCQUMzQixDQUFDO2dCQUNGLGlCQUFpQixFQUFFLE1BQU07YUFDMUI7U0FDRixDQUFDLENBQUM7UUFFSCxxREFBcUQ7UUFFckQsMkNBQTJDO1FBQzNDLE1BQU0sV0FBVyxHQUFHLElBQUksY0FBYyxDQUFDLE1BQU0sQ0FBQyxJQUFJLEVBQUUsYUFBYSxFQUFFO1lBQ2pFLFVBQVUsRUFBRSw4QkFBOEI7WUFDMUMsV0FBVyxFQUFFLHNEQUFzRDtTQUNwRSxDQUFDLENBQUM7UUFFSCwrQ0FBK0M7UUFDL0MsTUFBTSxtQkFBbUIsR0FBRyxJQUFJLFFBQVEsQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLHFCQUFxQixFQUFFO1lBQzFFLFNBQVMsRUFBRSw4QkFBOEI7WUFDekMsWUFBWSxFQUFFLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxJQUFJLEVBQUUsUUFBUSxDQUFDLGFBQWEsQ0FBQyxNQUFNLEVBQUU7WUFDakUsT0FBTyxFQUFFLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxJQUFJLEVBQUUsUUFBUSxDQUFDLGFBQWEsQ0FBQyxNQUFNLEVBQUU7WUFDNUQsV0FBVyxFQUFFLFFBQVEsQ0FBQyxXQUFXLENBQUMsZUFBZTtZQUNqRCxtQkFBbUIsRUFBRSxLQUFLO1lBQzFCLGFBQWEsRUFBRSxHQUFHLENBQUMsYUFBYSxDQUFDLE1BQU07U0FDeEMsQ0FBQyxDQUFDO1FBRUgsTUFBTSxhQUFhLEdBQUcsSUFBSSxRQUFRLENBQUMsS0FBSyxDQUFDLElBQUksRUFBRSxlQUFlLEVBQUU7WUFDOUQsU0FBUyxFQUFFLHdCQUF3QjtZQUNuQyxZQUFZLEVBQUUsRUFBRSxJQUFJLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxRQUFRLENBQUMsYUFBYSxDQUFDLE1BQU0sRUFBRTtZQUNqRSxPQUFPLEVBQUUsRUFBRSxJQUFJLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxRQUFRLENBQUMsYUFBYSxDQUFDLE1BQU0sRUFBRTtZQUM1RCxXQUFXLEVBQUUsUUFBUSxDQUFDLFdBQVcsQ0FBQyxlQUFlO1lBQ2pELGFBQWEsRUFBRSxHQUFHLENBQUMsYUFBYSxDQUFDLE1BQU07U0FDeEMsQ0FBQyxDQUFDO1FBRUgsTUFBTSxhQUFhLEdBQUcsSUFBSSxRQUFRLENBQUMsS0FBSyxDQUFDLElBQUksRUFBRSxlQUFlLEVBQUU7WUFDOUQsU0FBUyxFQUFFLHdCQUF3QjtZQUNuQyxZQUFZLEVBQUUsRUFBRSxJQUFJLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxRQUFRLENBQUMsYUFBYSxDQUFDLE1BQU0sRUFBRTtZQUNqRSxPQUFPLEVBQUUsRUFBRSxJQUFJLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxRQUFRLENBQUMsYUFBYSxDQUFDLE1BQU0sRUFBRTtZQUM1RCxXQUFXLEVBQUUsUUFBUSxDQUFDLFdBQVcsQ0FBQyxlQUFlO1lBQ2pELGFBQWEsRUFBRSxHQUFHLENBQUMsYUFBYSxDQUFDLE1BQU07U0FDeEMsQ0FBQyxDQUFDO1FBRUgsTUFBTSxZQUFZLEdBQUcsSUFBSSxRQUFRLENBQUMsS0FBSyxDQUFDLElBQUksRUFBRSxjQUFjLEVBQUU7WUFDNUQsU0FBUyxFQUFFLHVCQUF1QjtZQUNsQyxZQUFZLEVBQUUsRUFBRSxJQUFJLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxRQUFRLENBQUMsYUFBYSxDQUFDLE1BQU0sRUFBRTtZQUNqRSxPQUFPLEVBQUUsRUFBRSxJQUFJLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxRQUFRLENBQUMsYUFBYSxDQUFDLE1BQU0sRUFBRTtZQUM1RCxXQUFXLEVBQUUsUUFBUSxDQUFDLFdBQVcsQ0FBQyxlQUFlO1lBQ2pELG1CQUFtQixFQUFFLEtBQUs7WUFDMUIsYUFBYSxFQUFFLEdBQUcsQ0FBQyxhQUFhLENBQUMsTUFBTTtTQUN4QyxDQUFDLENBQUM7UUFFSCxNQUFNLGVBQWUsR0FBRyxJQUFJLFFBQVEsQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLGlCQUFpQixFQUFFO1lBQ2xFLFNBQVMsRUFBRSwwQkFBMEI7WUFDckMsWUFBWSxFQUFFLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxJQUFJLEVBQUUsUUFBUSxDQUFDLGFBQWEsQ0FBQyxNQUFNLEVBQUU7WUFDakUsT0FBTyxFQUFFLEVBQUUsSUFBSSxFQUFFLElBQUksRUFBRSxJQUFJLEVBQUUsUUFBUSxDQUFDLGFBQWEsQ0FBQyxNQUFNLEVBQUU7WUFDNUQsV0FBVyxFQUFFLFFBQVEsQ0FBQyxXQUFXLENBQUMsZUFBZTtZQUNqRCxhQUFhLEVBQUUsR0FBRyxDQUFDLGFBQWEsQ0FBQyxNQUFNO1NBQ3hDLENBQUMsQ0FBQztRQUVILG1DQUFtQztRQUNuQyxNQUFNLFlBQVksR0FBRyxJQUFJLFNBQVMsQ0FBQyxPQUFPLENBQUMsSUFBSSxFQUFFLGlCQUFpQixFQUFFO1lBQ2xFLFdBQVcsRUFBRSwyQkFBMkI7WUFDeEMsTUFBTSxFQUFFLFNBQVMsQ0FBQyxNQUFNLENBQUMsTUFBTSxDQUFDO2dCQUM5QixLQUFLLEVBQUUsV0FBVztnQkFDbEIsSUFBSSxFQUFFLFVBQVU7Z0JBQ2hCLE9BQU8sRUFBRSxJQUFJO2dCQUNiLGNBQWMsRUFBRTtvQkFDZCxTQUFTLENBQUMsV0FBVzt5QkFDbEIsU0FBUyxDQUFDLFNBQVMsQ0FBQyxXQUFXLENBQUMsSUFBSSxDQUFDO3lCQUNyQyxXQUFXLENBQUMsWUFBWSxDQUFDO2lCQUM3QjthQUNGLENBQUM7WUFDRixXQUFXLEVBQUU7Z0JBQ1gsVUFBVSxFQUFFLFNBQVMsQ0FBQyxlQUFlLENBQUMsWUFBWTtnQkFDbEQsV0FBVyxFQUFFLFNBQVMsQ0FBQyxXQUFXLENBQUMsS0FBSztnQkFDeEMsVUFBVSxFQUFFLElBQUk7Z0JBQ2hCLG9CQUFvQixFQUFFO29CQUNwQixjQUFjLEVBQUU7d0JBQ2QsSUFBSSxFQUFFLFNBQVMsQ0FBQyw0QkFBNEIsQ0FBQyxlQUFlO3dCQUM1RCxLQUFLLEVBQUUsR0FBRyxnQkFBZ0IsQ0FBQyxTQUFTLFdBQVc7cUJBQ2hEO29CQUNELGNBQWMsRUFBRTt3QkFDZCxJQUFJLEVBQUUsU0FBUyxDQUFDLDRCQUE0QixDQUFDLGVBQWU7d0JBQzVELEtBQUssRUFBRSxHQUFHLGdCQUFnQixDQUFDLFNBQVMsV0FBVztxQkFDaEQ7b0JBQ0QsY0FBYyxFQUFFO3dCQUNkLElBQUksRUFBRSxTQUFTLENBQUMsNEJBQTRCLENBQUMsZUFBZTt3QkFDNUQsS0FBSyxFQUFFLEdBQUcsZ0JBQWdCLENBQUMsU0FBUyxnQkFBZ0I7cUJBQ3JEO29CQUNELGNBQWMsRUFBRTt3QkFDZCxJQUFJLEVBQUUsU0FBUyxDQUFDLDRCQUE0QixDQUFDLGVBQWU7d0JBQzVELEtBQUssRUFBRSxHQUFHLFVBQVUsQ0FBQyxTQUFTLGVBQWU7cUJBQzlDO29CQUNELGNBQWMsRUFBRTt3QkFDZCxJQUFJLEVBQUUsU0FBUyxDQUFDLDRCQUE0QixDQUFDLGVBQWU7d0JBQzVELEtBQUssRUFBRSxHQUFHLFVBQVUsQ0FBQyxTQUFTLGVBQWU7cUJBQzlDO29CQUNELHVEQUF1RDtpQkFDeEQ7YUFDRjtZQUNELFNBQVMsRUFBRSxTQUFTLENBQUMsU0FBUyxDQUFDLEVBQUUsQ0FBQztnQkFDaEMsTUFBTSxFQUFFLGNBQWM7Z0JBQ3RCLElBQUksRUFBRSxRQUFRO2dCQUNkLElBQUksRUFBRSwyQ0FBMkM7Z0JBQ2pELFVBQVUsRUFBRSxJQUFJO2dCQUNoQixVQUFVLEVBQUUsSUFBSTthQUNqQixDQUFDO1lBQ0YsMENBQTBDO1lBQzFDLEtBQUssRUFBRSxTQUFTLENBQUMsS0FBSyxDQUFDLEtBQUssQ0FBQyxTQUFTLENBQUMsY0FBYyxDQUFDLE1BQU0sQ0FBQztZQUM3RCxPQUFPLEVBQUUsR0FBRyxDQUFDLFFBQVEsQ0FBQyxPQUFPLENBQUMsRUFBRSxDQUFDO1NBQ2xDLENBQUMsQ0FBQztRQUVILG9CQUFvQjtRQUNwQixjQUFjLENBQUMsY0FBYyxDQUFDLFlBQVksQ0FBQyxDQUFDO1FBQzVDLFdBQVcsQ0FBQyxjQUFjLENBQUMsWUFBWSxDQUFDLENBQUM7UUFDekMsZ0JBQWdCLENBQUMsU0FBUyxDQUFDLFlBQVksQ0FBQyxDQUFDO1FBQ3pDLFVBQVUsQ0FBQyxTQUFTLENBQUMsWUFBWSxDQUFDLENBQUM7UUFFbkMsc0VBQXNFO1FBQ3RFLFlBQVksQ0FBQyxlQUFlLENBQUMsSUFBSSxHQUFHLENBQUMsZUFBZSxDQUFDO1lBQ25ELE9BQU8sRUFBRTtnQkFDUCwwQkFBMEI7Z0JBQzFCLHlCQUF5QjtnQkFDekIsc0JBQXNCO2dCQUN0Qix3QkFBd0I7Z0JBQ3hCLG1CQUFtQjtnQkFDbkIsMEJBQTBCO2FBQzNCO1lBQ0QsU0FBUyxFQUFFLENBQUMsR0FBRyxDQUFDO1NBQ2pCLENBQUMsQ0FBQyxDQUFDO1FBRUosaUNBQWlDO1FBQ2pDLE1BQU0sWUFBWSxHQUFHLElBQUksWUFBWSxDQUFDLFFBQVEsRUFBRSxDQUFDO1FBQ2pELE1BQU0sV0FBVyxHQUFHLElBQUksWUFBWSxDQUFDLFFBQVEsRUFBRSxDQUFDO1FBRWhELE1BQU0sUUFBUSxHQUFHLElBQUksWUFBWSxDQUFDLFFBQVEsQ0FBQyxJQUFJLEVBQUUsVUFBVSxFQUFFO1lBQzNELFlBQVksRUFBRSwwQkFBMEI7WUFDeEMsY0FBYyxFQUFFLGNBQWM7WUFDOUIsTUFBTSxFQUFFO2dCQUNOO29CQUNFLFNBQVMsRUFBRSxRQUFRO29CQUNuQixPQUFPLEVBQUU7d0JBQ1AsSUFBSSxvQkFBb0IsQ0FBQyxrQkFBa0IsQ0FBQzs0QkFDMUMsVUFBVSxFQUFFLGVBQWU7NEJBQzNCLEtBQUssRUFBRSxXQUFXOzRCQUNsQixJQUFJLEVBQUUsVUFBVTs0QkFDaEIsTUFBTSxFQUFFLFlBQVk7NEJBQ3BCLFVBQVUsRUFBRSxXQUFXLENBQUMsbUJBQW1CLENBQUMsT0FBTyxDQUFDOzRCQUNwRCxNQUFNLEVBQUUsWUFBWTt5QkFDckIsQ0FBQztxQkFDSDtpQkFDRjtnQkFDRDtvQkFDRSxTQUFTLEVBQUUsT0FBTztvQkFDbEIsT0FBTyxFQUFFO3dCQUNQLElBQUksb0JBQW9CLENBQUMsZUFBZSxDQUFDOzRCQUN2QyxVQUFVLEVBQUUsZUFBZTs0QkFDM0IsT0FBTyxFQUFFLFlBQVk7NEJBQ3JCLEtBQUssRUFBRSxZQUFZOzRCQUNuQixPQUFPLEVBQUUsQ0FBQyxXQUFXLENBQUM7eUJBQ3ZCLENBQUM7cUJBQ0g7aUJBQ0Y7Z0JBQ0Q7b0JBQ0UsU0FBUyxFQUFFLFFBQVE7b0JBQ25CLE9BQU8sRUFBRTt3QkFDUCxJQUFJLG9CQUFvQixDQUFDLGNBQWMsQ0FBQzs0QkFDdEMsVUFBVSxFQUFFLGNBQWM7NEJBQzFCLE1BQU0sRUFBRSxjQUFjOzRCQUN0QixLQUFLLEVBQUUsV0FBVzs0QkFDbEIsU0FBUyxFQUFFLDJCQUEyQjt5QkFDdkMsQ0FBQztxQkFDSDtpQkFDRjthQUNGO1NBQ0YsQ0FBQyxDQUFDO1FBRUgsOEJBQThCO1FBQzlCLElBQUksaUJBQWlCLEVBQUUsQ0FBQztZQUN0QixNQUFNLGlCQUFpQixHQUFHLElBQUksR0FBRyxDQUFDLEtBQUssQ0FBQyxJQUFJLEVBQUUsbUJBQW1CLEVBQUU7Z0JBQ2pFLFNBQVMsRUFBRSxxQ0FBcUM7YUFDakQsQ0FBQyxDQUFDO1lBRUgsaUJBQWlCLENBQUMsZUFBZSxDQUMvQixJQUFJLGFBQWEsQ0FBQyxpQkFBaUIsQ0FBQyxpQkFBaUIsQ0FBQyxDQUN2RCxDQUFDO1lBRUYsb0JBQW9CO1lBQ3BCLElBQUksVUFBVSxDQUFDLEtBQUssQ0FBQyxJQUFJLEVBQUUsbUJBQW1CLEVBQUU7Z0JBQzlDLE1BQU0sRUFBRSxZQUFZLENBQUMsa0JBQWtCLEVBQUU7Z0JBQ3pDLFNBQVMsRUFBRSxDQUFDO2dCQUNaLGlCQUFpQixFQUFFLENBQUM7Z0JBQ3BCLGdCQUFnQixFQUFFLHdCQUF3QjthQUMzQyxDQUFDLENBQUM7WUFFSCxnQ0FBZ0M7WUFDaEMsUUFBUSxDQUFDLGFBQWEsQ0FBQyxxQkFBcUIsRUFBRTtnQkFDNUMsTUFBTSxFQUFFLElBQUksR0FBRyxDQUFDLGtCQUFrQixDQUFDLFFBQVEsQ0FBQyxpQkFBaUIsQ0FBQztnQkFDOUQsV0FBVyxFQUFFLG9DQUFvQztnQkFDakQsWUFBWSxFQUFFO29CQUNaLE1BQU0sRUFBRTt3QkFDTixLQUFLLEVBQUUsQ0FBQyxRQUFRLENBQUM7cUJBQ2xCO2lCQUNGO2FBQ0YsQ0FBQyxDQUFDO1FBQ0wsQ0FBQztRQUVELHVCQUF1QjtRQUN2QixNQUFNLFNBQVMsR0FBRyxJQUFJLFVBQVUsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLGVBQWUsRUFBRTtZQUNoRSxhQUFhLEVBQUUsc0JBQXNCO1lBQ3JDLE9BQU8sRUFBRTtnQkFDUDtvQkFDRSxJQUFJLFVBQVUsQ0FBQyxXQUFXLENBQUM7d0JBQ3pCLEtBQUssRUFBRSxlQUFlO3dCQUN0QixJQUFJLEVBQUUsQ0FBQyxZQUFZLENBQUMscUJBQXFCLEVBQUUsQ0FBQzt3QkFDNUMsS0FBSyxFQUFFLENBQUMsWUFBWSxDQUFDLGtCQUFrQixFQUFFLENBQUM7d0JBQzFDLEtBQUssRUFBRSxFQUFFO3dCQUNULE1BQU0sRUFBRSxDQUFDO3FCQUNWLENBQUM7b0JBQ0YsSUFBSSxVQUFVLENBQUMsV0FBVyxDQUFDO3dCQUN6QixLQUFLLEVBQUUsZ0JBQWdCO3dCQUN2QixJQUFJLEVBQUUsQ0FBQyxZQUFZLENBQUMsY0FBYyxFQUFFLENBQUM7d0JBQ3JDLEtBQUssRUFBRSxFQUFFO3dCQUNULE1BQU0sRUFBRSxDQUFDO3FCQUNWLENBQUM7aUJBQ0g7Z0JBQ0Q7b0JBQ0UsSUFBSSxVQUFVLENBQUMsaUJBQWlCLENBQUM7d0JBQy9CLEtBQUssRUFBRSxjQUFjO3dCQUNyQixPQUFPLEVBQUUsQ0FBQyxZQUFZLENBQUMsWUFBWSxFQUFFLENBQUM7d0JBQ3RDLEtBQUssRUFBRSxDQUFDO3dCQUNSLE1BQU0sRUFBRSxDQUFDO3FCQUNWLENBQUM7b0JBQ0YsSUFBSSxVQUFVLENBQUMsaUJBQWlCLENBQUM7d0JBQy9CLEtBQUssRUFBRSxlQUFlO3dCQUN0QixPQUFPLEVBQUUsQ0FBQyxZQUFZLENBQUMsa0JBQWtCLEVBQUUsQ0FBQzt3QkFDNUMsS0FBSyxFQUFFLENBQUM7d0JBQ1IsTUFBTSxFQUFFLENBQUM7cUJBQ1YsQ0FBQztvQkFDRixJQUFJLFVBQVUsQ0FBQyxpQkFBaUIsQ0FBQzt3QkFDL0IsS0FBSyxFQUFFLGtCQUFrQjt3QkFDekIsT0FBTyxFQUFFLENBQUMsWUFBWSxDQUFDLHFCQUFxQixFQUFFLENBQUM7d0JBQy9DLEtBQUssRUFBRSxDQUFDO3dCQUNSLE1BQU0sRUFBRSxDQUFDO3FCQUNWLENBQUM7b0JBQ0YsSUFBSSxVQUFVLENBQUMsaUJBQWlCLENBQUM7d0JBQy9CLEtBQUssRUFBRSxjQUFjO3dCQUNyQixPQUFPLEVBQUUsQ0FBQyxZQUFZLENBQUMsY0FBYyxFQUFFLENBQUM7d0JBQ3hDLEtBQUssRUFBRSxDQUFDO3dCQUNSLE1BQU0sRUFBRSxDQUFDO3FCQUNWLENBQUM7aUJBQ0g7YUFDRjtTQUNGLENBQUMsQ0FBQztRQUVILFVBQVU7UUFDVixJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLG9CQUFvQixFQUFFO1lBQzVDLEtBQUssRUFBRSxjQUFjLENBQUMsVUFBVTtZQUNoQyxXQUFXLEVBQUUsK0JBQStCO1NBQzdDLENBQUMsQ0FBQztRQUVILElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsYUFBYSxFQUFFO1lBQ3JDLEtBQUssRUFBRSxtRUFBbUUsUUFBUSxDQUFDLFlBQVksT0FBTztZQUN0RyxXQUFXLEVBQUUsMEJBQTBCO1NBQ3hDLENBQUMsQ0FBQztRQUVILElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsY0FBYyxFQUFFO1lBQ3RDLEtBQUssRUFBRSx5REFBeUQsSUFBSSxDQUFDLE1BQU0sb0JBQW9CLFNBQVMsQ0FBQyxhQUFhLEVBQUU7WUFDeEgsV0FBVyxFQUFFLDBCQUEwQjtTQUN4QyxDQUFDLENBQUM7SUFDTCxDQUFDO0NBQ0Y7QUFqVUQsa0RBaVVDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgY2RrIGZyb20gJ2F3cy1jZGstbGliJztcbmltcG9ydCAqIGFzIHMzIGZyb20gJ2F3cy1jZGstbGliL2F3cy1zMyc7XG5pbXBvcnQgKiBhcyBkeW5hbW9kYiBmcm9tICdhd3MtY2RrLWxpYi9hd3MtZHluYW1vZGInO1xuaW1wb3J0ICogYXMgY29kZWJ1aWxkIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jb2RlYnVpbGQnO1xuaW1wb3J0ICogYXMgY29kZXBpcGVsaW5lIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jb2RlcGlwZWxpbmUnO1xuaW1wb3J0ICogYXMgY29kZXBpcGVsaW5lX2FjdGlvbnMgZnJvbSAnYXdzLWNkay1saWIvYXdzLWNvZGVwaXBlbGluZS1hY3Rpb25zJztcbmltcG9ydCAqIGFzIGlhbSBmcm9tICdhd3MtY2RrLWxpYi9hd3MtaWFtJztcbmltcG9ydCAqIGFzIHNlY3JldHNtYW5hZ2VyIGZyb20gJ2F3cy1jZGstbGliL2F3cy1zZWNyZXRzbWFuYWdlcic7XG5pbXBvcnQgKiBhcyBjbG91ZHdhdGNoIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jbG91ZHdhdGNoJztcbmltcG9ydCAqIGFzIHNucyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc25zJztcbmltcG9ydCAqIGFzIHN1YnNjcmlwdGlvbnMgZnJvbSAnYXdzLWNkay1saWIvYXdzLXNucy1zdWJzY3JpcHRpb25zJztcbmltcG9ydCB7IENvbnN0cnVjdCB9IGZyb20gJ2NvbnN0cnVjdHMnO1xuXG5leHBvcnQgaW50ZXJmYWNlIFRhaXdhbk1hbmRhcmluU3RhY2tQcm9wcyBleHRlbmRzIGNkay5TdGFja1Byb3BzIHtcbiAgZ2l0aHViT3duZXI6IHN0cmluZztcbiAgZ2l0aHViUmVwbzogc3RyaW5nO1xuICBnaXRodWJCcmFuY2g/OiBzdHJpbmc7XG4gIG5vdGlmaWNhdGlvbkVtYWlsPzogc3RyaW5nO1xuICBkb21haW5OYW1lPzogc3RyaW5nO1xufVxuXG5leHBvcnQgY2xhc3MgVGFpd2FuTWFuZGFyaW5TdGFjayBleHRlbmRzIGNkay5TdGFjayB7XG4gIGNvbnN0cnVjdG9yKHNjb3BlOiBDb25zdHJ1Y3QsIGlkOiBzdHJpbmcsIHByb3BzOiBUYWl3YW5NYW5kYXJpblN0YWNrUHJvcHMpIHtcbiAgICBzdXBlcihzY29wZSwgaWQsIHByb3BzKTtcblxuICAgIGNvbnN0IHsgZ2l0aHViT3duZXIsIGdpdGh1YlJlcG8sIGdpdGh1YkJyYW5jaCA9ICdtYWluJywgbm90aWZpY2F0aW9uRW1haWwgfSA9IHByb3BzO1xuXG4gICAgLy8gUzMgQnVja2V0c1xuICAgIGNvbnN0IGFydGlmYWN0QnVja2V0ID0gbmV3IHMzLkJ1Y2tldCh0aGlzLCAnQXJ0aWZhY3RCdWNrZXQnLCB7XG4gICAgICBidWNrZXROYW1lOiBgdGFpd2FuLW1hbmRhcmluLWFydGlmYWN0cy0ke3RoaXMuYWNjb3VudH1gLFxuICAgICAgdmVyc2lvbmVkOiB0cnVlLFxuICAgICAgZW5jcnlwdGlvbjogczMuQnVja2V0RW5jcnlwdGlvbi5TM19NQU5BR0VELFxuICAgICAgYmxvY2tQdWJsaWNBY2Nlc3M6IHMzLkJsb2NrUHVibGljQWNjZXNzLkJMT0NLX0FMTCxcbiAgICAgIGxpZmVjeWNsZVJ1bGVzOiBbe1xuICAgICAgICBpZDogJ2RlbGV0ZS1vbGQtYXJ0aWZhY3RzJyxcbiAgICAgICAgZXhwaXJhdGlvbjogY2RrLkR1cmF0aW9uLmRheXMoMzApLFxuICAgICAgICBub25jdXJyZW50VmVyc2lvbkV4cGlyYXRpb246IGNkay5EdXJhdGlvbi5kYXlzKDcpXG4gICAgICB9XSxcbiAgICAgIHJlbW92YWxQb2xpY3k6IGNkay5SZW1vdmFsUG9saWN5LkRFU1RST1ksXG4gICAgICBhdXRvRGVsZXRlT2JqZWN0czogdHJ1ZVxuICAgIH0pO1xuXG4gICAgY29uc3QgY2FjaGVCdWNrZXQgPSBuZXcgczMuQnVja2V0KHRoaXMsICdDYWNoZUJ1Y2tldCcsIHtcbiAgICAgIGJ1Y2tldE5hbWU6IGB0YWl3YW4tbWFuZGFyaW4tY2FjaGUtJHt0aGlzLmFjY291bnR9YCxcbiAgICAgIGxpZmVjeWNsZVJ1bGVzOiBbe1xuICAgICAgICBpZDogJ2RlbGV0ZS1vbGQtY2FjaGUnLFxuICAgICAgICBleHBpcmF0aW9uOiBjZGsuRHVyYXRpb24uZGF5cyg3KVxuICAgICAgfV0sXG4gICAgICByZW1vdmFsUG9saWN5OiBjZGsuUmVtb3ZhbFBvbGljeS5ERVNUUk9ZLFxuICAgICAgYXV0b0RlbGV0ZU9iamVjdHM6IHRydWVcbiAgICB9KTtcblxuICAgIC8vIFNlY3JldHMgTWFuYWdlciBmb3Igc2Vuc2l0aXZlIGNyZWRlbnRpYWxzXG4gICAgY29uc3QgYXBwbGVDcmVkZW50aWFscyA9IG5ldyBzZWNyZXRzbWFuYWdlci5TZWNyZXQodGhpcywgJ0FwcGxlQ3JlZGVudGlhbHMnLCB7XG4gICAgICBzZWNyZXROYW1lOiAndGFpd2FuLW1hbmRhcmluL2FwcGxlLWNyZWRlbnRpYWxzJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnQXBwbGUgRGV2ZWxvcGVyIGNlcnRpZmljYXRlcyBhbmQgcHJvdmlzaW9uaW5nIHByb2ZpbGVzJyxcbiAgICAgIGdlbmVyYXRlU2VjcmV0U3RyaW5nOiB7XG4gICAgICAgIHNlY3JldFN0cmluZ1RlbXBsYXRlOiBKU09OLnN0cmluZ2lmeSh7XG4gICAgICAgICAgdXNlcm5hbWU6ICdSRVBMQUNFX01FJyxcbiAgICAgICAgICBwYXNzd29yZDogJ1JFUExBQ0VfTUUnLFxuICAgICAgICAgIHRlYW1JZDogJ1JFUExBQ0VfTUUnLFxuICAgICAgICAgIG1hdGNoUGFzc3dvcmQ6ICdSRVBMQUNFX01FJ1xuICAgICAgICB9KSxcbiAgICAgICAgZ2VuZXJhdGVTdHJpbmdLZXk6ICd0ZW1wJ1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgY29uc3QgbGxtQXBpS2V5cyA9IG5ldyBzZWNyZXRzbWFuYWdlci5TZWNyZXQodGhpcywgJ0xMTUFwaUtleXMnLCB7XG4gICAgICBzZWNyZXROYW1lOiAndGFpd2FuLW1hbmRhcmluL2xsbS1hcGkta2V5cycsXG4gICAgICBkZXNjcmlwdGlvbjogJ0FQSSBrZXlzIGZvciBDbGF1ZGUgYW5kIEdQVC00JyxcbiAgICAgIGdlbmVyYXRlU2VjcmV0U3RyaW5nOiB7XG4gICAgICAgIHNlY3JldFN0cmluZ1RlbXBsYXRlOiBKU09OLnN0cmluZ2lmeSh7XG4gICAgICAgICAgY2xhdWRlQXBpS2V5OiAnUkVQTEFDRV9NRScsXG4gICAgICAgICAgb3BlbmFpQXBpS2V5OiAnUkVQTEFDRV9NRSdcbiAgICAgICAgfSksXG4gICAgICAgIGdlbmVyYXRlU3RyaW5nS2V5OiAndGVtcCdcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIC8vIFJlbW92ZWQgTkFUUyBjcmVkZW50aWFscyAtIHVzaW5nIER5bmFtb0RCIGRpcmVjdGx5XG5cbiAgICAvLyBHaXRIdWIgVG9rZW4gKHN0b3JlZCBpbiBTZWNyZXRzIE1hbmFnZXIpXG4gICAgY29uc3QgZ2l0aHViVG9rZW4gPSBuZXcgc2VjcmV0c21hbmFnZXIuU2VjcmV0KHRoaXMsICdHaXRIdWJUb2tlbicsIHtcbiAgICAgIHNlY3JldE5hbWU6ICd0YWl3YW4tbWFuZGFyaW4vZ2l0aHViLXRva2VuJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnR2l0SHViIHBlcnNvbmFsIGFjY2VzcyB0b2tlbiBmb3IgcHJpdmF0ZSByZXBvIGFjY2VzcydcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSBEeW5hbW9EQiB0YWJsZXMgZm9yIGRpcmVjdCBpT1MgYWNjZXNzXG4gICAgY29uc3QgbGVhcm5pbmdFdmVudHNUYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnTGVhcm5pbmdFdmVudHNUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZTogJ1RhaXdhbk1hbmRhcmluTGVhcm5pbmdFdmVudHMnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7IG5hbWU6ICdQSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgICBzb3J0S2V5OiB7IG5hbWU6ICdTSycsIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HIH0sXG4gICAgICBiaWxsaW5nTW9kZTogZHluYW1vZGIuQmlsbGluZ01vZGUuUEFZX1BFUl9SRVFVRVNULFxuICAgICAgdGltZVRvTGl2ZUF0dHJpYnV0ZTogJ3R0bCcsXG4gICAgICByZW1vdmFsUG9saWN5OiBjZGsuUmVtb3ZhbFBvbGljeS5SRVRBSU4sXG4gICAgfSk7XG5cbiAgICBjb25zdCBwcm9ncmVzc1RhYmxlID0gbmV3IGR5bmFtb2RiLlRhYmxlKHRoaXMsICdQcm9ncmVzc1RhYmxlJywge1xuICAgICAgdGFibGVOYW1lOiAnVGFpd2FuTWFuZGFyaW5Qcm9ncmVzcycsXG4gICAgICBwYXJ0aXRpb25LZXk6IHsgbmFtZTogJ1BLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIHNvcnRLZXk6IHsgbmFtZTogJ1NLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIGJpbGxpbmdNb2RlOiBkeW5hbW9kYi5CaWxsaW5nTW9kZS5QQVlfUEVSX1JFUVVFU1QsXG4gICAgICByZW1vdmFsUG9saWN5OiBjZGsuUmVtb3ZhbFBvbGljeS5SRVRBSU4sXG4gICAgfSk7XG5cbiAgICBjb25zdCBzY2hlZHVsZVRhYmxlID0gbmV3IGR5bmFtb2RiLlRhYmxlKHRoaXMsICdTY2hlZHVsZVRhYmxlJywge1xuICAgICAgdGFibGVOYW1lOiAnVGFpd2FuTWFuZGFyaW5TY2hlZHVsZScsXG4gICAgICBwYXJ0aXRpb25LZXk6IHsgbmFtZTogJ1BLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIHNvcnRLZXk6IHsgbmFtZTogJ1NLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIGJpbGxpbmdNb2RlOiBkeW5hbW9kYi5CaWxsaW5nTW9kZS5QQVlfUEVSX1JFUVVFU1QsXG4gICAgICByZW1vdmFsUG9saWN5OiBjZGsuUmVtb3ZhbFBvbGljeS5SRVRBSU4sXG4gICAgfSk7XG5cbiAgICBjb25zdCBjb250ZW50VGFibGUgPSBuZXcgZHluYW1vZGIuVGFibGUodGhpcywgJ0NvbnRlbnRUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZTogJ1RhaXdhbk1hbmRhcmluQ29udGVudCcsXG4gICAgICBwYXJ0aXRpb25LZXk6IHsgbmFtZTogJ1BLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIHNvcnRLZXk6IHsgbmFtZTogJ1NLJywgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkcgfSxcbiAgICAgIGJpbGxpbmdNb2RlOiBkeW5hbW9kYi5CaWxsaW5nTW9kZS5QQVlfUEVSX1JFUVVFU1QsXG4gICAgICB0aW1lVG9MaXZlQXR0cmlidXRlOiAndHRsJyxcbiAgICAgIHJlbW92YWxQb2xpY3k6IGNkay5SZW1vdmFsUG9saWN5LlJFVEFJTixcbiAgICB9KTtcblxuICAgIGNvbnN0IGdhbWVTY29yZXNUYWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnR2FtZVNjb3Jlc1RhYmxlJywge1xuICAgICAgdGFibGVOYW1lOiAnVGFpd2FuTWFuZGFyaW5HYW1lU2NvcmVzJyxcbiAgICAgIHBhcnRpdGlvbktleTogeyBuYW1lOiAnUEsnLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgc29ydEtleTogeyBuYW1lOiAnU0snLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgYmlsbGluZ01vZGU6IGR5bmFtb2RiLkJpbGxpbmdNb2RlLlBBWV9QRVJfUkVRVUVTVCxcbiAgICAgIHJlbW92YWxQb2xpY3k6IGNkay5SZW1vdmFsUG9saWN5LlJFVEFJTixcbiAgICB9KTtcblxuICAgIC8vIENvZGVCdWlsZCBQcm9qZWN0IGZvciBpT1MgYnVpbGRzXG4gICAgY29uc3QgYnVpbGRQcm9qZWN0ID0gbmV3IGNvZGVidWlsZC5Qcm9qZWN0KHRoaXMsICdpT1NCdWlsZFByb2plY3QnLCB7XG4gICAgICBwcm9qZWN0TmFtZTogJ3RhaXdhbi1tYW5kYXJpbi1pb3MtYnVpbGQnLFxuICAgICAgc291cmNlOiBjb2RlYnVpbGQuU291cmNlLmdpdEh1Yih7XG4gICAgICAgIG93bmVyOiBnaXRodWJPd25lcixcbiAgICAgICAgcmVwbzogZ2l0aHViUmVwbyxcbiAgICAgICAgd2ViaG9vazogdHJ1ZSxcbiAgICAgICAgd2ViaG9va0ZpbHRlcnM6IFtcbiAgICAgICAgICBjb2RlYnVpbGQuRmlsdGVyR3JvdXBcbiAgICAgICAgICAgIC5pbkV2ZW50T2YoY29kZWJ1aWxkLkV2ZW50QWN0aW9uLlBVU0gpXG4gICAgICAgICAgICAuYW5kQnJhbmNoSXMoZ2l0aHViQnJhbmNoKVxuICAgICAgICBdXG4gICAgICB9KSxcbiAgICAgIGVudmlyb25tZW50OiB7XG4gICAgICAgIGJ1aWxkSW1hZ2U6IGNvZGVidWlsZC5MaW51eEJ1aWxkSW1hZ2UuU1RBTkRBUkRfN18wLFxuICAgICAgICBjb21wdXRlVHlwZTogY29kZWJ1aWxkLkNvbXB1dGVUeXBlLkxBUkdFLFxuICAgICAgICBwcml2aWxlZ2VkOiB0cnVlLFxuICAgICAgICBlbnZpcm9ubWVudFZhcmlhYmxlczoge1xuICAgICAgICAgIEFQUExFX1VTRVJOQU1FOiB7XG4gICAgICAgICAgICB0eXBlOiBjb2RlYnVpbGQuQnVpbGRFbnZpcm9ubWVudFZhcmlhYmxlVHlwZS5TRUNSRVRTX01BTkFHRVIsXG4gICAgICAgICAgICB2YWx1ZTogYCR7YXBwbGVDcmVkZW50aWFscy5zZWNyZXRBcm59OnVzZXJuYW1lYFxuICAgICAgICAgIH0sXG4gICAgICAgICAgQVBQTEVfUEFTU1dPUkQ6IHtcbiAgICAgICAgICAgIHR5cGU6IGNvZGVidWlsZC5CdWlsZEVudmlyb25tZW50VmFyaWFibGVUeXBlLlNFQ1JFVFNfTUFOQUdFUixcbiAgICAgICAgICAgIHZhbHVlOiBgJHthcHBsZUNyZWRlbnRpYWxzLnNlY3JldEFybn06cGFzc3dvcmRgXG4gICAgICAgICAgfSxcbiAgICAgICAgICBNQVRDSF9QQVNTV09SRDoge1xuICAgICAgICAgICAgdHlwZTogY29kZWJ1aWxkLkJ1aWxkRW52aXJvbm1lbnRWYXJpYWJsZVR5cGUuU0VDUkVUU19NQU5BR0VSLFxuICAgICAgICAgICAgdmFsdWU6IGAke2FwcGxlQ3JlZGVudGlhbHMuc2VjcmV0QXJufTptYXRjaFBhc3N3b3JkYFxuICAgICAgICAgIH0sXG4gICAgICAgICAgQ0xBVURFX0FQSV9LRVk6IHtcbiAgICAgICAgICAgIHR5cGU6IGNvZGVidWlsZC5CdWlsZEVudmlyb25tZW50VmFyaWFibGVUeXBlLlNFQ1JFVFNfTUFOQUdFUixcbiAgICAgICAgICAgIHZhbHVlOiBgJHtsbG1BcGlLZXlzLnNlY3JldEFybn06Y2xhdWRlQXBpS2V5YFxuICAgICAgICAgIH0sXG4gICAgICAgICAgT1BFTkFJX0FQSV9LRVk6IHtcbiAgICAgICAgICAgIHR5cGU6IGNvZGVidWlsZC5CdWlsZEVudmlyb25tZW50VmFyaWFibGVUeXBlLlNFQ1JFVFNfTUFOQUdFUixcbiAgICAgICAgICAgIHZhbHVlOiBgJHtsbG1BcGlLZXlzLnNlY3JldEFybn06b3BlbmFpQXBpS2V5YFxuICAgICAgICAgIH0sXG4gICAgICAgICAgLy8gTkFUUyBjb25maWd1cmF0aW9uIHJlbW92ZWQgLSB1c2luZyBEeW5hbW9EQiBkaXJlY3RseVxuICAgICAgICB9XG4gICAgICB9LFxuICAgICAgYXJ0aWZhY3RzOiBjb2RlYnVpbGQuQXJ0aWZhY3RzLnMzKHtcbiAgICAgICAgYnVja2V0OiBhcnRpZmFjdEJ1Y2tldCxcbiAgICAgICAgcGF0aDogJ2J1aWxkcycsXG4gICAgICAgIG5hbWU6ICd0YWl3YW4tbWFuZGFyaW4tJHtDT0RFQlVJTERfQlVJTERfTlVNQkVSfScsXG4gICAgICAgIHBhY2thZ2VaaXA6IHRydWUsXG4gICAgICAgIGVuY3J5cHRpb246IHRydWVcbiAgICAgIH0pLFxuICAgICAgLy8gQ2FjaGUgY29uZmlndXJhdGlvbiB1c2luZyBsb2NhbCBzdG9yYWdlXG4gICAgICBjYWNoZTogY29kZWJ1aWxkLkNhY2hlLmxvY2FsKGNvZGVidWlsZC5Mb2NhbENhY2hlTW9kZS5TT1VSQ0UpLFxuICAgICAgdGltZW91dDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNjApXG4gICAgfSk7XG5cbiAgICAvLyBHcmFudCBwZXJtaXNzaW9uc1xuICAgIGFydGlmYWN0QnVja2V0LmdyYW50UmVhZFdyaXRlKGJ1aWxkUHJvamVjdCk7XG4gICAgY2FjaGVCdWNrZXQuZ3JhbnRSZWFkV3JpdGUoYnVpbGRQcm9qZWN0KTtcbiAgICBhcHBsZUNyZWRlbnRpYWxzLmdyYW50UmVhZChidWlsZFByb2plY3QpO1xuICAgIGxsbUFwaUtleXMuZ3JhbnRSZWFkKGJ1aWxkUHJvamVjdCk7XG5cbiAgICAvLyBEZXZpY2UgRmFybSBwZXJtaXNzaW9ucyAoc2ltcGxpZmllZCAtIHVzaW5nIGVtdWxhdG9ycyBpbiBDb2RlQnVpbGQpXG4gICAgYnVpbGRQcm9qZWN0LmFkZFRvUm9sZVBvbGljeShuZXcgaWFtLlBvbGljeVN0YXRlbWVudCh7XG4gICAgICBhY3Rpb25zOiBbXG4gICAgICAgICdkZXZpY2VmYXJtOkNyZWF0ZVByb2plY3QnLFxuICAgICAgICAnZGV2aWNlZmFybTpDcmVhdGVVcGxvYWQnLFxuICAgICAgICAnZGV2aWNlZmFybTpHZXRVcGxvYWQnLFxuICAgICAgICAnZGV2aWNlZmFybTpTY2hlZHVsZVJ1bicsXG4gICAgICAgICdkZXZpY2VmYXJtOkdldFJ1bicsXG4gICAgICAgICdkZXZpY2VmYXJtOkxpc3RBcnRpZmFjdHMnXG4gICAgICBdLFxuICAgICAgcmVzb3VyY2VzOiBbJyonXVxuICAgIH0pKTtcblxuICAgIC8vIENvZGVQaXBlbGluZSBmb3Igb3JjaGVzdHJhdGlvblxuICAgIGNvbnN0IHNvdXJjZU91dHB1dCA9IG5ldyBjb2RlcGlwZWxpbmUuQXJ0aWZhY3QoKTtcbiAgICBjb25zdCBidWlsZE91dHB1dCA9IG5ldyBjb2RlcGlwZWxpbmUuQXJ0aWZhY3QoKTtcblxuICAgIGNvbnN0IHBpcGVsaW5lID0gbmV3IGNvZGVwaXBlbGluZS5QaXBlbGluZSh0aGlzLCAnUGlwZWxpbmUnLCB7XG4gICAgICBwaXBlbGluZU5hbWU6ICd0YWl3YW4tbWFuZGFyaW4tcGlwZWxpbmUnLFxuICAgICAgYXJ0aWZhY3RCdWNrZXQ6IGFydGlmYWN0QnVja2V0LFxuICAgICAgc3RhZ2VzOiBbXG4gICAgICAgIHtcbiAgICAgICAgICBzdGFnZU5hbWU6ICdTb3VyY2UnLFxuICAgICAgICAgIGFjdGlvbnM6IFtcbiAgICAgICAgICAgIG5ldyBjb2RlcGlwZWxpbmVfYWN0aW9ucy5HaXRIdWJTb3VyY2VBY3Rpb24oe1xuICAgICAgICAgICAgICBhY3Rpb25OYW1lOiAnR2l0SHViX1NvdXJjZScsXG4gICAgICAgICAgICAgIG93bmVyOiBnaXRodWJPd25lcixcbiAgICAgICAgICAgICAgcmVwbzogZ2l0aHViUmVwbyxcbiAgICAgICAgICAgICAgYnJhbmNoOiBnaXRodWJCcmFuY2gsXG4gICAgICAgICAgICAgIG9hdXRoVG9rZW46IGdpdGh1YlRva2VuLnNlY3JldFZhbHVlRnJvbUpzb24oJ3Rva2VuJyksXG4gICAgICAgICAgICAgIG91dHB1dDogc291cmNlT3V0cHV0XG4gICAgICAgICAgICB9KVxuICAgICAgICAgIF1cbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIHN0YWdlTmFtZTogJ0J1aWxkJyxcbiAgICAgICAgICBhY3Rpb25zOiBbXG4gICAgICAgICAgICBuZXcgY29kZXBpcGVsaW5lX2FjdGlvbnMuQ29kZUJ1aWxkQWN0aW9uKHtcbiAgICAgICAgICAgICAgYWN0aW9uTmFtZTogJ0J1aWxkX2lPU19BcHAnLFxuICAgICAgICAgICAgICBwcm9qZWN0OiBidWlsZFByb2plY3QsXG4gICAgICAgICAgICAgIGlucHV0OiBzb3VyY2VPdXRwdXQsXG4gICAgICAgICAgICAgIG91dHB1dHM6IFtidWlsZE91dHB1dF1cbiAgICAgICAgICAgIH0pXG4gICAgICAgICAgXVxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgc3RhZ2VOYW1lOiAnRGVwbG95JyxcbiAgICAgICAgICBhY3Rpb25zOiBbXG4gICAgICAgICAgICBuZXcgY29kZXBpcGVsaW5lX2FjdGlvbnMuUzNEZXBsb3lBY3Rpb24oe1xuICAgICAgICAgICAgICBhY3Rpb25OYW1lOiAnRGVwbG95X3RvX1MzJyxcbiAgICAgICAgICAgICAgYnVja2V0OiBhcnRpZmFjdEJ1Y2tldCxcbiAgICAgICAgICAgICAgaW5wdXQ6IGJ1aWxkT3V0cHV0LFxuICAgICAgICAgICAgICBvYmplY3RLZXk6ICdsYXRlc3QvVGFpd2FuTWFuZGFyaW4uaXBhJ1xuICAgICAgICAgICAgfSlcbiAgICAgICAgICBdXG4gICAgICAgIH1cbiAgICAgIF1cbiAgICB9KTtcblxuICAgIC8vIFNOUyBUb3BpYyBmb3Igbm90aWZpY2F0aW9uc1xuICAgIGlmIChub3RpZmljYXRpb25FbWFpbCkge1xuICAgICAgY29uc3Qgbm90aWZpY2F0aW9uVG9waWMgPSBuZXcgc25zLlRvcGljKHRoaXMsICdOb3RpZmljYXRpb25Ub3BpYycsIHtcbiAgICAgICAgdG9waWNOYW1lOiAndGFpd2FuLW1hbmRhcmluLWJ1aWxkLW5vdGlmaWNhdGlvbnMnXG4gICAgICB9KTtcblxuICAgICAgbm90aWZpY2F0aW9uVG9waWMuYWRkU3Vic2NyaXB0aW9uKFxuICAgICAgICBuZXcgc3Vic2NyaXB0aW9ucy5FbWFpbFN1YnNjcmlwdGlvbihub3RpZmljYXRpb25FbWFpbClcbiAgICAgICk7XG5cbiAgICAgIC8vIENsb3VkV2F0Y2ggQWxhcm1zXG4gICAgICBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCAnQnVpbGRGYWlsdXJlQWxhcm0nLCB7XG4gICAgICAgIG1ldHJpYzogYnVpbGRQcm9qZWN0Lm1ldHJpY0ZhaWxlZEJ1aWxkcygpLFxuICAgICAgICB0aHJlc2hvbGQ6IDEsXG4gICAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAxLFxuICAgICAgICBhbGFybURlc2NyaXB0aW9uOiAnQWxlcnQgd2hlbiBidWlsZCBmYWlscydcbiAgICAgIH0pO1xuXG4gICAgICAvLyBQaXBlbGluZSBmYWlsdXJlIG5vdGlmaWNhdGlvblxuICAgICAgcGlwZWxpbmUub25TdGF0ZUNoYW5nZSgnUGlwZWxpbmVTdGF0ZUNoYW5nZScsIHtcbiAgICAgICAgdGFyZ2V0OiBuZXcgY2RrLmF3c19ldmVudHNfdGFyZ2V0cy5TbnNUb3BpYyhub3RpZmljYXRpb25Ub3BpYyksXG4gICAgICAgIGRlc2NyaXB0aW9uOiAnUGlwZWxpbmUgc3RhdGUgY2hhbmdlIG5vdGlmaWNhdGlvbicsXG4gICAgICAgIGV2ZW50UGF0dGVybjoge1xuICAgICAgICAgIGRldGFpbDoge1xuICAgICAgICAgICAgc3RhdGU6IFsnRkFJTEVEJ11cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH0pO1xuICAgIH1cblxuICAgIC8vIENsb3VkV2F0Y2ggRGFzaGJvYXJkXG4gICAgY29uc3QgZGFzaGJvYXJkID0gbmV3IGNsb3Vkd2F0Y2guRGFzaGJvYXJkKHRoaXMsICdDSUNERGFzaGJvYXJkJywge1xuICAgICAgZGFzaGJvYXJkTmFtZTogJ3RhaXdhbi1tYW5kYXJpbi1jaWNkJyxcbiAgICAgIHdpZGdldHM6IFtcbiAgICAgICAgW1xuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgICAgICAgIHRpdGxlOiAnQnVpbGQgTWV0cmljcycsXG4gICAgICAgICAgICBsZWZ0OiBbYnVpbGRQcm9qZWN0Lm1ldHJpY1N1Y2NlZWRlZEJ1aWxkcygpXSxcbiAgICAgICAgICAgIHJpZ2h0OiBbYnVpbGRQcm9qZWN0Lm1ldHJpY0ZhaWxlZEJ1aWxkcygpXSxcbiAgICAgICAgICAgIHdpZHRoOiAxMixcbiAgICAgICAgICAgIGhlaWdodDogNlxuICAgICAgICAgIH0pLFxuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgICAgICAgIHRpdGxlOiAnQnVpbGQgRHVyYXRpb24nLFxuICAgICAgICAgICAgbGVmdDogW2J1aWxkUHJvamVjdC5tZXRyaWNEdXJhdGlvbigpXSxcbiAgICAgICAgICAgIHdpZHRoOiAxMixcbiAgICAgICAgICAgIGhlaWdodDogNlxuICAgICAgICAgIH0pXG4gICAgICAgIF0sXG4gICAgICAgIFtcbiAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5TaW5nbGVWYWx1ZVdpZGdldCh7XG4gICAgICAgICAgICB0aXRsZTogJ1RvdGFsIEJ1aWxkcycsXG4gICAgICAgICAgICBtZXRyaWNzOiBbYnVpbGRQcm9qZWN0Lm1ldHJpY0J1aWxkcygpXSxcbiAgICAgICAgICAgIHdpZHRoOiA2LFxuICAgICAgICAgICAgaGVpZ2h0OiA0XG4gICAgICAgICAgfSksXG4gICAgICAgICAgbmV3IGNsb3Vkd2F0Y2guU2luZ2xlVmFsdWVXaWRnZXQoe1xuICAgICAgICAgICAgdGl0bGU6ICdGYWlsZWQgQnVpbGRzJyxcbiAgICAgICAgICAgIG1ldHJpY3M6IFtidWlsZFByb2plY3QubWV0cmljRmFpbGVkQnVpbGRzKCldLFxuICAgICAgICAgICAgd2lkdGg6IDYsXG4gICAgICAgICAgICBoZWlnaHQ6IDRcbiAgICAgICAgICB9KSxcbiAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5TaW5nbGVWYWx1ZVdpZGdldCh7XG4gICAgICAgICAgICB0aXRsZTogJ1N1Y2NlZWRlZCBCdWlsZHMnLFxuICAgICAgICAgICAgbWV0cmljczogW2J1aWxkUHJvamVjdC5tZXRyaWNTdWNjZWVkZWRCdWlsZHMoKV0sXG4gICAgICAgICAgICB3aWR0aDogNixcbiAgICAgICAgICAgIGhlaWdodDogNFxuICAgICAgICAgIH0pLFxuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLlNpbmdsZVZhbHVlV2lkZ2V0KHtcbiAgICAgICAgICAgIHRpdGxlOiAnQXZnIER1cmF0aW9uJyxcbiAgICAgICAgICAgIG1ldHJpY3M6IFtidWlsZFByb2plY3QubWV0cmljRHVyYXRpb24oKV0sXG4gICAgICAgICAgICB3aWR0aDogNixcbiAgICAgICAgICAgIGhlaWdodDogNFxuICAgICAgICAgIH0pXG4gICAgICAgIF1cbiAgICAgIF1cbiAgICB9KTtcblxuICAgIC8vIE91dHB1dHNcbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnQXJ0aWZhY3RCdWNrZXROYW1lJywge1xuICAgICAgdmFsdWU6IGFydGlmYWN0QnVja2V0LmJ1Y2tldE5hbWUsXG4gICAgICBkZXNjcmlwdGlvbjogJ1MzIGJ1Y2tldCBmb3IgYnVpbGQgYXJ0aWZhY3RzJ1xuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ1BpcGVsaW5lVXJsJywge1xuICAgICAgdmFsdWU6IGBodHRwczovL2NvbnNvbGUuYXdzLmFtYXpvbi5jb20vY29kZXN1aXRlL2NvZGVwaXBlbGluZS9waXBlbGluZXMvJHtwaXBlbGluZS5waXBlbGluZU5hbWV9L3ZpZXdgLFxuICAgICAgZGVzY3JpcHRpb246ICdDb2RlUGlwZWxpbmUgY29uc29sZSBVUkwnXG4gICAgfSk7XG5cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnRGFzaGJvYXJkVXJsJywge1xuICAgICAgdmFsdWU6IGBodHRwczovL2NvbnNvbGUuYXdzLmFtYXpvbi5jb20vY2xvdWR3YXRjaC9ob21lP3JlZ2lvbj0ke3RoaXMucmVnaW9ufSNkYXNoYm9hcmRzOm5hbWU9JHtkYXNoYm9hcmQuZGFzaGJvYXJkTmFtZX1gLFxuICAgICAgZGVzY3JpcHRpb246ICdDbG91ZFdhdGNoIGRhc2hib2FyZCBVUkwnXG4gICAgfSk7XG4gIH1cbn0iXX0=
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaiwanMandarinStack = void 0;
const cdk = require("aws-cdk-lib");
const s3 = require("aws-cdk-lib/aws-s3");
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
        const natsCredentials = new secretsmanager.Secret(this, 'NATSCredentials', {
            secretName: 'taiwan-mandarin/nats-credentials',
            description: 'NATS cluster connection credentials',
            generateSecretString: {
                secretStringTemplate: JSON.stringify({
                    url: 'nats://localhost:4222',
                    user: 'REPLACE_ME',
                    password: 'REPLACE_ME',
                    jwt: 'REPLACE_ME'
                }),
                generateStringKey: 'temp'
            }
        });
        // GitHub Token (stored in Secrets Manager)
        const githubToken = new secretsmanager.Secret(this, 'GitHubToken', {
            secretName: 'taiwan-mandarin/github-token',
            description: 'GitHub personal access token for private repo access'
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
                    NATS_URL: {
                        type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER,
                        value: `${natsCredentials.secretArn}:url`
                    },
                    NATS_USER: {
                        type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER,
                        value: `${natsCredentials.secretArn}:user`
                    },
                    NATS_PASSWORD: {
                        type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER,
                        value: `${natsCredentials.secretArn}:password`
                    }
                }
            },
            artifacts: codebuild.Artifacts.s3({
                bucket: artifactBucket,
                path: 'builds',
                name: 'taiwan-mandarin-${CODEBUILD_BUILD_NUMBER}',
                packageZip: true,
                encryption: true
            }),
            cache: codebuild.Cache.s3({
                bucket: cacheBucket,
                prefix: 'ios-build-cache'
            }),
            timeout: cdk.Duration.minutes(60)
        });
        // Grant permissions
        artifactBucket.grantReadWrite(buildProject);
        cacheBucket.grantReadWrite(buildProject);
        appleCredentials.grantRead(buildProject);
        llmApiKeys.grantRead(buildProject);
        natsCredentials.grantRead(buildProject);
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
                        title: 'Build Success Rate',
                        left: [buildProject.metricSuccessRate()],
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
                        title: 'Success Rate',
                        metrics: [buildProject.metricSuccessRate()],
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGFpd2FuLW1hbmRhcmluLXN0YWNrLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsidGFpd2FuLW1hbmRhcmluLXN0YWNrLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7OztBQUFBLG1DQUFtQztBQUNuQyx5Q0FBeUM7QUFDekMsdURBQXVEO0FBQ3ZELDZEQUE2RDtBQUM3RCw2RUFBNkU7QUFDN0UsMkNBQTJDO0FBQzNDLGlFQUFpRTtBQUNqRSx5REFBeUQ7QUFDekQsMkNBQTJDO0FBQzNDLG1FQUFtRTtBQVduRSxNQUFhLG1CQUFvQixTQUFRLEdBQUcsQ0FBQyxLQUFLO0lBQ2hELFlBQVksS0FBZ0IsRUFBRSxFQUFVLEVBQUUsS0FBK0I7UUFDdkUsS0FBSyxDQUFDLEtBQUssRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7UUFFeEIsTUFBTSxFQUFFLFdBQVcsRUFBRSxVQUFVLEVBQUUsWUFBWSxHQUFHLE1BQU0sRUFBRSxpQkFBaUIsRUFBRSxHQUFHLEtBQUssQ0FBQztRQUVwRixhQUFhO1FBQ2IsTUFBTSxjQUFjLEdBQUcsSUFBSSxFQUFFLENBQUMsTUFBTSxDQUFDLElBQUksRUFBRSxnQkFBZ0IsRUFBRTtZQUMzRCxVQUFVLEVBQUUsNkJBQTZCLElBQUksQ0FBQyxPQUFPLEVBQUU7WUFDdkQsU0FBUyxFQUFFLElBQUk7WUFDZixVQUFVLEVBQUUsRUFBRSxDQUFDLGdCQUFnQixDQUFDLFVBQVU7WUFDMUMsaUJBQWlCLEVBQUUsRUFBRSxDQUFDLGlCQUFpQixDQUFDLFNBQVM7WUFDakQsY0FBYyxFQUFFLENBQUM7b0JBQ2YsRUFBRSxFQUFFLHNCQUFzQjtvQkFDMUIsVUFBVSxFQUFFLEdBQUcsQ0FBQyxRQUFRLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQztvQkFDakMsMkJBQTJCLEVBQUUsR0FBRyxDQUFDLFFBQVEsQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDO2lCQUNsRCxDQUFDO1lBQ0YsYUFBYSxFQUFFLEdBQUcsQ0FBQyxhQUFhLENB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QUFjLENBQUMsVUFBVTtZQUNoQyxXQUFXLEVBQUUsK0JBQStCO1NBQzdDLENBQUMsQ0FBQztRQUVILElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsYUFBYSxFQUFFO1lBQ3JDLEtBQUssRUFBRSxtRUFBbUUsUUFBUSxDQUFDLFlBQVksT0FBTztZQUN0RyxXQUFXLEVBQUUsMEJBQTBCO1NBQ3hDLENBQUMsQ0FBQztRQUVILElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsY0FBYyxFQUFFO1lBQ3RDLEtBQUssRUFBRSx5REFBeUQsSUFBSSxDQUFDLE1BQU0sb0JBQW9CLFNBQVMsQ0FBQyxhQUFhLEVBQUU7WUFDeEgsV0FBVyxFQUFFLDBCQUEwQjtTQUN4QyxDQUFDLENBQUM7SUFDTCxDQUFDO0NBQ0Y7QUEvU0Qsa0RBK1NDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgY2RrIGZyb20gJ2F3cy1jZGstbGliJztcbmltcG9ydCAqIGFzIHMzIGZyb20gJ2F3cy1jZGstbGliL2F3cy1zMyc7XG5pbXBvcnQgKiBhcyBjb2RlYnVpbGQgZnJvbSAnYXdzLWNkay1saWIvYXdzLWNvZGVidWlsZCc7XG5pbXBvcnQgKiBhcyBjb2RlcGlwZWxpbmUgZnJvbSAnYXdzLWNkay1saWIvYXdzLWNvZGVwaXBlbGluZSc7XG5pbXBvcnQgKiBhcyBjb2RlcGlwZWxpbmVfYWN0aW9ucyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtY29kZXBpcGVsaW5lLWFjdGlvbnMnO1xuaW1wb3J0ICogYXMgaWFtIGZyb20gJ2F3cy1jZGstbGliL2F3cy1pYW0nO1xuaW1wb3J0ICogYXMgc2VjcmV0c21hbmFnZXIgZnJvbSAnYXdzLWNkay1saWIvYXdzLXNlY3JldHNtYW5hZ2VyJztcbmltcG9ydCAqIGFzIGNsb3Vkd2F0Y2ggZnJvbSAnYXdzLWNkay1saWIvYXdzLWNsb3Vkd2F0Y2gnO1xuaW1wb3J0ICogYXMgc25zIGZyb20gJ2F3cy1jZGstbGliL2F3cy1zbnMnO1xuaW1wb3J0ICogYXMgc3Vic2NyaXB0aW9ucyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc25zLXN1YnNjcmlwdGlvbnMnO1xuaW1wb3J0IHsgQ29uc3RydWN0IH0gZnJvbSAnY29uc3RydWN0cyc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgVGFpd2FuTWFuZGFyaW5TdGFja1Byb3BzIGV4dGVuZHMgY2RrLlN0YWNrUHJvcHMge1xuICBnaXRodWJPd25lcjogc3RyaW5nO1xuICBnaXRodWJSZXBvOiBzdHJpbmc7XG4gIGdpdGh1YkJyYW5jaD86IHN0cmluZztcbiAgbm90aWZpY2F0aW9uRW1haWw/OiBzdHJpbmc7XG4gIGRvbWFpbk5hbWU/OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBjbGFzcyBUYWl3YW5NYW5kYXJpblN0YWNrIGV4dGVuZHMgY2RrLlN0YWNrIHtcbiAgY29uc3RydWN0b3Ioc2NvcGU6IENvbnN0cnVjdCwgaWQ6IHN0cmluZywgcHJvcHM6IFRhaXdhbk1hbmRhcmluU3RhY2tQcm9wcykge1xuICAgIHN1cGVyKHNjb3BlLCBpZCwgcHJvcHMpO1xuXG4gICAgY29uc3QgeyBnaXRodWJPd25lciwgZ2l0aHViUmVwbywgZ2l0aHViQnJhbmNoID0gJ21haW4nLCBub3RpZmljYXRpb25FbWFpbCB9ID0gcHJvcHM7XG5cbiAgICAvLyBTMyBCdWNrZXRzXG4gICAgY29uc3QgYXJ0aWZhY3RCdWNrZXQgPSBuZXcgczMuQnVja2V0KHRoaXMsICdBcnRpZmFjdEJ1Y2tldCcsIHtcbiAgICAgIGJ1Y2tldE5hbWU6IGB0YWl3YW4tbWFuZGFyaW4tYXJ0aWZhY3RzLSR7dGhpcy5hY2NvdW50fWAsXG4gICAgICB2ZXJzaW9uZWQ6IHRydWUsXG4gICAgICBlbmNyeXB0aW9uOiBzMy5CdWNrZXRFbmNyeXB0aW9uLlMzX01BTkFHRUQsXG4gICAgICBibG9ja1B1YmxpY0FjY2VzczogczMuQmxvY2tQdWJsaWNBY2Nlc3MuQkxPQ0tfQUxMLFxuICAgICAgbGlmZWN5Y2xlUnVsZXM6IFt7XG4gICAgICAgIGlkOiAnZGVsZXRlLW9sZC1hcnRpZmFjdHMnLFxuICAgICAgICBleHBpcmF0aW9uOiBjZGsuRHVyYXRpb24uZGF5cygzMCksXG4gICAgICAgIG5vbmN1cnJlbnRWZXJzaW9uRXhwaXJhdGlvbjogY2RrLkR1cmF0aW9uLmRheXMoNylcbiAgICAgIH1dLFxuICAgICAgcmVtb3ZhbFBvbGljeTogY2RrLlJlbW92YWxQb2xpY3kuREVTVFJPWSxcbiAgICAgIGF1dG9EZWxldGVPYmplY3RzOiB0cnVlXG4gICAgfSk7XG5cbiAgICBjb25zdCBjYWNoZUJ1Y2tldCA9IG5ldyBzMy5CdWNrZXQodGhpcywgJ0NhY2hlQnVja2V0Jywge1xuICAgICAgYnVja2V0TmFtZTogYHRhaXdhbi1tYW5kYXJpbi1jYWNoZS0ke3RoaXMuYWNjb3VudH1gLFxuICAgICAgbGlmZWN5Y2xlUnVsZXM6IFt7XG4gICAgICAgIGlkOiAnZGVsZXRlLW9sZC1jYWNoZScsXG4gICAgICAgIGV4cGlyYXRpb246IGNkay5EdXJhdGlvbi5kYXlzKDcpXG4gICAgICB9XSxcbiAgICAgIHJlbW92YWxQb2xpY3k6IGNkay5SZW1vdmFsUG9saWN5LkRFU1RST1ksXG4gICAgICBhdXRvRGVsZXRlT2JqZWN0czogdHJ1ZVxuICAgIH0pO1xuXG4gICAgLy8gU2VjcmV0cyBNYW5hZ2VyIGZvciBzZW5zaXRpdmUgY3JlZGVudGlhbHNcbiAgICBjb25zdCBhcHBsZUNyZWRlbnRpYWxzID0gbmV3IHNlY3JldHNtYW5hZ2VyLlNlY3JldCh0aGlzLCAnQXBwbGVDcmVkZW50aWFscycsIHtcbiAgICAgIHNlY3JldE5hbWU6ICd0YWl3YW4tbWFuZGFyaW4vYXBwbGUtY3JlZGVudGlhbHMnLFxuICAgICAgZGVzY3JpcHRpb246ICdBcHBsZSBEZXZlbG9wZXIgY2VydGlmaWNhdGVzIGFuZCBwcm92aXNpb25pbmcgcHJvZmlsZXMnLFxuICAgICAgZ2VuZXJhdGVTZWNyZXRTdHJpbmc6IHtcbiAgICAgICAgc2VjcmV0U3RyaW5nVGVtcGxhdGU6IEpTT04uc3RyaW5naWZ5KHtcbiAgICAgICAgICB1c2VybmFtZTogJ1JFUExBQ0VfTUUnLFxuICAgICAgICAgIHBhc3N3b3JkOiAnUkVQTEFDRV9NRScsXG4gICAgICAgICAgdGVhbUlkOiAnUkVQTEFDRV9NRScsXG4gICAgICAgICAgbWF0Y2hQYXNzd29yZDogJ1JFUExBQ0VfTUUnXG4gICAgICAgIH0pLFxuICAgICAgICBnZW5lcmF0ZVN0cmluZ0tleTogJ3RlbXAnXG4gICAgICB9XG4gICAgfSk7XG5cbiAgICBjb25zdCBsbG1BcGlLZXlzID0gbmV3IHNlY3JldHNtYW5hZ2VyLlNlY3JldCh0aGlzLCAnTExNQXBpS2V5cycsIHtcbiAgICAgIHNlY3JldE5hbWU6ICd0YWl3YW4tbWFuZGFyaW4vbGxtLWFwaS1rZXlzJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnQVBJIGtleXMgZm9yIENsYXVkZSBhbmQgR1BULTQnLFxuICAgICAgZ2VuZXJhdGVTZWNyZXRTdHJpbmc6IHtcbiAgICAgICAgc2VjcmV0U3RyaW5nVGVtcGxhdGU6IEpTT04uc3RyaW5naWZ5KHtcbiAgICAgICAgICBjbGF1ZGVBcGlLZXk6ICdSRVBMQUNFX01FJyxcbiAgICAgICAgICBvcGVuYWlBcGlLZXk6ICdSRVBMQUNFX01FJ1xuICAgICAgICB9KSxcbiAgICAgICAgZ2VuZXJhdGVTdHJpbmdLZXk6ICd0ZW1wJ1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgY29uc3QgbmF0c0NyZWRlbnRpYWxzID0gbmV3IHNlY3JldHNtYW5hZ2VyLlNlY3JldCh0aGlzLCAnTkFUU0NyZWRlbnRpYWxzJywge1xuICAgICAgc2VjcmV0TmFtZTogJ3RhaXdhbi1tYW5kYXJpbi9uYXRzLWNyZWRlbnRpYWxzJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnTkFUUyBjbHVzdGVyIGNvbm5lY3Rpb24gY3JlZGVudGlhbHMnLFxuICAgICAgZ2VuZXJhdGVTZWNyZXRTdHJpbmc6IHtcbiAgICAgICAgc2VjcmV0U3RyaW5nVGVtcGxhdGU6IEpTT04uc3RyaW5naWZ5KHtcbiAgICAgICAgICB1cmw6ICduYXRzOi8vbG9jYWxob3N0OjQyMjInLFxuICAgICAgICAgIHVzZXI6ICdSRVBMQUNFX01FJyxcbiAgICAgICAgICBwYXNzd29yZDogJ1JFUExBQ0VfTUUnLFxuICAgICAgICAgIGp3dDogJ1JFUExBQ0VfTUUnXG4gICAgICAgIH0pLFxuICAgICAgICBnZW5lcmF0ZVN0cmluZ0tleTogJ3RlbXAnXG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAvLyBHaXRIdWIgVG9rZW4gKHN0b3JlZCBpbiBTZWNyZXRzIE1hbmFnZXIpXG4gICAgY29uc3QgZ2l0aHViVG9rZW4gPSBuZXcgc2VjcmV0c21hbmFnZXIuU2VjcmV0KHRoaXMsICdHaXRIdWJUb2tlbicsIHtcbiAgICAgIHNlY3JldE5hbWU6ICd0YWl3YW4tbWFuZGFyaW4vZ2l0aHViLXRva2VuJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnR2l0SHViIHBlcnNvbmFsIGFjY2VzcyB0b2tlbiBmb3IgcHJpdmF0ZSByZXBvIGFjY2VzcydcbiAgICB9KTtcblxuICAgIC8vIENvZGVCdWlsZCBQcm9qZWN0IGZvciBpT1MgYnVpbGRzXG4gICAgY29uc3QgYnVpbGRQcm9qZWN0ID0gbmV3IGNvZGVidWlsZC5Qcm9qZWN0KHRoaXMsICdpT1NCdWlsZFByb2plY3QnLCB7XG4gICAgICBwcm9qZWN0TmFtZTogJ3RhaXdhbi1tYW5kYXJpbi1pb3MtYnVpbGQnLFxuICAgICAgc291cmNlOiBjb2RlYnVpbGQuU291cmNlLmdpdEh1Yih7XG4gICAgICAgIG93bmVyOiBnaXRodWJPd25lcixcbiAgICAgICAgcmVwbzogZ2l0aHViUmVwbyxcbiAgICAgICAgd2ViaG9vazogdHJ1ZSxcbiAgICAgICAgd2ViaG9va0ZpbHRlcnM6IFtcbiAgICAgICAgICBjb2RlYnVpbGQuRmlsdGVyR3JvdXBcbiAgICAgICAgICAgIC5pbkV2ZW50T2YoY29kZWJ1aWxkLkV2ZW50QWN0aW9uLlBVU0gpXG4gICAgICAgICAgICAuYW5kQnJhbmNoSXMoZ2l0aHViQnJhbmNoKVxuICAgICAgICBdXG4gICAgICB9KSxcbiAgICAgIGVudmlyb25tZW50OiB7XG4gICAgICAgIGJ1aWxkSW1hZ2U6IGNvZGVidWlsZC5MaW51eEJ1aWxkSW1hZ2UuU1RBTkRBUkRfN18wLFxuICAgICAgICBjb21wdXRlVHlwZTogY29kZWJ1aWxkLkNvbXB1dGVUeXBlLkxBUkdFLFxuICAgICAgICBwcml2aWxlZ2VkOiB0cnVlLFxuICAgICAgICBlbnZpcm9ubWVudFZhcmlhYmxlczoge1xuICAgICAgICAgIEFQUExFX1VTRVJOQU1FOiB7XG4gICAgICAgICAgICB0eXBlOiBjb2RlYnVpbGQuQnVpbGRFbnZpcm9ubWVudFZhcmlhYmxlVHlwZS5TRUNSRVRTX01BTkFHRVIsXG4gICAgICAgICAgICB2YWx1ZTogYCR7YXBwbGVDcmVkZW50aWFscy5zZWNyZXRBcm59OnVzZXJuYW1lYFxuICAgICAgICAgIH0sXG4gICAgICAgICAgQVBQTEVfUEFTU1dPUkQ6IHtcbiAgICAgICAgICAgIHR5cGU6IGNvZGVidWlsZC5CdWlsZEVudmlyb25tZW50VmFyaWFibGVUeXBlLlNFQ1JFVFNfTUFOQUdFUixcbiAgICAgICAgICAgIHZhbHVlOiBgJHthcHBsZUNyZWRlbnRpYWxzLnNlY3JldEFybn06cGFzc3dvcmRgXG4gICAgICAgICAgfSxcbiAgICAgICAgICBNQVRDSF9QQVNTV09SRDoge1xuICAgICAgICAgICAgdHlwZTogY29kZWJ1aWxkLkJ1aWxkRW52aXJvbm1lbnRWYXJpYWJsZVR5cGUuU0VDUkVUU19NQU5BR0VSLFxuICAgICAgICAgICAgdmFsdWU6IGAke2FwcGxlQ3JlZGVudGlhbHMuc2VjcmV0QXJufTptYXRjaFBhc3N3b3JkYFxuICAgICAgICAgIH0sXG4gICAgICAgICAgQ0xBVURFX0FQSV9LRVk6IHtcbiAgICAgICAgICAgIHR5cGU6IGNvZGVidWlsZC5CdWlsZEVudmlyb25tZW50VmFyaWFibGVUeXBlLlNFQ1JFVFNfTUFOQUdFUixcbiAgICAgICAgICAgIHZhbHVlOiBgJHtsbG1BcGlLZXlzLnNlY3JldEFybn06Y2xhdWRlQXBpS2V5YFxuICAgICAgICAgIH0sXG4gICAgICAgICAgT1BFTkFJX0FQSV9LRVk6IHtcbiAgICAgICAgICAgIHR5cGU6IGNvZGVidWlsZC5CdWlsZEVudmlyb25tZW50VmFyaWFibGVUeXBlLlNFQ1JFVFNfTUFOQUdFUixcbiAgICAgICAgICAgIHZhbHVlOiBgJHtsbG1BcGlLZXlzLnNlY3JldEFybn06b3BlbmFpQXBpS2V5YFxuICAgICAgICAgIH0sXG4gICAgICAgICAgTkFUU19VUkw6IHtcbiAgICAgICAgICAgIHR5cGU6IGNvZGVidWlsZC5CdWlsZEVudmlyb25tZW50VmFyaWFibGVUeXBlLlNFQ1JFVFNfTUFOQUdFUixcbiAgICAgICAgICAgIHZhbHVlOiBgJHtuYXRzQ3JlZGVudGlhbHMuc2VjcmV0QXJufTp1cmxgXG4gICAgICAgICAgfSxcbiAgICAgICAgICBOQVRTX1VTRVI6IHtcbiAgICAgICAgICAgIHR5cGU6IGNvZGVidWlsZC5CdWlsZEVudmlyb25tZW50VmFyaWFibGVUeXBlLlNFQ1JFVFNfTUFOQUdFUixcbiAgICAgICAgICAgIHZhbHVlOiBgJHtuYXRzQ3JlZGVudGlhbHMuc2VjcmV0QXJufTp1c2VyYFxuICAgICAgICAgIH0sXG4gICAgICAgICAgTkFUU19QQVNTV09SRDoge1xuICAgICAgICAgICAgdHlwZTogY29kZWJ1aWxkLkJ1aWxkRW52aXJvbm1lbnRWYXJpYWJsZVR5cGUuU0VDUkVUU19NQU5BR0VSLFxuICAgICAgICAgICAgdmFsdWU6IGAke25hdHNDcmVkZW50aWFscy5zZWNyZXRBcm59OnBhc3N3b3JkYFxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfSxcbiAgICAgIGFydGlmYWN0czogY29kZWJ1aWxkLkFydGlmYWN0cy5zMyh7XG4gICAgICAgIGJ1Y2tldDogYXJ0aWZhY3RCdWNrZXQsXG4gICAgICAgIHBhdGg6ICdidWlsZHMnLFxuICAgICAgICBuYW1lOiAndGFpd2FuLW1hbmRhcmluLSR7Q09ERUJVSUxEX0JVSUxEX05VTUJFUn0nLFxuICAgICAgICBwYWNrYWdlWmlwOiB0cnVlLFxuICAgICAgICBlbmNyeXB0aW9uOiB0cnVlXG4gICAgICB9KSxcbiAgICAgIGNhY2hlOiBjb2RlYnVpbGQuQ2FjaGUuczMoe1xuICAgICAgICBidWNrZXQ6IGNhY2hlQnVja2V0LFxuICAgICAgICBwcmVmaXg6ICdpb3MtYnVpbGQtY2FjaGUnXG4gICAgICB9KSxcbiAgICAgIHRpbWVvdXQ6IGNkay5EdXJhdGlvbi5taW51dGVzKDYwKVxuICAgIH0pO1xuXG4gICAgLy8gR3JhbnQgcGVybWlzc2lvbnNcbiAgICBhcnRpZmFjdEJ1Y2tldC5ncmFudFJlYWRXcml0ZShidWlsZFByb2plY3QpO1xuICAgIGNhY2hlQnVja2V0LmdyYW50UmVhZFdyaXRlKGJ1aWxkUHJvamVjdCk7XG4gICAgYXBwbGVDcmVkZW50aWFscy5ncmFudFJlYWQoYnVpbGRQcm9qZWN0KTtcbiAgICBsbG1BcGlLZXlzLmdyYW50UmVhZChidWlsZFByb2plY3QpO1xuICAgIG5hdHNDcmVkZW50aWFscy5ncmFudFJlYWQoYnVpbGRQcm9qZWN0KTtcblxuICAgIC8vIERldmljZSBGYXJtIHBlcm1pc3Npb25zIChzaW1wbGlmaWVkIC0gdXNpbmcgZW11bGF0b3JzIGluIENvZGVCdWlsZClcbiAgICBidWlsZFByb2plY3QuYWRkVG9Sb2xlUG9saWN5KG5ldyBpYW0uUG9saWN5U3RhdGVtZW50KHtcbiAgICAgIGFjdGlvbnM6IFtcbiAgICAgICAgJ2RldmljZWZhcm06Q3JlYXRlUHJvamVjdCcsXG4gICAgICAgICdkZXZpY2VmYXJtOkNyZWF0ZVVwbG9hZCcsXG4gICAgICAgICdkZXZpY2VmYXJtOkdldFVwbG9hZCcsXG4gICAgICAgICdkZXZpY2VmYXJtOlNjaGVkdWxlUnVuJyxcbiAgICAgICAgJ2RldmljZWZhcm06R2V0UnVuJyxcbiAgICAgICAgJ2RldmljZWZhcm06TGlzdEFydGlmYWN0cydcbiAgICAgIF0sXG4gICAgICByZXNvdXJjZXM6IFsnKiddXG4gICAgfSkpO1xuXG4gICAgLy8gQ29kZVBpcGVsaW5lIGZvciBvcmNoZXN0cmF0aW9uXG4gICAgY29uc3Qgc291cmNlT3V0cHV0ID0gbmV3IGNvZGVwaXBlbGluZS5BcnRpZmFjdCgpO1xuICAgIGNvbnN0IGJ1aWxkT3V0cHV0ID0gbmV3IGNvZGVwaXBlbGluZS5BcnRpZmFjdCgpO1xuXG4gICAgY29uc3QgcGlwZWxpbmUgPSBuZXcgY29kZXBpcGVsaW5lLlBpcGVsaW5lKHRoaXMsICdQaXBlbGluZScsIHtcbiAgICAgIHBpcGVsaW5lTmFtZTogJ3RhaXdhbi1tYW5kYXJpbi1waXBlbGluZScsXG4gICAgICBhcnRpZmFjdEJ1Y2tldDogYXJ0aWZhY3RCdWNrZXQsXG4gICAgICBzdGFnZXM6IFtcbiAgICAgICAge1xuICAgICAgICAgIHN0YWdlTmFtZTogJ1NvdXJjZScsXG4gICAgICAgICAgYWN0aW9uczogW1xuICAgICAgICAgICAgbmV3IGNvZGVwaXBlbGluZV9hY3Rpb25zLkdpdEh1YlNvdXJjZUFjdGlvbih7XG4gICAgICAgICAgICAgIGFjdGlvbk5hbWU6ICdHaXRIdWJfU291cmNlJyxcbiAgICAgICAgICAgICAgb3duZXI6IGdpdGh1Yk93bmVyLFxuICAgICAgICAgICAgICByZXBvOiBnaXRodWJSZXBvLFxuICAgICAgICAgICAgICBicmFuY2g6IGdpdGh1YkJyYW5jaCxcbiAgICAgICAgICAgICAgb2F1dGhUb2tlbjogZ2l0aHViVG9rZW4uc2VjcmV0VmFsdWVGcm9tSnNvbigndG9rZW4nKSxcbiAgICAgICAgICAgICAgb3V0cHV0OiBzb3VyY2VPdXRwdXRcbiAgICAgICAgICAgIH0pXG4gICAgICAgICAgXVxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgc3RhZ2VOYW1lOiAnQnVpbGQnLFxuICAgICAgICAgIGFjdGlvbnM6IFtcbiAgICAgICAgICAgIG5ldyBjb2RlcGlwZWxpbmVfYWN0aW9ucy5Db2RlQnVpbGRBY3Rpb24oe1xuICAgICAgICAgICAgICBhY3Rpb25OYW1lOiAnQnVpbGRfaU9TX0FwcCcsXG4gICAgICAgICAgICAgIHByb2plY3Q6IGJ1aWxkUHJvamVjdCxcbiAgICAgICAgICAgICAgaW5wdXQ6IHNvdXJjZU91dHB1dCxcbiAgICAgICAgICAgICAgb3V0cHV0czogW2J1aWxkT3V0cHV0XVxuICAgICAgICAgICAgfSlcbiAgICAgICAgICBdXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBzdGFnZU5hbWU6ICdEZXBsb3knLFxuICAgICAgICAgIGFjdGlvbnM6IFtcbiAgICAgICAgICAgIG5ldyBjb2RlcGlwZWxpbmVfYWN0aW9ucy5TM0RlcGxveUFjdGlvbih7XG4gICAgICAgICAgICAgIGFjdGlvbk5hbWU6ICdEZXBsb3lfdG9fUzMnLFxuICAgICAgICAgICAgICBidWNrZXQ6IGFydGlmYWN0QnVja2V0LFxuICAgICAgICAgICAgICBpbnB1dDogYnVpbGRPdXRwdXQsXG4gICAgICAgICAgICAgIG9iamVjdEtleTogJ2xhdGVzdC9UYWl3YW5NYW5kYXJpbi5pcGEnXG4gICAgICAgICAgICB9KVxuICAgICAgICAgIF1cbiAgICAgICAgfVxuICAgICAgXVxuICAgIH0pO1xuXG4gICAgLy8gU05TIFRvcGljIGZvciBub3RpZmljYXRpb25zXG4gICAgaWYgKG5vdGlmaWNhdGlvbkVtYWlsKSB7XG4gICAgICBjb25zdCBub3RpZmljYXRpb25Ub3BpYyA9IG5ldyBzbnMuVG9waWModGhpcywgJ05vdGlmaWNhdGlvblRvcGljJywge1xuICAgICAgICB0b3BpY05hbWU6ICd0YWl3YW4tbWFuZGFyaW4tYnVpbGQtbm90aWZpY2F0aW9ucydcbiAgICAgIH0pO1xuXG4gICAgICBub3RpZmljYXRpb25Ub3BpYy5hZGRTdWJzY3JpcHRpb24oXG4gICAgICAgIG5ldyBzdWJzY3JpcHRpb25zLkVtYWlsU3Vic2NyaXB0aW9uKG5vdGlmaWNhdGlvbkVtYWlsKVxuICAgICAgKTtcblxuICAgICAgLy8gQ2xvdWRXYXRjaCBBbGFybXNcbiAgICAgIG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsICdCdWlsZEZhaWx1cmVBbGFybScsIHtcbiAgICAgICAgbWV0cmljOiBidWlsZFByb2plY3QubWV0cmljRmFpbGVkQnVpbGRzKCksXG4gICAgICAgIHRocmVzaG9sZDogMSxcbiAgICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDEsXG4gICAgICAgIGFsYXJtRGVzY3JpcHRpb246ICdBbGVydCB3aGVuIGJ1aWxkIGZhaWxzJ1xuICAgICAgfSk7XG5cbiAgICAgIC8vIFBpcGVsaW5lIGZhaWx1cmUgbm90aWZpY2F0aW9uXG4gICAgICBwaXBlbGluZS5vblN0YXRlQ2hhbmdlKCdQaXBlbGluZVN0YXRlQ2hhbmdlJywge1xuICAgICAgICB0YXJnZXQ6IG5ldyBjZGsuYXdzX2V2ZW50c190YXJnZXRzLlNuc1RvcGljKG5vdGlmaWNhdGlvblRvcGljKSxcbiAgICAgICAgZGVzY3JpcHRpb246ICdQaXBlbGluZSBzdGF0ZSBjaGFuZ2Ugbm90aWZpY2F0aW9uJyxcbiAgICAgICAgZXZlbnRQYXR0ZXJuOiB7XG4gICAgICAgICAgZGV0YWlsOiB7XG4gICAgICAgICAgICBzdGF0ZTogWydGQUlMRUQnXVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgLy8gQ2xvdWRXYXRjaCBEYXNoYm9hcmRcbiAgICBjb25zdCBkYXNoYm9hcmQgPSBuZXcgY2xvdWR3YXRjaC5EYXNoYm9hcmQodGhpcywgJ0NJQ0REYXNoYm9hcmQnLCB7XG4gICAgICBkYXNoYm9hcmROYW1lOiAndGFpd2FuLW1hbmRhcmluLWNpY2QnLFxuICAgICAgd2lkZ2V0czogW1xuICAgICAgICBbXG4gICAgICAgICAgbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgICAgICAgdGl0bGU6ICdCdWlsZCBTdWNjZXNzIFJhdGUnLFxuICAgICAgICAgICAgbGVmdDogW2J1aWxkUHJvamVjdC5tZXRyaWNTdWNjZXNzUmF0ZSgpXSxcbiAgICAgICAgICAgIHdpZHRoOiAxMixcbiAgICAgICAgICAgIGhlaWdodDogNlxuICAgICAgICAgIH0pLFxuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgICAgICAgIHRpdGxlOiAnQnVpbGQgRHVyYXRpb24nLFxuICAgICAgICAgICAgbGVmdDogW2J1aWxkUHJvamVjdC5tZXRyaWNEdXJhdGlvbigpXSxcbiAgICAgICAgICAgIHdpZHRoOiAxMixcbiAgICAgICAgICAgIGhlaWdodDogNlxuICAgICAgICAgIH0pXG4gICAgICAgIF0sXG4gICAgICAgIFtcbiAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5TaW5nbGVWYWx1ZVdpZGdldCh7XG4gICAgICAgICAgICB0aXRsZTogJ1RvdGFsIEJ1aWxkcycsXG4gICAgICAgICAgICBtZXRyaWNzOiBbYnVpbGRQcm9qZWN0Lm1ldHJpY0J1aWxkcygpXSxcbiAgICAgICAgICAgIHdpZHRoOiA2LFxuICAgICAgICAgICAgaGVpZ2h0OiA0XG4gICAgICAgICAgfSksXG4gICAgICAgICAgbmV3IGNsb3Vkd2F0Y2guU2luZ2xlVmFsdWVXaWRnZXQoe1xuICAgICAgICAgICAgdGl0bGU6ICdGYWlsZWQgQnVpbGRzJyxcbiAgICAgICAgICAgIG1ldHJpY3M6IFtidWlsZFByb2plY3QubWV0cmljRmFpbGVkQnVpbGRzKCldLFxuICAgICAgICAgICAgd2lkdGg6IDYsXG4gICAgICAgICAgICBoZWlnaHQ6IDRcbiAgICAgICAgICB9KSxcbiAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5TaW5nbGVWYWx1ZVdpZGdldCh7XG4gICAgICAgICAgICB0aXRsZTogJ1N1Y2Nlc3MgUmF0ZScsXG4gICAgICAgICAgICBtZXRyaWNzOiBbYnVpbGRQcm9qZWN0Lm1ldHJpY1N1Y2Nlc3NSYXRlKCldLFxuICAgICAgICAgICAgd2lkdGg6IDYsXG4gICAgICAgICAgICBoZWlnaHQ6IDRcbiAgICAgICAgICB9KSxcbiAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5TaW5nbGVWYWx1ZVdpZGdldCh7XG4gICAgICAgICAgICB0aXRsZTogJ0F2ZyBEdXJhdGlvbicsXG4gICAgICAgICAgICBtZXRyaWNzOiBbYnVpbGRQcm9qZWN0Lm1ldHJpY0R1cmF0aW9uKCldLFxuICAgICAgICAgICAgd2lkdGg6IDYsXG4gICAgICAgICAgICBoZWlnaHQ6IDRcbiAgICAgICAgICB9KVxuICAgICAgICBdXG4gICAgICBdXG4gICAgfSk7XG5cbiAgICAvLyBPdXRwdXRzXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0FydGlmYWN0QnVja2V0TmFtZScsIHtcbiAgICAgIHZhbHVlOiBhcnRpZmFjdEJ1Y2tldC5idWNrZXROYW1lLFxuICAgICAgZGVzY3JpcHRpb246ICdTMyBidWNrZXQgZm9yIGJ1aWxkIGFydGlmYWN0cydcbiAgICB9KTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdQaXBlbGluZVVybCcsIHtcbiAgICAgIHZhbHVlOiBgaHR0cHM6Ly9jb25zb2xlLmF3cy5hbWF6b24uY29tL2NvZGVzdWl0ZS9jb2RlcGlwZWxpbmUvcGlwZWxpbmVzLyR7cGlwZWxpbmUucGlwZWxpbmVOYW1lfS92aWV3YCxcbiAgICAgIGRlc2NyaXB0aW9uOiAnQ29kZVBpcGVsaW5lIGNvbnNvbGUgVVJMJ1xuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0Rhc2hib2FyZFVybCcsIHtcbiAgICAgIHZhbHVlOiBgaHR0cHM6Ly9jb25zb2xlLmF3cy5hbWF6b24uY29tL2Nsb3Vkd2F0Y2gvaG9tZT9yZWdpb249JHt0aGlzLnJlZ2lvbn0jZGFzaGJvYXJkczpuYW1lPSR7ZGFzaGJvYXJkLmRhc2hib2FyZE5hbWV9YCxcbiAgICAgIGRlc2NyaXB0aW9uOiAnQ2xvdWRXYXRjaCBkYXNoYm9hcmQgVVJMJ1xuICAgIH0pO1xuICB9XG59Il19
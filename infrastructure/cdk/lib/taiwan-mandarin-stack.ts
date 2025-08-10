import * as cdk from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as codebuild from 'aws-cdk-lib/aws-codebuild';
import * as codepipeline from 'aws-cdk-lib/aws-codepipeline';
import * as codepipeline_actions from 'aws-cdk-lib/aws-codepipeline-actions';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import { Construct } from 'constructs';

export interface TaiwanMandarinStackProps extends cdk.StackProps {
  githubOwner: string;
  githubRepo: string;
  githubBranch?: string;
  notificationEmail?: string;
  domainName?: string;
}

export class TaiwanMandarinStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: TaiwanMandarinStackProps) {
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

      notificationTopic.addSubscription(
        new subscriptions.EmailSubscription(notificationEmail)
      );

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
import * as cdk from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as sns_subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import * as cloudwatch_actions from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';

export interface MonitoringStackProps extends cdk.StackProps {
  clusterName: string;
  albName: string;
  notificationEmail?: string;
  domainName: string;
}

export class MandarinGardenMonitoringStack extends cdk.Stack {
  public readonly dashboard: cloudwatch.Dashboard;
  public readonly alarmTopic: sns.Topic;

  constructor(scope: Construct, id: string, props: MonitoringStackProps) {
    super(scope, id, props);

    const { clusterName, albName, notificationEmail, domainName } = props;

    // ===========================================
    // SNS Topic for Alarms
    // ===========================================
    this.alarmTopic = new sns.Topic(this, 'AlarmTopic', {
      topicName: 'mandarin-garden-alarms',
      displayName: 'Mandarin Garden System Alarms',
    });

    if (notificationEmail) {
      this.alarmTopic.addSubscription(
        new sns_subscriptions.EmailSubscription(notificationEmail)
      );
    }

    // ===========================================
    // CloudWatch Dashboard
    // ===========================================
    this.dashboard = new cloudwatch.Dashboard(this, 'Dashboard', {
      dashboardName: 'mandarin-garden-dashboard',
      defaultInterval: cdk.Duration.hours(3),
    });

    // ===========================================
    // ECS Metrics
    // ===========================================
    const ecsServiceNames = [
      'auth-service',
      'llm-proxy',
      'nats-bridge',
      'scheduling-service',
      'progress-service',
      'api-gateway',
    ];

    // CPU Utilization Widget
    const cpuWidgets = ecsServiceNames.map(serviceName => 
      new cloudwatch.GraphWidget({
        title: `${serviceName} CPU Utilization`,
        left: [
          new cloudwatch.Metric({
            namespace: 'AWS/ECS',
            metricName: 'CPUUtilization',
            dimensionsMap: {
              ClusterName: clusterName,
              ServiceName: serviceName,
            },
            statistic: 'Average',
            period: cdk.Duration.minutes(5),
          }),
        ],
        width: 8,
        height: 6,
      })
    );

    // Memory Utilization Widget
    const memoryWidgets = ecsServiceNames.map(serviceName => 
      new cloudwatch.GraphWidget({
        title: `${serviceName} Memory Utilization`,
        left: [
          new cloudwatch.Metric({
            namespace: 'AWS/ECS',
            metricName: 'MemoryUtilization',
            dimensionsMap: {
              ClusterName: clusterName,
              ServiceName: serviceName,
            },
            statistic: 'Average',
            period: cdk.Duration.minutes(5),
          }),
        ],
        width: 8,
        height: 6,
      })
    );

    // Task Count Widget
    const taskCountWidget = new cloudwatch.GraphWidget({
      title: 'ECS Task Count',
      left: ecsServiceNames.map(serviceName => 
        new cloudwatch.Metric({
          namespace: 'AWS/ECS',
          metricName: 'DesiredTaskCount',
          dimensionsMap: {
            ClusterName: clusterName,
            ServiceName: serviceName,
          },
          statistic: 'Average',
          period: cdk.Duration.minutes(5),
        })
      ),
      width: 12,
      height: 6,
    });

    // ===========================================
    // ALB Metrics
    // ===========================================
    const albRequestCount = new cloudwatch.GraphWidget({
      title: 'ALB Request Count',
      left: [
        new cloudwatch.Metric({
          namespace: 'AWS/ApplicationELB',
          metricName: 'RequestCount',
          dimensionsMap: {
            LoadBalancer: `app/${albName}`,
          },
          statistic: 'Sum',
          period: cdk.Duration.minutes(5),
        }),
      ],
      width: 8,
      height: 6,
    });

    const albTargetResponseTime = new cloudwatch.GraphWidget({
      title: 'ALB Target Response Time',
      left: [
        new cloudwatch.Metric({
          namespace: 'AWS/ApplicationELB',
          metricName: 'TargetResponseTime',
          dimensionsMap: {
            LoadBalancer: `app/${albName}`,
          },
          statistic: 'Average',
          period: cdk.Duration.minutes(5),
        }),
      ],
      right: [
        new cloudwatch.Metric({
          namespace: 'AWS/ApplicationELB',
          metricName: 'TargetResponseTime',
          dimensionsMap: {
            LoadBalancer: `app/${albName}`,
          },
          statistic: 'p99',
          period: cdk.Duration.minutes(5),
        }),
      ],
      width: 8,
      height: 6,
    });

    const albHttpErrors = new cloudwatch.GraphWidget({
      title: 'ALB HTTP Errors',
      left: [
        new cloudwatch.Metric({
          namespace: 'AWS/ApplicationELB',
          metricName: 'HTTPCode_Target_4XX_Count',
          dimensionsMap: {
            LoadBalancer: `app/${albName}`,
          },
          statistic: 'Sum',
          period: cdk.Duration.minutes(5),
          color: cloudwatch.Color.ORANGE,
        }),
        new cloudwatch.Metric({
          namespace: 'AWS/ApplicationELB',
          metricName: 'HTTPCode_Target_5XX_Count',
          dimensionsMap: {
            LoadBalancer: `app/${albName}`,
          },
          statistic: 'Sum',
          period: cdk.Duration.minutes(5),
          color: cloudwatch.Color.RED,
        }),
      ],
      width: 8,
      height: 6,
    });

    // ===========================================
    // DynamoDB Metrics
    // ===========================================
    const dynamoTables = [
      'TaiwanMandarinUsers',
      'TaiwanMandarinEvents',
      'TaiwanMandarinUsage',
    ];

    const dynamoConsumedCapacity = new cloudwatch.GraphWidget({
      title: 'DynamoDB Consumed Capacity',
      left: dynamoTables.map(tableName => 
        new cloudwatch.Metric({
          namespace: 'AWS/DynamoDB',
          metricName: 'ConsumedReadCapacityUnits',
          dimensionsMap: {
            TableName: tableName,
          },
          statistic: 'Sum',
          period: cdk.Duration.minutes(5),
        })
      ),
      right: dynamoTables.map(tableName => 
        new cloudwatch.Metric({
          namespace: 'AWS/DynamoDB',
          metricName: 'ConsumedWriteCapacityUnits',
          dimensionsMap: {
            TableName: tableName,
          },
          statistic: 'Sum',
          period: cdk.Duration.minutes(5),
        })
      ),
      width: 12,
      height: 6,
    });

    const dynamoThrottles = new cloudwatch.GraphWidget({
      title: 'DynamoDB Throttled Requests',
      left: dynamoTables.map(tableName => 
        new cloudwatch.Metric({
          namespace: 'AWS/DynamoDB',
          metricName: 'UserErrors',
          dimensionsMap: {
            TableName: tableName,
          },
          statistic: 'Sum',
          period: cdk.Duration.minutes(5),
          color: cloudwatch.Color.RED,
        })
      ),
      width: 12,
      height: 6,
    });

    // ===========================================
    // Custom Application Metrics
    // ===========================================
    const apiGatewayMetrics = new cloudwatch.GraphWidget({
      title: 'API Gateway Custom Metrics',
      left: [
        new cloudwatch.Metric({
          namespace: 'MandarinGarden',
          metricName: 'RequestsTotal',
          dimensionsMap: {
            Service: 'api-gateway',
          },
          statistic: 'Sum',
          period: cdk.Duration.minutes(5),
        }),
        new cloudwatch.Metric({
          namespace: 'MandarinGarden',
          metricName: 'RequestDuration',
          dimensionsMap: {
            Service: 'api-gateway',
          },
          statistic: 'Average',
          period: cdk.Duration.minutes(5),
        }),
      ],
      width: 12,
      height: 6,
    });

    const pronunciationMetrics = new cloudwatch.GraphWidget({
      title: 'Pronunciation Analysis Metrics',
      left: [
        new cloudwatch.Metric({
          namespace: 'MandarinGarden',
          metricName: 'PronunciationAttempts',
          statistic: 'Sum',
          period: cdk.Duration.minutes(5),
        }),
        new cloudwatch.Metric({
          namespace: 'MandarinGarden',
          metricName: 'PronunciationAccuracy',
          statistic: 'Average',
          period: cdk.Duration.minutes(5),
        }),
      ],
      width: 12,
      height: 6,
    });

    // ===========================================
    // Business Metrics
    // ===========================================
    const userActivityWidget = new cloudwatch.GraphWidget({
      title: 'User Activity',
      left: [
        new cloudwatch.Metric({
          namespace: 'MandarinGarden',
          metricName: 'ActiveUsers',
          statistic: 'Maximum',
          period: cdk.Duration.hours(1),
        }),
        new cloudwatch.Metric({
          namespace: 'MandarinGarden',
          metricName: 'NewTrialUsers',
          statistic: 'Sum',
          period: cdk.Duration.hours(1),
        }),
        new cloudwatch.Metric({
          namespace: 'MandarinGarden',
          metricName: 'ConvertedUsers',
          statistic: 'Sum',
          period: cdk.Duration.hours(1),
        }),
      ],
      width: 12,
      height: 6,
    });

    // ===========================================
    // Add Widgets to Dashboard
    // ===========================================
    this.dashboard.addWidgets(
      // Row 1: Overview
      albRequestCount,
      albTargetResponseTime,
      albHttpErrors,
    );

    this.dashboard.addWidgets(
      // Row 2: ECS Tasks
      taskCountWidget,
      apiGatewayMetrics,
    );

    // Row 3 & 4: ECS CPU/Memory (3 per row)
    for (let i = 0; i < cpuWidgets.length; i += 3) {
      this.dashboard.addWidgets(...cpuWidgets.slice(i, i + 3));
    }
    for (let i = 0; i < memoryWidgets.length; i += 3) {
      this.dashboard.addWidgets(...memoryWidgets.slice(i, i + 3));
    }

    this.dashboard.addWidgets(
      // Row 5: DynamoDB
      dynamoConsumedCapacity,
      dynamoThrottles,
    );

    this.dashboard.addWidgets(
      // Row 6: Application Metrics
      pronunciationMetrics,
      userActivityWidget,
    );

    // ===========================================
    // CloudWatch Alarms
    // ===========================================
    
    // High Error Rate Alarm
    const highErrorRateAlarm = new cloudwatch.Alarm(this, 'HighErrorRateAlarm', {
      alarmName: 'mandarin-garden-high-error-rate',
      alarmDescription: 'Alert when 5XX error rate exceeds 1%',
      metric: new cloudwatch.MathExpression({
        expression: '(m1 / m2) * 100',
        usingMetrics: {
          m1: new cloudwatch.Metric({
            namespace: 'AWS/ApplicationELB',
            metricName: 'HTTPCode_Target_5XX_Count',
            dimensionsMap: {
              LoadBalancer: `app/${albName}`,
            },
            statistic: 'Sum',
            period: cdk.Duration.minutes(5),
          }),
          m2: new cloudwatch.Metric({
            namespace: 'AWS/ApplicationELB',
            metricName: 'RequestCount',
            dimensionsMap: {
              LoadBalancer: `app/${albName}`,
            },
            statistic: 'Sum',
            period: cdk.Duration.minutes(5),
          }),
        },
      }),
      threshold: 1,
      evaluationPeriods: 2,
      datapointsToAlarm: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
    highErrorRateAlarm.addAlarmAction(new cloudwatch_actions.SnsAction(this.alarmTopic));

    // High Latency Alarm
    const highLatencyAlarm = new cloudwatch.Alarm(this, 'HighLatencyAlarm', {
      alarmName: 'mandarin-garden-high-latency',
      alarmDescription: 'Alert when p99 latency exceeds 2 seconds',
      metric: new cloudwatch.Metric({
        namespace: 'AWS/ApplicationELB',
        metricName: 'TargetResponseTime',
        dimensionsMap: {
          LoadBalancer: `app/${albName}`,
        },
        statistic: 'p99',
        period: cdk.Duration.minutes(5),
      }),
      threshold: 2,
      evaluationPeriods: 3,
      datapointsToAlarm: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
    highLatencyAlarm.addAlarmAction(new cloudwatch_actions.SnsAction(this.alarmTopic));

    // ECS Task Failure Alarms
    ecsServiceNames.forEach(serviceName => {
      const taskFailureAlarm = new cloudwatch.Alarm(this, `${serviceName}TaskFailureAlarm`, {
        alarmName: `mandarin-garden-${serviceName}-task-failure`,
        alarmDescription: `Alert when ${serviceName} has no running tasks`,
        metric: new cloudwatch.Metric({
          namespace: 'AWS/ECS',
          metricName: 'RunningTaskCount',
          dimensionsMap: {
            ClusterName: clusterName,
            ServiceName: serviceName,
          },
          statistic: 'Average',
          period: cdk.Duration.minutes(5),
        }),
        threshold: 1,
        comparisonOperator: cloudwatch.ComparisonOperator.LESS_THAN_THRESHOLD,
        evaluationPeriods: 2,
        datapointsToAlarm: 2,
        treatMissingData: cloudwatch.TreatMissingData.BREACHING,
      });
      taskFailureAlarm.addAlarmAction(new cloudwatch_actions.SnsAction(this.alarmTopic));

      // High CPU Alarm
      const highCpuAlarm = new cloudwatch.Alarm(this, `${serviceName}HighCpuAlarm`, {
        alarmName: `mandarin-garden-${serviceName}-high-cpu`,
        alarmDescription: `Alert when ${serviceName} CPU exceeds 80%`,
        metric: new cloudwatch.Metric({
          namespace: 'AWS/ECS',
          metricName: 'CPUUtilization',
          dimensionsMap: {
            ClusterName: clusterName,
            ServiceName: serviceName,
          },
          statistic: 'Average',
          period: cdk.Duration.minutes(5),
        }),
        threshold: 80,
        evaluationPeriods: 3,
        datapointsToAlarm: 2,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });
      highCpuAlarm.addAlarmAction(new cloudwatch_actions.SnsAction(this.alarmTopic));
    });

    // DynamoDB Throttling Alarms
    dynamoTables.forEach(tableName => {
      const throttleAlarm = new cloudwatch.Alarm(this, `${tableName}ThrottleAlarm`, {
        alarmName: `mandarin-garden-${tableName.toLowerCase()}-throttle`,
        alarmDescription: `Alert when ${tableName} experiences throttling`,
        metric: new cloudwatch.Metric({
          namespace: 'AWS/DynamoDB',
          metricName: 'UserErrors',
          dimensionsMap: {
            TableName: tableName,
          },
          statistic: 'Sum',
          period: cdk.Duration.minutes(5),
        }),
        threshold: 10,
        evaluationPeriods: 2,
        datapointsToAlarm: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });
      throttleAlarm.addAlarmAction(new cloudwatch_actions.SnsAction(this.alarmTopic));
    });

    // ===========================================
    // Log Insights Queries
    // ===========================================
    const logGroup = `/ecs/${clusterName}`;

    // Create saved queries
    new logs.QueryDefinition(this, 'ErrorAnalysisQuery', {
      queryDefinitionName: 'mandarin-garden-error-analysis',
      queryString: `fields @timestamp, @message, @logStream
| filter @message like /ERROR|CRITICAL|FATAL/
| stats count() by bin(5m)`,
      logGroups: [logs.LogGroup.fromLogGroupName(this, 'EcsLogGroup', logGroup)],
    });

    new logs.QueryDefinition(this, 'PerformanceBottleneckQuery', {
      queryDefinitionName: 'mandarin-garden-performance-bottlenecks',
      queryString: `fields @timestamp, @message, duration
| filter @message like /took|duration|latency/
| parse @message /duration=<duration>/
| filter duration > 1000
| sort duration desc
| limit 100`,
      logGroups: [logs.LogGroup.fromLogGroupName(this, 'EcsLogGroup2', logGroup)],
    });

    new logs.QueryDefinition(this, 'UserJourneyQuery', {
      queryDefinitionName: 'mandarin-garden-user-journey',
      queryString: `fields @timestamp, user_id, action, @message
| filter @message like /USER|SESSION|TRIAL/
| sort @timestamp asc`,
      logGroups: [logs.LogGroup.fromLogGroupName(this, 'EcsLogGroup3', logGroup)],
    });

    new logs.QueryDefinition(this, 'CostOptimizationQuery', {
      queryDefinitionName: 'mandarin-garden-cost-optimization',
      queryString: `fields @timestamp, service, cpu_utilization, memory_utilization
| filter cpu_utilization < 20 OR memory_utilization < 30
| stats avg(cpu_utilization) as avg_cpu, avg(memory_utilization) as avg_memory by service`,
      logGroups: [logs.LogGroup.fromLogGroupName(this, 'EcsLogGroup4', logGroup)],
    });

    // ===========================================
    // Outputs
    // ===========================================
    new cdk.CfnOutput(this, 'DashboardURL', {
      value: `https://console.aws.amazon.com/cloudwatch/home?region=${this.region}#dashboards:name=${this.dashboard.dashboardName}`,
      description: 'CloudWatch Dashboard URL',
    });

    new cdk.CfnOutput(this, 'AlarmTopicArn', {
      value: this.alarmTopic.topicArn,
      description: 'SNS Topic ARN for Alarms',
      exportName: `${this.stackName}-AlarmTopicArn`,
    });

    // Add tags
    cdk.Tags.of(this).add('Purpose', 'Monitoring');
    cdk.Tags.of(this).add('Domain', domainName);
  }
}
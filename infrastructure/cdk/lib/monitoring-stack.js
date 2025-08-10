"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MandarinGardenMonitoringStack = void 0;
const cdk = require("aws-cdk-lib");
const cloudwatch = require("aws-cdk-lib/aws-cloudwatch");
const sns = require("aws-cdk-lib/aws-sns");
const sns_subscriptions = require("aws-cdk-lib/aws-sns-subscriptions");
const cloudwatch_actions = require("aws-cdk-lib/aws-cloudwatch-actions");
const logs = require("aws-cdk-lib/aws-logs");
class MandarinGardenMonitoringStack extends cdk.Stack {
    constructor(scope, id, props) {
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
            this.alarmTopic.addSubscription(new sns_subscriptions.EmailSubscription(notificationEmail));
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
        const cpuWidgets = ecsServiceNames.map(serviceName => new cloudwatch.GraphWidget({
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
        }));
        // Memory Utilization Widget
        const memoryWidgets = ecsServiceNames.map(serviceName => new cloudwatch.GraphWidget({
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
        }));
        // Task Count Widget
        const taskCountWidget = new cloudwatch.GraphWidget({
            title: 'ECS Task Count',
            left: ecsServiceNames.map(serviceName => new cloudwatch.Metric({
                namespace: 'AWS/ECS',
                metricName: 'DesiredTaskCount',
                dimensionsMap: {
                    ClusterName: clusterName,
                    ServiceName: serviceName,
                },
                statistic: 'Average',
                period: cdk.Duration.minutes(5),
            })),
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
            left: dynamoTables.map(tableName => new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'ConsumedReadCapacityUnits',
                dimensionsMap: {
                    TableName: tableName,
                },
                statistic: 'Sum',
                period: cdk.Duration.minutes(5),
            })),
            right: dynamoTables.map(tableName => new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'ConsumedWriteCapacityUnits',
                dimensionsMap: {
                    TableName: tableName,
                },
                statistic: 'Sum',
                period: cdk.Duration.minutes(5),
            })),
            width: 12,
            height: 6,
        });
        const dynamoThrottles = new cloudwatch.GraphWidget({
            title: 'DynamoDB Throttled Requests',
            left: dynamoTables.map(tableName => new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'UserErrors',
                dimensionsMap: {
                    TableName: tableName,
                },
                statistic: 'Sum',
                period: cdk.Duration.minutes(5),
                color: cloudwatch.Color.RED,
            })),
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
        albRequestCount, albTargetResponseTime, albHttpErrors);
        this.dashboard.addWidgets(
        // Row 2: ECS Tasks
        taskCountWidget, apiGatewayMetrics);
        // Row 3 & 4: ECS CPU/Memory (3 per row)
        for (let i = 0; i < cpuWidgets.length; i += 3) {
            this.dashboard.addWidgets(...cpuWidgets.slice(i, i + 3));
        }
        for (let i = 0; i < memoryWidgets.length; i += 3) {
            this.dashboard.addWidgets(...memoryWidgets.slice(i, i + 3));
        }
        this.dashboard.addWidgets(
        // Row 5: DynamoDB
        dynamoConsumedCapacity, dynamoThrottles);
        this.dashboard.addWidgets(
        // Row 6: Application Metrics
        pronunciationMetrics, userActivityWidget);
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
exports.MandarinGardenMonitoringStack = MandarinGardenMonitoringStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibW9uaXRvcmluZy1zdGFjay5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIm1vbml0b3Jpbmctc3RhY2sudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBQUEsbUNBQW1DO0FBQ25DLHlEQUF5RDtBQUN6RCwyQ0FBMkM7QUFDM0MsdUVBQXVFO0FBQ3ZFLHlFQUF5RTtBQUN6RSw2Q0FBNkM7QUFhN0MsTUFBYSw2QkFBOEIsU0FBUSxHQUFHLENBQUMsS0FBSztJQUkxRCxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLEtBQTJCO1FBQ25FLEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBRXhCLE1BQU0sRUFBRSxXQUFXLEVBQUUsT0FBTyxFQUFFLGlCQUFpQixFQUFFLFVBQVUsRUFBRSxHQUFHLEtBQUssQ0FBQztRQUV0RSw4Q0FBOEM7UUFDOUMsdUJBQXVCO1FBQ3ZCLDhDQUE4QztRQUM5QyxJQUFJLENBQUMsVUFBVSxHQUFHLElBQUksR0FBRyxDQUFDLEtBQUssQ0FBQyxJQUFJLEVBQUUsWUFBWSxFQUFFO1lBQ2xELFNBQVMsRUFBRSx3QkFBd0I7WUFDbkMsV0FBVyxFQUFFLCtCQUErQjtTQUM3QyxDQUFDLENBQUM7UUFFSCxJQUFJLGlCQUFpQixFQUFFLENBQUM7WUFDdEIsSUFBSSxDQUFDLFVBQVUsQ0FBQyxlQUFlLENBQzdCLElBQUksaUJBQWlCLENBQUMsaUJBQWlCLENBQUMsaUJBQWlCLENBQUMsQ0FDM0QsQ0FBQztRQUNKLENBQUM7UUFFRCw4Q0FBOEM7UUFDOUMsdUJBQXVCO1FBQ3ZCLDhDQUE4QztRQUM5QyxJQUFJLENBQUMsU0FBUyxHQUFHLElBQUksVUFBVSxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsV0FBVyxFQUFFO1lBQzNELGFBQWEsRUFBRSwyQkFBMkI7WUFDMUMsZUFBZSxFQUFFLEdBQUcsQ0FBQyxRQUFRLENBQUMsS0FBSyxDQUFDLENBQUMsQ0FBQztTQUN2QyxDQUFDLENBQUM7UUFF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Z0I7U0FDOUMsQ0FBQyxDQUFDO1FBRUgsV0FBVztRQUNYLEdBQUcsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDLElBQUksQ0FBQyxDQUFDLEdBQUcsQ0FBQyxTQUFTLEVBQUUsWUFBWSxDQUFDLENBQUM7UUFDL0MsR0FBRyxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUMsSUFBSSxDQUFDLENBQUMsR0FBRyxDQUFDLFFBQVEsRUFBRSxVQUFVLENBQUMsQ0FBQztJQUM5QyxDQUFDO0NBQ0Y7QUFyaEJELHNFQXFoQkMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgKiBhcyBjZGsgZnJvbSAnYXdzLWNkay1saWInO1xuaW1wb3J0ICogYXMgY2xvdWR3YXRjaCBmcm9tICdhd3MtY2RrLWxpYi9hd3MtY2xvdWR3YXRjaCc7XG5pbXBvcnQgKiBhcyBzbnMgZnJvbSAnYXdzLWNkay1saWIvYXdzLXNucyc7XG5pbXBvcnQgKiBhcyBzbnNfc3Vic2NyaXB0aW9ucyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc25zLXN1YnNjcmlwdGlvbnMnO1xuaW1wb3J0ICogYXMgY2xvdWR3YXRjaF9hY3Rpb25zIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jbG91ZHdhdGNoLWFjdGlvbnMnO1xuaW1wb3J0ICogYXMgbG9ncyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtbG9ncyc7XG5pbXBvcnQgKiBhcyBlY3MgZnJvbSAnYXdzLWNkay1saWIvYXdzLWVjcyc7XG5pbXBvcnQgKiBhcyBlbGJ2MiBmcm9tICdhd3MtY2RrLWxpYi9hd3MtZWxhc3RpY2xvYWRiYWxhbmNpbmd2Mic7XG5pbXBvcnQgKiBhcyBkeW5hbW9kYiBmcm9tICdhd3MtY2RrLWxpYi9hd3MtZHluYW1vZGInO1xuaW1wb3J0IHsgQ29uc3RydWN0IH0gZnJvbSAnY29uc3RydWN0cyc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgTW9uaXRvcmluZ1N0YWNrUHJvcHMgZXh0ZW5kcyBjZGsuU3RhY2tQcm9wcyB7XG4gIGNsdXN0ZXJOYW1lOiBzdHJpbmc7XG4gIGFsYk5hbWU6IHN0cmluZztcbiAgbm90aWZpY2F0aW9uRW1haWw/OiBzdHJpbmc7XG4gIGRvbWFpbk5hbWU6IHN0cmluZztcbn1cblxuZXhwb3J0IGNsYXNzIE1hbmRhcmluR2FyZGVuTW9uaXRvcmluZ1N0YWNrIGV4dGVuZHMgY2RrLlN0YWNrIHtcbiAgcHVibGljIHJlYWRvbmx5IGRhc2hib2FyZDogY2xvdWR3YXRjaC5EYXNoYm9hcmQ7XG4gIHB1YmxpYyByZWFkb25seSBhbGFybVRvcGljOiBzbnMuVG9waWM7XG5cbiAgY29uc3RydWN0b3Ioc2NvcGU6IENvbnN0cnVjdCwgaWQ6IHN0cmluZywgcHJvcHM6IE1vbml0b3JpbmdTdGFja1Byb3BzKSB7XG4gICAgc3VwZXIoc2NvcGUsIGlkLCBwcm9wcyk7XG5cbiAgICBjb25zdCB7IGNsdXN0ZXJOYW1lLCBhbGJOYW1lLCBub3RpZmljYXRpb25FbWFpbCwgZG9tYWluTmFtZSB9ID0gcHJvcHM7XG5cbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgLy8gU05TIFRvcGljIGZvciBBbGFybXNcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgdGhpcy5hbGFybVRvcGljID0gbmV3IHNucy5Ub3BpYyh0aGlzLCAnQWxhcm1Ub3BpYycsIHtcbiAgICAgIHRvcGljTmFtZTogJ21hbmRhcmluLWdhcmRlbi1hbGFybXMnLFxuICAgICAgZGlzcGxheU5hbWU6ICdNYW5kYXJpbiBHYXJkZW4gU3lzdGVtIEFsYXJtcycsXG4gICAgfSk7XG5cbiAgICBpZiAobm90aWZpY2F0aW9uRW1haWwpIHtcbiAgICAgIHRoaXMuYWxhcm1Ub3BpYy5hZGRTdWJzY3JpcHRpb24oXG4gICAgICAgIG5ldyBzbnNfc3Vic2NyaXB0aW9ucy5FbWFpbFN1YnNjcmlwdGlvbihub3RpZmljYXRpb25FbWFpbClcbiAgICAgICk7XG4gICAgfVxuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIENsb3VkV2F0Y2ggRGFzaGJvYXJkXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIHRoaXMuZGFzaGJvYXJkID0gbmV3IGNsb3Vkd2F0Y2guRGFzaGJvYXJkKHRoaXMsICdEYXNoYm9hcmQnLCB7XG4gICAgICBkYXNoYm9hcmROYW1lOiAnbWFuZGFyaW4tZ2FyZGVuLWRhc2hib2FyZCcsXG4gICAgICBkZWZhdWx0SW50ZXJ2YWw6IGNkay5EdXJhdGlvbi5ob3VycygzKSxcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBFQ1MgTWV0cmljc1xuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICBjb25zdCBlY3NTZXJ2aWNlTmFtZXMgPSBbXG4gICAgICAnYXV0aC1zZXJ2aWNlJyxcbiAgICAgICdsbG0tcHJveHknLFxuICAgICAgJ25hdHMtYnJpZGdlJyxcbiAgICAgICdzY2hlZHVsaW5nLXNlcnZpY2UnLFxuICAgICAgJ3Byb2dyZXNzLXNlcnZpY2UnLFxuICAgICAgJ2FwaS1nYXRld2F5JyxcbiAgICBdO1xuXG4gICAgLy8gQ1BVIFV0aWxpemF0aW9uIFdpZGdldFxuICAgIGNvbnN0IGNwdVdpZGdldHMgPSBlY3NTZXJ2aWNlTmFtZXMubWFwKHNlcnZpY2VOYW1lID0+IFxuICAgICAgbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgICB0aXRsZTogYCR7c2VydmljZU5hbWV9IENQVSBVdGlsaXphdGlvbmAsXG4gICAgICAgIGxlZnQ6IFtcbiAgICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0VDUycsXG4gICAgICAgICAgICBtZXRyaWNOYW1lOiAnQ1BVVXRpbGl6YXRpb24nLFxuICAgICAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgICAgICBDbHVzdGVyTmFtZTogY2x1c3Rlck5hbWUsXG4gICAgICAgICAgICAgIFNlcnZpY2VOYW1lOiBzZXJ2aWNlTmFtZSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBzdGF0aXN0aWM6ICdBdmVyYWdlJyxcbiAgICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgICAgfSksXG4gICAgICAgIF0sXG4gICAgICAgIHdpZHRoOiA4LFxuICAgICAgICBoZWlnaHQ6IDYsXG4gICAgICB9KVxuICAgICk7XG5cbiAgICAvLyBNZW1vcnkgVXRpbGl6YXRpb24gV2lkZ2V0XG4gICAgY29uc3QgbWVtb3J5V2lkZ2V0cyA9IGVjc1NlcnZpY2VOYW1lcy5tYXAoc2VydmljZU5hbWUgPT4gXG4gICAgICBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICAgIHRpdGxlOiBgJHtzZXJ2aWNlTmFtZX0gTWVtb3J5IFV0aWxpemF0aW9uYCxcbiAgICAgICAgbGVmdDogW1xuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvRUNTJyxcbiAgICAgICAgICAgIG1ldHJpY05hbWU6ICdNZW1vcnlVdGlsaXphdGlvbicsXG4gICAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICAgIENsdXN0ZXJOYW1lOiBjbHVzdGVyTmFtZSxcbiAgICAgICAgICAgICAgU2VydmljZU5hbWU6IHNlcnZpY2VOYW1lLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHN0YXRpc3RpYzogJ0F2ZXJhZ2UnLFxuICAgICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgICB9KSxcbiAgICAgICAgXSxcbiAgICAgICAgd2lkdGg6IDgsXG4gICAgICAgIGhlaWdodDogNixcbiAgICAgIH0pXG4gICAgKTtcblxuICAgIC8vIFRhc2sgQ291bnQgV2lkZ2V0XG4gICAgY29uc3QgdGFza0NvdW50V2lkZ2V0ID0gbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgdGl0bGU6ICdFQ1MgVGFzayBDb3VudCcsXG4gICAgICBsZWZ0OiBlY3NTZXJ2aWNlTmFtZXMubWFwKHNlcnZpY2VOYW1lID0+IFxuICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9FQ1MnLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdEZXNpcmVkVGFza0NvdW50JyxcbiAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICBDbHVzdGVyTmFtZTogY2x1c3Rlck5hbWUsXG4gICAgICAgICAgICBTZXJ2aWNlTmFtZTogc2VydmljZU5hbWUsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdBdmVyYWdlJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICB9KVxuICAgICAgKSxcbiAgICAgIHdpZHRoOiAxMixcbiAgICAgIGhlaWdodDogNixcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBBTEIgTWV0cmljc1xuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICBjb25zdCBhbGJSZXF1ZXN0Q291bnQgPSBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICB0aXRsZTogJ0FMQiBSZXF1ZXN0IENvdW50JyxcbiAgICAgIGxlZnQ6IFtcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBwbGljYXRpb25FTEInLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdSZXF1ZXN0Q291bnQnLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIExvYWRCYWxhbmNlcjogYGFwcC8ke2FsYk5hbWV9YCxcbiAgICAgICAgICB9LFxuICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXG4gICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgfSksXG4gICAgICBdLFxuICAgICAgd2lkdGg6IDgsXG4gICAgICBoZWlnaHQ6IDYsXG4gICAgfSk7XG5cbiAgICBjb25zdCBhbGJUYXJnZXRSZXNwb25zZVRpbWUgPSBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICB0aXRsZTogJ0FMQiBUYXJnZXQgUmVzcG9uc2UgVGltZScsXG4gICAgICBsZWZ0OiBbXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0FwcGxpY2F0aW9uRUxCJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnVGFyZ2V0UmVzcG9uc2VUaW1lJyxcbiAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICBMb2FkQmFsYW5jZXI6IGBhcHAvJHthbGJOYW1lfWAsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdBdmVyYWdlJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICB9KSxcbiAgICAgIF0sXG4gICAgICByaWdodDogW1xuICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9BcHBsaWNhdGlvbkVMQicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ1RhcmdldFJlc3BvbnNlVGltZScsXG4gICAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgICAgTG9hZEJhbGFuY2VyOiBgYXBwLyR7YWxiTmFtZX1gLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAncDk5JyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICB9KSxcbiAgICAgIF0sXG4gICAgICB3aWR0aDogOCxcbiAgICAgIGhlaWdodDogNixcbiAgICB9KTtcblxuICAgIGNvbnN0IGFsYkh0dHBFcnJvcnMgPSBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICB0aXRsZTogJ0FMQiBIVFRQIEVycm9ycycsXG4gICAgICBsZWZ0OiBbXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0FwcGxpY2F0aW9uRUxCJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnSFRUUENvZGVfVGFyZ2V0XzRYWF9Db3VudCcsXG4gICAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgICAgTG9hZEJhbGFuY2VyOiBgYXBwLyR7YWxiTmFtZX1gLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICAgIGNvbG9yOiBjbG91ZHdhdGNoLkNvbG9yLk9SQU5HRSxcbiAgICAgICAgfSksXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0FwcGxpY2F0aW9uRUxCJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnSFRUUENvZGVfVGFyZ2V0XzVYWF9Db3VudCcsXG4gICAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgICAgTG9hZEJhbGFuY2VyOiBgYXBwLyR7YWxiTmFtZX1gLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICAgIGNvbG9yOiBjbG91ZHdhdGNoLkNvbG9yLlJFRCxcbiAgICAgICAgfSksXG4gICAgICBdLFxuICAgICAgd2lkdGg6IDgsXG4gICAgICBoZWlnaHQ6IDYsXG4gICAgfSk7XG5cbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgLy8gRHluYW1vREIgTWV0cmljc1xuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICBjb25zdCBkeW5hbW9UYWJsZXMgPSBbXG4gICAgICAnVGFpd2FuTWFuZGFyaW5Vc2VycycsXG4gICAgICAnVGFpd2FuTWFuZGFyaW5FdmVudHMnLFxuICAgICAgJ1RhaXdhbk1hbmRhcmluVXNhZ2UnLFxuICAgIF07XG5cbiAgICBjb25zdCBkeW5hbW9Db25zdW1lZENhcGFjaXR5ID0gbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgdGl0bGU6ICdEeW5hbW9EQiBDb25zdW1lZCBDYXBhY2l0eScsXG4gICAgICBsZWZ0OiBkeW5hbW9UYWJsZXMubWFwKHRhYmxlTmFtZSA9PiBcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvRHluYW1vREInLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdDb25zdW1lZFJlYWRDYXBhY2l0eVVuaXRzJyxcbiAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICBUYWJsZU5hbWU6IHRhYmxlTmFtZSxcbiAgICAgICAgICB9LFxuICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXG4gICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgfSlcbiAgICAgICksXG4gICAgICByaWdodDogZHluYW1vVGFibGVzLm1hcCh0YWJsZU5hbWUgPT4gXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0R5bmFtb0RCJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnQ29uc3VtZWRXcml0ZUNhcGFjaXR5VW5pdHMnLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIFRhYmxlTmFtZTogdGFibGVOYW1lLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICB9KVxuICAgICAgKSxcbiAgICAgIHdpZHRoOiAxMixcbiAgICAgIGhlaWdodDogNixcbiAgICB9KTtcblxuICAgIGNvbnN0IGR5bmFtb1Rocm90dGxlcyA9IG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgIHRpdGxlOiAnRHluYW1vREIgVGhyb3R0bGVkIFJlcXVlc3RzJyxcbiAgICAgIGxlZnQ6IGR5bmFtb1RhYmxlcy5tYXAodGFibGVOYW1lID0+IFxuICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9EeW5hbW9EQicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ1VzZXJFcnJvcnMnLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIFRhYmxlTmFtZTogdGFibGVOYW1lLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICAgIGNvbG9yOiBjbG91ZHdhdGNoLkNvbG9yLlJFRCxcbiAgICAgICAgfSlcbiAgICAgICksXG4gICAgICB3aWR0aDogMTIsXG4gICAgICBoZWlnaHQ6IDYsXG4gICAgfSk7XG5cbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgLy8gQ3VzdG9tIEFwcGxpY2F0aW9uIE1ldHJpY3NcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgY29uc3QgYXBpR2F0ZXdheU1ldHJpY3MgPSBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICB0aXRsZTogJ0FQSSBHYXRld2F5IEN1c3RvbSBNZXRyaWNzJyxcbiAgICAgIGxlZnQ6IFtcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdNYW5kYXJpbkdhcmRlbicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ1JlcXVlc3RzVG90YWwnLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIFNlcnZpY2U6ICdhcGktZ2F0ZXdheScsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgIH0pLFxuICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ01hbmRhcmluR2FyZGVuJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnUmVxdWVzdER1cmF0aW9uJyxcbiAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICBTZXJ2aWNlOiAnYXBpLWdhdGV3YXknLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnQXZlcmFnZScsXG4gICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgfSksXG4gICAgICBdLFxuICAgICAgd2lkdGg6IDEyLFxuICAgICAgaGVpZ2h0OiA2LFxuICAgIH0pO1xuXG4gICAgY29uc3QgcHJvbnVuY2lhdGlvbk1ldHJpY3MgPSBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICB0aXRsZTogJ1Byb251bmNpYXRpb24gQW5hbHlzaXMgTWV0cmljcycsXG4gICAgICBsZWZ0OiBbXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnTWFuZGFyaW5HYXJkZW4nLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdQcm9udW5jaWF0aW9uQXR0ZW1wdHMnLFxuICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXG4gICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgfSksXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnTWFuZGFyaW5HYXJkZW4nLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdQcm9udW5jaWF0aW9uQWNjdXJhY3knLFxuICAgICAgICAgIHN0YXRpc3RpYzogJ0F2ZXJhZ2UnLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgIH0pLFxuICAgICAgXSxcbiAgICAgIHdpZHRoOiAxMixcbiAgICAgIGhlaWdodDogNixcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBCdXNpbmVzcyBNZXRyaWNzXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIGNvbnN0IHVzZXJBY3Rpdml0eVdpZGdldCA9IG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgIHRpdGxlOiAnVXNlciBBY3Rpdml0eScsXG4gICAgICBsZWZ0OiBbXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnTWFuZGFyaW5HYXJkZW4nLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdBY3RpdmVVc2VycycsXG4gICAgICAgICAgc3RhdGlzdGljOiAnTWF4aW11bScsXG4gICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24uaG91cnMoMSksXG4gICAgICAgIH0pLFxuICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ01hbmRhcmluR2FyZGVuJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnTmV3VHJpYWxVc2VycycsXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5ob3VycygxKSxcbiAgICAgICAgfSksXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnTWFuZGFyaW5HYXJkZW4nLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdDb252ZXJ0ZWRVc2VycycsXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5ob3VycygxKSxcbiAgICAgICAgfSksXG4gICAgICBdLFxuICAgICAgd2lkdGg6IDEyLFxuICAgICAgaGVpZ2h0OiA2LFxuICAgIH0pO1xuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIEFkZCBXaWRnZXRzIHRvIERhc2hib2FyZFxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICB0aGlzLmRhc2hib2FyZC5hZGRXaWRnZXRzKFxuICAgICAgLy8gUm93IDE6IE92ZXJ2aWV3XG4gICAgICBhbGJSZXF1ZXN0Q291bnQsXG4gICAgICBhbGJUYXJnZXRSZXNwb25zZVRpbWUsXG4gICAgICBhbGJIdHRwRXJyb3JzLFxuICAgICk7XG5cbiAgICB0aGlzLmRhc2hib2FyZC5hZGRXaWRnZXRzKFxuICAgICAgLy8gUm93IDI6IEVDUyBUYXNrc1xuICAgICAgdGFza0NvdW50V2lkZ2V0LFxuICAgICAgYXBpR2F0ZXdheU1ldHJpY3MsXG4gICAgKTtcblxuICAgIC8vIFJvdyAzICYgNDogRUNTIENQVS9NZW1vcnkgKDMgcGVyIHJvdylcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGNwdVdpZGdldHMubGVuZ3RoOyBpICs9IDMpIHtcbiAgICAgIHRoaXMuZGFzaGJvYXJkLmFkZFdpZGdldHMoLi4uY3B1V2lkZ2V0cy5zbGljZShpLCBpICsgMykpO1xuICAgIH1cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG1lbW9yeVdpZGdldHMubGVuZ3RoOyBpICs9IDMpIHtcbiAgICAgIHRoaXMuZGFzaGJvYXJkLmFkZFdpZGdldHMoLi4ubWVtb3J5V2lkZ2V0cy5zbGljZShpLCBpICsgMykpO1xuICAgIH1cblxuICAgIHRoaXMuZGFzaGJvYXJkLmFkZFdpZGdldHMoXG4gICAgICAvLyBSb3cgNTogRHluYW1vREJcbiAgICAgIGR5bmFtb0NvbnN1bWVkQ2FwYWNpdHksXG4gICAgICBkeW5hbW9UaHJvdHRsZXMsXG4gICAgKTtcblxuICAgIHRoaXMuZGFzaGJvYXJkLmFkZFdpZGdldHMoXG4gICAgICAvLyBSb3cgNjogQXBwbGljYXRpb24gTWV0cmljc1xuICAgICAgcHJvbnVuY2lhdGlvbk1ldHJpY3MsXG4gICAgICB1c2VyQWN0aXZpdHlXaWRnZXQsXG4gICAgKTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBDbG91ZFdhdGNoIEFsYXJtc1xuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICBcbiAgICAvLyBIaWdoIEVycm9yIFJhdGUgQWxhcm1cbiAgICBjb25zdCBoaWdoRXJyb3JSYXRlQWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCAnSGlnaEVycm9yUmF0ZUFsYXJtJywge1xuICAgICAgYWxhcm1OYW1lOiAnbWFuZGFyaW4tZ2FyZGVuLWhpZ2gtZXJyb3ItcmF0ZScsXG4gICAgICBhbGFybURlc2NyaXB0aW9uOiAnQWxlcnQgd2hlbiA1WFggZXJyb3IgcmF0ZSBleGNlZWRzIDElJyxcbiAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWF0aEV4cHJlc3Npb24oe1xuICAgICAgICBleHByZXNzaW9uOiAnKG0xIC8gbTIpICogMTAwJyxcbiAgICAgICAgdXNpbmdNZXRyaWNzOiB7XG4gICAgICAgICAgbTE6IG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBwbGljYXRpb25FTEInLFxuICAgICAgICAgICAgbWV0cmljTmFtZTogJ0hUVFBDb2RlX1RhcmdldF81WFhfQ291bnQnLFxuICAgICAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgICAgICBMb2FkQmFsYW5jZXI6IGBhcHAvJHthbGJOYW1lfWAsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgICAgfSksXG4gICAgICAgICAgbTI6IG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBwbGljYXRpb25FTEInLFxuICAgICAgICAgICAgbWV0cmljTmFtZTogJ1JlcXVlc3RDb3VudCcsXG4gICAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICAgIExvYWRCYWxhbmNlcjogYGFwcC8ke2FsYk5hbWV9YCxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgICB9KSxcbiAgICAgICAgfSxcbiAgICAgIH0pLFxuICAgICAgdGhyZXNob2xkOiAxLFxuICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDIsXG4gICAgICBkYXRhcG9pbnRzVG9BbGFybTogMixcbiAgICAgIHRyZWF0TWlzc2luZ0RhdGE6IGNsb3Vkd2F0Y2guVHJlYXRNaXNzaW5nRGF0YS5OT1RfQlJFQUNISU5HLFxuICAgIH0pO1xuICAgIGhpZ2hFcnJvclJhdGVBbGFybS5hZGRBbGFybUFjdGlvbihuZXcgY2xvdWR3YXRjaF9hY3Rpb25zLlNuc0FjdGlvbih0aGlzLmFsYXJtVG9waWMpKTtcblxuICAgIC8vIEhpZ2ggTGF0ZW5jeSBBbGFybVxuICAgIGNvbnN0IGhpZ2hMYXRlbmN5QWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCAnSGlnaExhdGVuY3lBbGFybScsIHtcbiAgICAgIGFsYXJtTmFtZTogJ21hbmRhcmluLWdhcmRlbi1oaWdoLWxhdGVuY3knLFxuICAgICAgYWxhcm1EZXNjcmlwdGlvbjogJ0FsZXJ0IHdoZW4gcDk5IGxhdGVuY3kgZXhjZWVkcyAyIHNlY29uZHMnLFxuICAgICAgbWV0cmljOiBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBwbGljYXRpb25FTEInLFxuICAgICAgICBtZXRyaWNOYW1lOiAnVGFyZ2V0UmVzcG9uc2VUaW1lJyxcbiAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgIExvYWRCYWxhbmNlcjogYGFwcC8ke2FsYk5hbWV9YCxcbiAgICAgICAgfSxcbiAgICAgICAgc3RhdGlzdGljOiAncDk5JyxcbiAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgIH0pLFxuICAgICAgdGhyZXNob2xkOiAyLFxuICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDMsXG4gICAgICBkYXRhcG9pbnRzVG9BbGFybTogMixcbiAgICAgIHRyZWF0TWlzc2luZ0RhdGE6IGNsb3Vkd2F0Y2guVHJlYXRNaXNzaW5nRGF0YS5OT1RfQlJFQUNISU5HLFxuICAgIH0pO1xuICAgIGhpZ2hMYXRlbmN5QWxhcm0uYWRkQWxhcm1BY3Rpb24obmV3IGNsb3Vkd2F0Y2hfYWN0aW9ucy5TbnNBY3Rpb24odGhpcy5hbGFybVRvcGljKSk7XG5cbiAgICAvLyBFQ1MgVGFzayBGYWlsdXJlIEFsYXJtc1xuICAgIGVjc1NlcnZpY2VOYW1lcy5mb3JFYWNoKHNlcnZpY2VOYW1lID0+IHtcbiAgICAgIGNvbnN0IHRhc2tGYWlsdXJlQWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCBgJHtzZXJ2aWNlTmFtZX1UYXNrRmFpbHVyZUFsYXJtYCwge1xuICAgICAgICBhbGFybU5hbWU6IGBtYW5kYXJpbi1nYXJkZW4tJHtzZXJ2aWNlTmFtZX0tdGFzay1mYWlsdXJlYCxcbiAgICAgICAgYWxhcm1EZXNjcmlwdGlvbjogYEFsZXJ0IHdoZW4gJHtzZXJ2aWNlTmFtZX0gaGFzIG5vIHJ1bm5pbmcgdGFza3NgLFxuICAgICAgICBtZXRyaWM6IG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0VDUycsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ1J1bm5pbmdUYXNrQ291bnQnLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIENsdXN0ZXJOYW1lOiBjbHVzdGVyTmFtZSxcbiAgICAgICAgICAgIFNlcnZpY2VOYW1lOiBzZXJ2aWNlTmFtZSxcbiAgICAgICAgICB9LFxuICAgICAgICAgIHN0YXRpc3RpYzogJ0F2ZXJhZ2UnLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgIH0pLFxuICAgICAgICB0aHJlc2hvbGQ6IDEsXG4gICAgICAgIGNvbXBhcmlzb25PcGVyYXRvcjogY2xvdWR3YXRjaC5Db21wYXJpc29uT3BlcmF0b3IuTEVTU19USEFOX1RIUkVTSE9MRCxcbiAgICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDIsXG4gICAgICAgIGRhdGFwb2ludHNUb0FsYXJtOiAyLFxuICAgICAgICB0cmVhdE1pc3NpbmdEYXRhOiBjbG91ZHdhdGNoLlRyZWF0TWlzc2luZ0RhdGEuQlJFQUNISU5HLFxuICAgICAgfSk7XG4gICAgICB0YXNrRmFpbHVyZUFsYXJtLmFkZEFsYXJtQWN0aW9uKG5ldyBjbG91ZHdhdGNoX2FjdGlvbnMuU25zQWN0aW9uKHRoaXMuYWxhcm1Ub3BpYykpO1xuXG4gICAgICAvLyBIaWdoIENQVSBBbGFybVxuICAgICAgY29uc3QgaGlnaENwdUFsYXJtID0gbmV3IGNsb3Vkd2F0Y2guQWxhcm0odGhpcywgYCR7c2VydmljZU5hbWV9SGlnaENwdUFsYXJtYCwge1xuICAgICAgICBhbGFybU5hbWU6IGBtYW5kYXJpbi1nYXJkZW4tJHtzZXJ2aWNlTmFtZX0taGlnaC1jcHVgLFxuICAgICAgICBhbGFybURlc2NyaXB0aW9uOiBgQWxlcnQgd2hlbiAke3NlcnZpY2VOYW1lfSBDUFUgZXhjZWVkcyA4MCVgLFxuICAgICAgICBtZXRyaWM6IG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0VDUycsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ0NQVVV0aWxpemF0aW9uJyxcbiAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICBDbHVzdGVyTmFtZTogY2x1c3Rlck5hbWUsXG4gICAgICAgICAgICBTZXJ2aWNlTmFtZTogc2VydmljZU5hbWUsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdBdmVyYWdlJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICB9KSxcbiAgICAgICAgdGhyZXNob2xkOiA4MCxcbiAgICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDMsXG4gICAgICAgIGRhdGFwb2ludHNUb0FsYXJtOiAyLFxuICAgICAgICB0cmVhdE1pc3NpbmdEYXRhOiBjbG91ZHdhdGNoLlRyZWF0TWlzc2luZ0RhdGEuTk9UX0JSRUFDSElORyxcbiAgICAgIH0pO1xuICAgICAgaGlnaENwdUFsYXJtLmFkZEFsYXJtQWN0aW9uKG5ldyBjbG91ZHdhdGNoX2FjdGlvbnMuU25zQWN0aW9uKHRoaXMuYWxhcm1Ub3BpYykpO1xuICAgIH0pO1xuXG4gICAgLy8gRHluYW1vREIgVGhyb3R0bGluZyBBbGFybXNcbiAgICBkeW5hbW9UYWJsZXMuZm9yRWFjaCh0YWJsZU5hbWUgPT4ge1xuICAgICAgY29uc3QgdGhyb3R0bGVBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsIGAke3RhYmxlTmFtZX1UaHJvdHRsZUFsYXJtYCwge1xuICAgICAgICBhbGFybU5hbWU6IGBtYW5kYXJpbi1nYXJkZW4tJHt0YWJsZU5hbWUudG9Mb3dlckNhc2UoKX0tdGhyb3R0bGVgLFxuICAgICAgICBhbGFybURlc2NyaXB0aW9uOiBgQWxlcnQgd2hlbiAke3RhYmxlTmFtZX0gZXhwZXJpZW5jZXMgdGhyb3R0bGluZ2AsXG4gICAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvRHluYW1vREInLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdVc2VyRXJyb3JzJyxcbiAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICBUYWJsZU5hbWU6IHRhYmxlTmFtZSxcbiAgICAgICAgICB9LFxuICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXG4gICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgfSksXG4gICAgICAgIHRocmVzaG9sZDogMTAsXG4gICAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAyLFxuICAgICAgICBkYXRhcG9pbnRzVG9BbGFybTogMSxcbiAgICAgICAgdHJlYXRNaXNzaW5nRGF0YTogY2xvdWR3YXRjaC5UcmVhdE1pc3NpbmdEYXRhLk5PVF9CUkVBQ0hJTkcsXG4gICAgICB9KTtcbiAgICAgIHRocm90dGxlQWxhcm0uYWRkQWxhcm1BY3Rpb24obmV3IGNsb3Vkd2F0Y2hfYWN0aW9ucy5TbnNBY3Rpb24odGhpcy5hbGFybVRvcGljKSk7XG4gICAgfSk7XG5cbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgLy8gTG9nIEluc2lnaHRzIFF1ZXJpZXNcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgY29uc3QgbG9nR3JvdXAgPSBgL2Vjcy8ke2NsdXN0ZXJOYW1lfWA7XG5cbiAgICAvLyBDcmVhdGUgc2F2ZWQgcXVlcmllc1xuICAgIG5ldyBsb2dzLlF1ZXJ5RGVmaW5pdGlvbih0aGlzLCAnRXJyb3JBbmFseXNpc1F1ZXJ5Jywge1xuICAgICAgcXVlcnlEZWZpbml0aW9uTmFtZTogJ21hbmRhcmluLWdhcmRlbi1lcnJvci1hbmFseXNpcycsXG4gICAgICBxdWVyeVN0cmluZzogYGZpZWxkcyBAdGltZXN0YW1wLCBAbWVzc2FnZSwgQGxvZ1N0cmVhbVxufCBmaWx0ZXIgQG1lc3NhZ2UgbGlrZSAvRVJST1J8Q1JJVElDQUx8RkFUQUwvXG58IHN0YXRzIGNvdW50KCkgYnkgYmluKDVtKWAsXG4gICAgICBsb2dHcm91cHM6IFtsb2dzLkxvZ0dyb3VwLmZyb21Mb2dHcm91cE5hbWUodGhpcywgJ0Vjc0xvZ0dyb3VwJywgbG9nR3JvdXApXSxcbiAgICB9KTtcblxuICAgIG5ldyBsb2dzLlF1ZXJ5RGVmaW5pdGlvbih0aGlzLCAnUGVyZm9ybWFuY2VCb3R0bGVuZWNrUXVlcnknLCB7XG4gICAgICBxdWVyeURlZmluaXRpb25OYW1lOiAnbWFuZGFyaW4tZ2FyZGVuLXBlcmZvcm1hbmNlLWJvdHRsZW5lY2tzJyxcbiAgICAgIHF1ZXJ5U3RyaW5nOiBgZmllbGRzIEB0aW1lc3RhbXAsIEBtZXNzYWdlLCBkdXJhdGlvblxufCBmaWx0ZXIgQG1lc3NhZ2UgbGlrZSAvdG9va3xkdXJhdGlvbnxsYXRlbmN5L1xufCBwYXJzZSBAbWVzc2FnZSAvZHVyYXRpb249PGR1cmF0aW9uPi9cbnwgZmlsdGVyIGR1cmF0aW9uID4gMTAwMFxufCBzb3J0IGR1cmF0aW9uIGRlc2NcbnwgbGltaXQgMTAwYCxcbiAgICAgIGxvZ0dyb3VwczogW2xvZ3MuTG9nR3JvdXAuZnJvbUxvZ0dyb3VwTmFtZSh0aGlzLCAnRWNzTG9nR3JvdXAyJywgbG9nR3JvdXApXSxcbiAgICB9KTtcblxuICAgIG5ldyBsb2dzLlF1ZXJ5RGVmaW5pdGlvbih0aGlzLCAnVXNlckpvdXJuZXlRdWVyeScsIHtcbiAgICAgIHF1ZXJ5RGVmaW5pdGlvbk5hbWU6ICdtYW5kYXJpbi1nYXJkZW4tdXNlci1qb3VybmV5JyxcbiAgICAgIHF1ZXJ5U3RyaW5nOiBgZmllbGRzIEB0aW1lc3RhbXAsIHVzZXJfaWQsIGFjdGlvbiwgQG1lc3NhZ2VcbnwgZmlsdGVyIEBtZXNzYWdlIGxpa2UgL1VTRVJ8U0VTU0lPTnxUUklBTC9cbnwgc29ydCBAdGltZXN0YW1wIGFzY2AsXG4gICAgICBsb2dHcm91cHM6IFtsb2dzLkxvZ0dyb3VwLmZyb21Mb2dHcm91cE5hbWUodGhpcywgJ0Vjc0xvZ0dyb3VwMycsIGxvZ0dyb3VwKV0sXG4gICAgfSk7XG5cbiAgICBuZXcgbG9ncy5RdWVyeURlZmluaXRpb24odGhpcywgJ0Nvc3RPcHRpbWl6YXRpb25RdWVyeScsIHtcbiAgICAgIHF1ZXJ5RGVmaW5pdGlvbk5hbWU6ICdtYW5kYXJpbi1nYXJkZW4tY29zdC1vcHRpbWl6YXRpb24nLFxuICAgICAgcXVlcnlTdHJpbmc6IGBmaWVsZHMgQHRpbWVzdGFtcCwgc2VydmljZSwgY3B1X3V0aWxpemF0aW9uLCBtZW1vcnlfdXRpbGl6YXRpb25cbnwgZmlsdGVyIGNwdV91dGlsaXphdGlvbiA8IDIwIE9SIG1lbW9yeV91dGlsaXphdGlvbiA8IDMwXG58IHN0YXRzIGF2ZyhjcHVfdXRpbGl6YXRpb24pIGFzIGF2Z19jcHUsIGF2ZyhtZW1vcnlfdXRpbGl6YXRpb24pIGFzIGF2Z19tZW1vcnkgYnkgc2VydmljZWAsXG4gICAgICBsb2dHcm91cHM6IFtsb2dzLkxvZ0dyb3VwLmZyb21Mb2dHcm91cE5hbWUodGhpcywgJ0Vjc0xvZ0dyb3VwNCcsIGxvZ0dyb3VwKV0sXG4gICAgfSk7XG5cbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgLy8gT3V0cHV0c1xuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnRGFzaGJvYXJkVVJMJywge1xuICAgICAgdmFsdWU6IGBodHRwczovL2NvbnNvbGUuYXdzLmFtYXpvbi5jb20vY2xvdWR3YXRjaC9ob21lP3JlZ2lvbj0ke3RoaXMucmVnaW9ufSNkYXNoYm9hcmRzOm5hbWU9JHt0aGlzLmRhc2hib2FyZC5kYXNoYm9hcmROYW1lfWAsXG4gICAgICBkZXNjcmlwdGlvbjogJ0Nsb3VkV2F0Y2ggRGFzaGJvYXJkIFVSTCcsXG4gICAgfSk7XG5cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnQWxhcm1Ub3BpY0FybicsIHtcbiAgICAgIHZhbHVlOiB0aGlzLmFsYXJtVG9waWMudG9waWNBcm4sXG4gICAgICBkZXNjcmlwdGlvbjogJ1NOUyBUb3BpYyBBUk4gZm9yIEFsYXJtcycsXG4gICAgICBleHBvcnROYW1lOiBgJHt0aGlzLnN0YWNrTmFtZX0tQWxhcm1Ub3BpY0FybmAsXG4gICAgfSk7XG5cbiAgICAvLyBBZGQgdGFnc1xuICAgIGNkay5UYWdzLm9mKHRoaXMpLmFkZCgnUHVycG9zZScsICdNb25pdG9yaW5nJyk7XG4gICAgY2RrLlRhZ3Mub2YodGhpcykuYWRkKCdEb21haW4nLCBkb21haW5OYW1lKTtcbiAgfVxufSJdfQ==
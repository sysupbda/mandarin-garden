"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MandarinGardenMonitoringStack = void 0;
const cdk = require("aws-cdk-lib");
const cloudwatch = require("aws-cdk-lib/aws-cloudwatch");
const sns = require("aws-cdk-lib/aws-sns");
const sns_subscriptions = require("aws-cdk-lib/aws-sns-subscriptions");
const cloudwatch_actions = require("aws-cdk-lib/aws-cloudwatch-actions");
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
        // Error analysis query removed - CloudWatch Insights queries can be created manually
        // Performance bottleneck query removed - CloudWatch Insights queries can be created manually
        // User journey query removed - CloudWatch Insights queries can be created manually
        // Cost optimization query removed - CloudWatch Insights queries can be created manually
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibW9uaXRvcmluZy1zdGFjay5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIm1vbml0b3Jpbmctc3RhY2sudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBQUEsbUNBQW1DO0FBQ25DLHlEQUF5RDtBQUN6RCwyQ0FBMkM7QUFDM0MsdUVBQXVFO0FBQ3ZFLHlFQUF5RTtBQWN6RSxNQUFhLDZCQUE4QixTQUFRLEdBQUcsQ0FBQyxLQUFLO0lBSTFELFlBQVksS0FBZ0IsRUFBRSxFQUFVLEVBQUUsS0FBMkI7UUFDbkUsS0FBSyxDQUFDLEtBQUssRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7UUFFeEIsTUFBTSxFQUFFLFdBQVcsRUFBRSxPQUFPLEVBQUUsaUJBQWlCLEVBQUUsVUFBVSxFQUFFLEdBQUcsS0FBSyxDQUFDO1FBRXRFLDhDQUE4QztRQUM5Qyx1QkFBdUI7UUFDdkIsOENBQThDO1FBQzlDLElBQUksQ0FBQyxVQUFVLEdBQUcsSUFBSSxHQUFHLENBQUMsS0FBSyxDQUFDLElBQUksRUFBRSxZQUFZLEVBQUU7WUFDbEQsU0FBUyxFQUFFLHdCQUF3QjtZQUNuQyxXQUFXLEVBQUUsK0JBQStCO1NBQzdDLENBQUMsQ0FBQztRQUVILElBQUksaUJBQWlCLEVBQUUsQ0FBQztZQUN0QixJQUFJLENBQUMsVUFBVSxDQUFDLGVBQWUsQ0FDN0IsSUFBSSxpQkFBaUIsQ0FBQyxpQkFBaUIsQ0FBQyxpQkFBaUIsQ0FBQyxDQUMzRCxDQUFDO1FBQ0osQ0FBQztRQUVELDhDQUE4QztRQUM5Qyx1QkFBdUI7UUFDdkIsOENBQThDO1FBQzlDLElBQUksQ0FBQyxTQUFTLEdBQUcsSUFBSSxVQUFVLENBQUMsU0FBUyxDQUFDLElBQUksRUFBRSxXQUFXLEVBQUU7WUFDM0QsYUFBYSxFQUFFLDJCQUEyQjtZQUMxQyxlQUFlLEVBQUUsR0FBRyxDQUFDLFFBQVEsQ0FBQyxLQUFLLENBQUMsQ0FBQyxDQUFDO1NBQ3ZDLENBQUMsQ0FBQztRQUVILDhDQUE4QztRQUM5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SSxFQUFFLGVBQWUsRUFBRTtZQUN2QyxLQUFLLEVBQUUsSUFBSSxDQUFDLFVBQVUsQ0FBQyxRQUFRO1lBQy9CLFdBQVcsRUFBRSwwQkFBMEI7WUFDdkMsVUFBVSxFQUFFLEdBQUcsSUFBSSxDQUFDLFNBQVMsZ0JBQWdCO1NBQzlDLENBQUMsQ0FBQztRQUVILFdBQVc7UUFDWCxHQUFHLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQyxJQUFJLENBQUMsQ0FBQyxHQUFHLENBQUMsU0FBUyxFQUFFLFlBQVksQ0FBQyxDQUFDO1FBQy9DLEdBQUcsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDLElBQUksQ0FBQyxDQUFDLEdBQUcsQ0FBQyxRQUFRLEVBQUUsVUFBVSxDQUFDLENBQUM7SUFDOUMsQ0FBQztDQUNGO0FBMWZELHNFQTBmQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCAqIGFzIGNkayBmcm9tICdhd3MtY2RrLWxpYic7XG5pbXBvcnQgKiBhcyBjbG91ZHdhdGNoIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jbG91ZHdhdGNoJztcbmltcG9ydCAqIGFzIHNucyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc25zJztcbmltcG9ydCAqIGFzIHNuc19zdWJzY3JpcHRpb25zIGZyb20gJ2F3cy1jZGstbGliL2F3cy1zbnMtc3Vic2NyaXB0aW9ucyc7XG5pbXBvcnQgKiBhcyBjbG91ZHdhdGNoX2FjdGlvbnMgZnJvbSAnYXdzLWNkay1saWIvYXdzLWNsb3Vkd2F0Y2gtYWN0aW9ucyc7XG5pbXBvcnQgKiBhcyBsb2dzIGZyb20gJ2F3cy1jZGstbGliL2F3cy1sb2dzJztcbmltcG9ydCAqIGFzIGVjcyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtZWNzJztcbmltcG9ydCAqIGFzIGVsYnYyIGZyb20gJ2F3cy1jZGstbGliL2F3cy1lbGFzdGljbG9hZGJhbGFuY2luZ3YyJztcbmltcG9ydCAqIGFzIGR5bmFtb2RiIGZyb20gJ2F3cy1jZGstbGliL2F3cy1keW5hbW9kYic7XG5pbXBvcnQgeyBDb25zdHJ1Y3QgfSBmcm9tICdjb25zdHJ1Y3RzJztcblxuZXhwb3J0IGludGVyZmFjZSBNb25pdG9yaW5nU3RhY2tQcm9wcyBleHRlbmRzIGNkay5TdGFja1Byb3BzIHtcbiAgY2x1c3Rlck5hbWU6IHN0cmluZztcbiAgYWxiTmFtZTogc3RyaW5nO1xuICBub3RpZmljYXRpb25FbWFpbD86IHN0cmluZztcbiAgZG9tYWluTmFtZTogc3RyaW5nO1xufVxuXG5leHBvcnQgY2xhc3MgTWFuZGFyaW5HYXJkZW5Nb25pdG9yaW5nU3RhY2sgZXh0ZW5kcyBjZGsuU3RhY2sge1xuICBwdWJsaWMgcmVhZG9ubHkgZGFzaGJvYXJkOiBjbG91ZHdhdGNoLkRhc2hib2FyZDtcbiAgcHVibGljIHJlYWRvbmx5IGFsYXJtVG9waWM6IHNucy5Ub3BpYztcblxuICBjb25zdHJ1Y3RvcihzY29wZTogQ29uc3RydWN0LCBpZDogc3RyaW5nLCBwcm9wczogTW9uaXRvcmluZ1N0YWNrUHJvcHMpIHtcbiAgICBzdXBlcihzY29wZSwgaWQsIHByb3BzKTtcblxuICAgIGNvbnN0IHsgY2x1c3Rlck5hbWUsIGFsYk5hbWUsIG5vdGlmaWNhdGlvbkVtYWlsLCBkb21haW5OYW1lIH0gPSBwcm9wcztcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBTTlMgVG9waWMgZm9yIEFsYXJtc1xuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICB0aGlzLmFsYXJtVG9waWMgPSBuZXcgc25zLlRvcGljKHRoaXMsICdBbGFybVRvcGljJywge1xuICAgICAgdG9waWNOYW1lOiAnbWFuZGFyaW4tZ2FyZGVuLWFsYXJtcycsXG4gICAgICBkaXNwbGF5TmFtZTogJ01hbmRhcmluIEdhcmRlbiBTeXN0ZW0gQWxhcm1zJyxcbiAgICB9KTtcblxuICAgIGlmIChub3RpZmljYXRpb25FbWFpbCkge1xuICAgICAgdGhpcy5hbGFybVRvcGljLmFkZFN1YnNjcmlwdGlvbihcbiAgICAgICAgbmV3IHNuc19zdWJzY3JpcHRpb25zLkVtYWlsU3Vic2NyaXB0aW9uKG5vdGlmaWNhdGlvbkVtYWlsKVxuICAgICAgKTtcbiAgICB9XG5cbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgLy8gQ2xvdWRXYXRjaCBEYXNoYm9hcmRcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgdGhpcy5kYXNoYm9hcmQgPSBuZXcgY2xvdWR3YXRjaC5EYXNoYm9hcmQodGhpcywgJ0Rhc2hib2FyZCcsIHtcbiAgICAgIGRhc2hib2FyZE5hbWU6ICdtYW5kYXJpbi1nYXJkZW4tZGFzaGJvYXJkJyxcbiAgICAgIGRlZmF1bHRJbnRlcnZhbDogY2RrLkR1cmF0aW9uLmhvdXJzKDMpLFxuICAgIH0pO1xuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIEVDUyBNZXRyaWNzXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIGNvbnN0IGVjc1NlcnZpY2VOYW1lcyA9IFtcbiAgICAgICdhdXRoLXNlcnZpY2UnLFxuICAgICAgJ2xsbS1wcm94eScsXG4gICAgICAnbmF0cy1icmlkZ2UnLFxuICAgICAgJ3NjaGVkdWxpbmctc2VydmljZScsXG4gICAgICAncHJvZ3Jlc3Mtc2VydmljZScsXG4gICAgICAnYXBpLWdhdGV3YXknLFxuICAgIF07XG5cbiAgICAvLyBDUFUgVXRpbGl6YXRpb24gV2lkZ2V0XG4gICAgY29uc3QgY3B1V2lkZ2V0cyA9IGVjc1NlcnZpY2VOYW1lcy5tYXAoc2VydmljZU5hbWUgPT4gXG4gICAgICBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICAgIHRpdGxlOiBgJHtzZXJ2aWNlTmFtZX0gQ1BVIFV0aWxpemF0aW9uYCxcbiAgICAgICAgbGVmdDogW1xuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvRUNTJyxcbiAgICAgICAgICAgIG1ldHJpY05hbWU6ICdDUFVVdGlsaXphdGlvbicsXG4gICAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICAgIENsdXN0ZXJOYW1lOiBjbHVzdGVyTmFtZSxcbiAgICAgICAgICAgICAgU2VydmljZU5hbWU6IHNlcnZpY2VOYW1lLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHN0YXRpc3RpYzogJ0F2ZXJhZ2UnLFxuICAgICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgICB9KSxcbiAgICAgICAgXSxcbiAgICAgICAgd2lkdGg6IDgsXG4gICAgICAgIGhlaWdodDogNixcbiAgICAgIH0pXG4gICAgKTtcblxuICAgIC8vIE1lbW9yeSBVdGlsaXphdGlvbiBXaWRnZXRcbiAgICBjb25zdCBtZW1vcnlXaWRnZXRzID0gZWNzU2VydmljZU5hbWVzLm1hcChzZXJ2aWNlTmFtZSA9PiBcbiAgICAgIG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgICAgdGl0bGU6IGAke3NlcnZpY2VOYW1lfSBNZW1vcnkgVXRpbGl6YXRpb25gLFxuICAgICAgICBsZWZ0OiBbXG4gICAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9FQ1MnLFxuICAgICAgICAgICAgbWV0cmljTmFtZTogJ01lbW9yeVV0aWxpemF0aW9uJyxcbiAgICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgICAgQ2x1c3Rlck5hbWU6IGNsdXN0ZXJOYW1lLFxuICAgICAgICAgICAgICBTZXJ2aWNlTmFtZTogc2VydmljZU5hbWUsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgc3RhdGlzdGljOiAnQXZlcmFnZScsXG4gICAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICAgIH0pLFxuICAgICAgICBdLFxuICAgICAgICB3aWR0aDogOCxcbiAgICAgICAgaGVpZ2h0OiA2LFxuICAgICAgfSlcbiAgICApO1xuXG4gICAgLy8gVGFzayBDb3VudCBXaWRnZXRcbiAgICBjb25zdCB0YXNrQ291bnRXaWRnZXQgPSBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICB0aXRsZTogJ0VDUyBUYXNrIENvdW50JyxcbiAgICAgIGxlZnQ6IGVjc1NlcnZpY2VOYW1lcy5tYXAoc2VydmljZU5hbWUgPT4gXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0VDUycsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ0Rlc2lyZWRUYXNrQ291bnQnLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIENsdXN0ZXJOYW1lOiBjbHVzdGVyTmFtZSxcbiAgICAgICAgICAgIFNlcnZpY2VOYW1lOiBzZXJ2aWNlTmFtZSxcbiAgICAgICAgICB9LFxuICAgICAgICAgIHN0YXRpc3RpYzogJ0F2ZXJhZ2UnLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgIH0pXG4gICAgICApLFxuICAgICAgd2lkdGg6IDEyLFxuICAgICAgaGVpZ2h0OiA2LFxuICAgIH0pO1xuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIEFMQiBNZXRyaWNzXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIGNvbnN0IGFsYlJlcXVlc3RDb3VudCA9IG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgIHRpdGxlOiAnQUxCIFJlcXVlc3QgQ291bnQnLFxuICAgICAgbGVmdDogW1xuICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9BcHBsaWNhdGlvbkVMQicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ1JlcXVlc3RDb3VudCcsXG4gICAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgICAgTG9hZEJhbGFuY2VyOiBgYXBwLyR7YWxiTmFtZX1gLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICB9KSxcbiAgICAgIF0sXG4gICAgICB3aWR0aDogOCxcbiAgICAgIGhlaWdodDogNixcbiAgICB9KTtcblxuICAgIGNvbnN0IGFsYlRhcmdldFJlc3BvbnNlVGltZSA9IG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgIHRpdGxlOiAnQUxCIFRhcmdldCBSZXNwb25zZSBUaW1lJyxcbiAgICAgIGxlZnQ6IFtcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBwbGljYXRpb25FTEInLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdUYXJnZXRSZXNwb25zZVRpbWUnLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIExvYWRCYWxhbmNlcjogYGFwcC8ke2FsYk5hbWV9YCxcbiAgICAgICAgICB9LFxuICAgICAgICAgIHN0YXRpc3RpYzogJ0F2ZXJhZ2UnLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgIH0pLFxuICAgICAgXSxcbiAgICAgIHJpZ2h0OiBbXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0FwcGxpY2F0aW9uRUxCJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnVGFyZ2V0UmVzcG9uc2VUaW1lJyxcbiAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICBMb2FkQmFsYW5jZXI6IGBhcHAvJHthbGJOYW1lfWAsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdwOTknLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgIH0pLFxuICAgICAgXSxcbiAgICAgIHdpZHRoOiA4LFxuICAgICAgaGVpZ2h0OiA2LFxuICAgIH0pO1xuXG4gICAgY29uc3QgYWxiSHR0cEVycm9ycyA9IG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgIHRpdGxlOiAnQUxCIEhUVFAgRXJyb3JzJyxcbiAgICAgIGxlZnQ6IFtcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBwbGljYXRpb25FTEInLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdIVFRQQ29kZV9UYXJnZXRfNFhYX0NvdW50JyxcbiAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICBMb2FkQmFsYW5jZXI6IGBhcHAvJHthbGJOYW1lfWAsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgICAgY29sb3I6IGNsb3Vkd2F0Y2guQ29sb3IuT1JBTkdFLFxuICAgICAgICB9KSxcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvQXBwbGljYXRpb25FTEInLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdIVFRQQ29kZV9UYXJnZXRfNVhYX0NvdW50JyxcbiAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICBMb2FkQmFsYW5jZXI6IGBhcHAvJHthbGJOYW1lfWAsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgICAgY29sb3I6IGNsb3Vkd2F0Y2guQ29sb3IuUkVELFxuICAgICAgICB9KSxcbiAgICAgIF0sXG4gICAgICB3aWR0aDogOCxcbiAgICAgIGhlaWdodDogNixcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBEeW5hbW9EQiBNZXRyaWNzXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIGNvbnN0IGR5bmFtb1RhYmxlcyA9IFtcbiAgICAgICdUYWl3YW5NYW5kYXJpblVzZXJzJyxcbiAgICAgICdUYWl3YW5NYW5kYXJpbkV2ZW50cycsXG4gICAgICAnVGFpd2FuTWFuZGFyaW5Vc2FnZScsXG4gICAgXTtcblxuICAgIGNvbnN0IGR5bmFtb0NvbnN1bWVkQ2FwYWNpdHkgPSBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICB0aXRsZTogJ0R5bmFtb0RCIENvbnN1bWVkIENhcGFjaXR5JyxcbiAgICAgIGxlZnQ6IGR5bmFtb1RhYmxlcy5tYXAodGFibGVOYW1lID0+IFxuICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9EeW5hbW9EQicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ0NvbnN1bWVkUmVhZENhcGFjaXR5VW5pdHMnLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIFRhYmxlTmFtZTogdGFibGVOYW1lLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICB9KVxuICAgICAgKSxcbiAgICAgIHJpZ2h0OiBkeW5hbW9UYWJsZXMubWFwKHRhYmxlTmFtZSA9PiBcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvRHluYW1vREInLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdDb25zdW1lZFdyaXRlQ2FwYWNpdHlVbml0cycsXG4gICAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgICAgVGFibGVOYW1lOiB0YWJsZU5hbWUsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgIH0pXG4gICAgICApLFxuICAgICAgd2lkdGg6IDEyLFxuICAgICAgaGVpZ2h0OiA2LFxuICAgIH0pO1xuXG4gICAgY29uc3QgZHluYW1vVGhyb3R0bGVzID0gbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgdGl0bGU6ICdEeW5hbW9EQiBUaHJvdHRsZWQgUmVxdWVzdHMnLFxuICAgICAgbGVmdDogZHluYW1vVGFibGVzLm1hcCh0YWJsZU5hbWUgPT4gXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0R5bmFtb0RCJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnVXNlckVycm9ycycsXG4gICAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgICAgVGFibGVOYW1lOiB0YWJsZU5hbWUsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgICAgY29sb3I6IGNsb3Vkd2F0Y2guQ29sb3IuUkVELFxuICAgICAgICB9KVxuICAgICAgKSxcbiAgICAgIHdpZHRoOiAxMixcbiAgICAgIGhlaWdodDogNixcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBDdXN0b20gQXBwbGljYXRpb24gTWV0cmljc1xuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICBjb25zdCBhcGlHYXRld2F5TWV0cmljcyA9IG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgIHRpdGxlOiAnQVBJIEdhdGV3YXkgQ3VzdG9tIE1ldHJpY3MnLFxuICAgICAgbGVmdDogW1xuICAgICAgICBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ01hbmRhcmluR2FyZGVuJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnUmVxdWVzdHNUb3RhbCcsXG4gICAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgICAgU2VydmljZTogJ2FwaS1nYXRld2F5JyxcbiAgICAgICAgICB9LFxuICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXG4gICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgfSksXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnTWFuZGFyaW5HYXJkZW4nLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdSZXF1ZXN0RHVyYXRpb24nLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIFNlcnZpY2U6ICdhcGktZ2F0ZXdheScsXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdBdmVyYWdlJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICB9KSxcbiAgICAgIF0sXG4gICAgICB3aWR0aDogMTIsXG4gICAgICBoZWlnaHQ6IDYsXG4gICAgfSk7XG5cbiAgICBjb25zdCBwcm9udW5jaWF0aW9uTWV0cmljcyA9IG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgIHRpdGxlOiAnUHJvbnVuY2lhdGlvbiBBbmFseXNpcyBNZXRyaWNzJyxcbiAgICAgIGxlZnQ6IFtcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdNYW5kYXJpbkdhcmRlbicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ1Byb251bmNpYXRpb25BdHRlbXB0cycsXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICB9KSxcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdNYW5kYXJpbkdhcmRlbicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ1Byb251bmNpYXRpb25BY2N1cmFjeScsXG4gICAgICAgICAgc3RhdGlzdGljOiAnQXZlcmFnZScsXG4gICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgfSksXG4gICAgICBdLFxuICAgICAgd2lkdGg6IDEyLFxuICAgICAgaGVpZ2h0OiA2LFxuICAgIH0pO1xuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIEJ1c2luZXNzIE1ldHJpY3NcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgY29uc3QgdXNlckFjdGl2aXR5V2lkZ2V0ID0gbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgdGl0bGU6ICdVc2VyIEFjdGl2aXR5JyxcbiAgICAgIGxlZnQ6IFtcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdNYW5kYXJpbkdhcmRlbicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ0FjdGl2ZVVzZXJzJyxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdNYXhpbXVtJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5ob3VycygxKSxcbiAgICAgICAgfSksXG4gICAgICAgIG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgbmFtZXNwYWNlOiAnTWFuZGFyaW5HYXJkZW4nLFxuICAgICAgICAgIG1ldHJpY05hbWU6ICdOZXdUcmlhbFVzZXJzJyxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLmhvdXJzKDEpLFxuICAgICAgICB9KSxcbiAgICAgICAgbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdNYW5kYXJpbkdhcmRlbicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ0NvbnZlcnRlZFVzZXJzJyxcbiAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLmhvdXJzKDEpLFxuICAgICAgICB9KSxcbiAgICAgIF0sXG4gICAgICB3aWR0aDogMTIsXG4gICAgICBoZWlnaHQ6IDYsXG4gICAgfSk7XG5cbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgLy8gQWRkIFdpZGdldHMgdG8gRGFzaGJvYXJkXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIHRoaXMuZGFzaGJvYXJkLmFkZFdpZGdldHMoXG4gICAgICAvLyBSb3cgMTogT3ZlcnZpZXdcbiAgICAgIGFsYlJlcXVlc3RDb3VudCxcbiAgICAgIGFsYlRhcmdldFJlc3BvbnNlVGltZSxcbiAgICAgIGFsYkh0dHBFcnJvcnMsXG4gICAgKTtcblxuICAgIHRoaXMuZGFzaGJvYXJkLmFkZFdpZGdldHMoXG4gICAgICAvLyBSb3cgMjogRUNTIFRhc2tzXG4gICAgICB0YXNrQ291bnRXaWRnZXQsXG4gICAgICBhcGlHYXRld2F5TWV0cmljcyxcbiAgICApO1xuXG4gICAgLy8gUm93IDMgJiA0OiBFQ1MgQ1BVL01lbW9yeSAoMyBwZXIgcm93KVxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgY3B1V2lkZ2V0cy5sZW5ndGg7IGkgKz0gMykge1xuICAgICAgdGhpcy5kYXNoYm9hcmQuYWRkV2lkZ2V0cyguLi5jcHVXaWRnZXRzLnNsaWNlKGksIGkgKyAzKSk7XG4gICAgfVxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWVtb3J5V2lkZ2V0cy5sZW5ndGg7IGkgKz0gMykge1xuICAgICAgdGhpcy5kYXNoYm9hcmQuYWRkV2lkZ2V0cyguLi5tZW1vcnlXaWRnZXRzLnNsaWNlKGksIGkgKyAzKSk7XG4gICAgfVxuXG4gICAgdGhpcy5kYXNoYm9hcmQuYWRkV2lkZ2V0cyhcbiAgICAgIC8vIFJvdyA1OiBEeW5hbW9EQlxuICAgICAgZHluYW1vQ29uc3VtZWRDYXBhY2l0eSxcbiAgICAgIGR5bmFtb1Rocm90dGxlcyxcbiAgICApO1xuXG4gICAgdGhpcy5kYXNoYm9hcmQuYWRkV2lkZ2V0cyhcbiAgICAgIC8vIFJvdyA2OiBBcHBsaWNhdGlvbiBNZXRyaWNzXG4gICAgICBwcm9udW5jaWF0aW9uTWV0cmljcyxcbiAgICAgIHVzZXJBY3Rpdml0eVdpZGdldCxcbiAgICApO1xuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIENsb3VkV2F0Y2ggQWxhcm1zXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIFxuICAgIC8vIEhpZ2ggRXJyb3IgUmF0ZSBBbGFybVxuICAgIGNvbnN0IGhpZ2hFcnJvclJhdGVBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsICdIaWdoRXJyb3JSYXRlQWxhcm0nLCB7XG4gICAgICBhbGFybU5hbWU6ICdtYW5kYXJpbi1nYXJkZW4taGlnaC1lcnJvci1yYXRlJyxcbiAgICAgIGFsYXJtRGVzY3JpcHRpb246ICdBbGVydCB3aGVuIDVYWCBlcnJvciByYXRlIGV4Y2VlZHMgMSUnLFxuICAgICAgbWV0cmljOiBuZXcgY2xvdWR3YXRjaC5NYXRoRXhwcmVzc2lvbih7XG4gICAgICAgIGV4cHJlc3Npb246ICcobTEgLyBtMikgKiAxMDAnLFxuICAgICAgICB1c2luZ01ldHJpY3M6IHtcbiAgICAgICAgICBtMTogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9BcHBsaWNhdGlvbkVMQicsXG4gICAgICAgICAgICBtZXRyaWNOYW1lOiAnSFRUUENvZGVfVGFyZ2V0XzVYWF9Db3VudCcsXG4gICAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgICAgIExvYWRCYWxhbmNlcjogYGFwcC8ke2FsYk5hbWV9YCxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nLFxuICAgICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgICB9KSxcbiAgICAgICAgICBtMjogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9BcHBsaWNhdGlvbkVMQicsXG4gICAgICAgICAgICBtZXRyaWNOYW1lOiAnUmVxdWVzdENvdW50JyxcbiAgICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgICAgTG9hZEJhbGFuY2VyOiBgYXBwLyR7YWxiTmFtZX1gLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bScsXG4gICAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICAgIH0pLFxuICAgICAgICB9LFxuICAgICAgfSksXG4gICAgICB0aHJlc2hvbGQ6IDEsXG4gICAgICBldmFsdWF0aW9uUGVyaW9kczogMixcbiAgICAgIGRhdGFwb2ludHNUb0FsYXJtOiAyLFxuICAgICAgdHJlYXRNaXNzaW5nRGF0YTogY2xvdWR3YXRjaC5UcmVhdE1pc3NpbmdEYXRhLk5PVF9CUkVBQ0hJTkcsXG4gICAgfSk7XG4gICAgaGlnaEVycm9yUmF0ZUFsYXJtLmFkZEFsYXJtQWN0aW9uKG5ldyBjbG91ZHdhdGNoX2FjdGlvbnMuU25zQWN0aW9uKHRoaXMuYWxhcm1Ub3BpYykpO1xuXG4gICAgLy8gSGlnaCBMYXRlbmN5IEFsYXJtXG4gICAgY29uc3QgaGlnaExhdGVuY3lBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsICdIaWdoTGF0ZW5jeUFsYXJtJywge1xuICAgICAgYWxhcm1OYW1lOiAnbWFuZGFyaW4tZ2FyZGVuLWhpZ2gtbGF0ZW5jeScsXG4gICAgICBhbGFybURlc2NyaXB0aW9uOiAnQWxlcnQgd2hlbiBwOTkgbGF0ZW5jeSBleGNlZWRzIDIgc2Vjb25kcycsXG4gICAgICBtZXRyaWM6IG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgIG5hbWVzcGFjZTogJ0FXUy9BcHBsaWNhdGlvbkVMQicsXG4gICAgICAgIG1ldHJpY05hbWU6ICdUYXJnZXRSZXNwb25zZVRpbWUnLFxuICAgICAgICBkaW1lbnNpb25zTWFwOiB7XG4gICAgICAgICAgTG9hZEJhbGFuY2VyOiBgYXBwLyR7YWxiTmFtZX1gLFxuICAgICAgICB9LFxuICAgICAgICBzdGF0aXN0aWM6ICdwOTknLFxuICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgfSksXG4gICAgICB0aHJlc2hvbGQ6IDIsXG4gICAgICBldmFsdWF0aW9uUGVyaW9kczogMyxcbiAgICAgIGRhdGFwb2ludHNUb0FsYXJtOiAyLFxuICAgICAgdHJlYXRNaXNzaW5nRGF0YTogY2xvdWR3YXRjaC5UcmVhdE1pc3NpbmdEYXRhLk5PVF9CUkVBQ0hJTkcsXG4gICAgfSk7XG4gICAgaGlnaExhdGVuY3lBbGFybS5hZGRBbGFybUFjdGlvbihuZXcgY2xvdWR3YXRjaF9hY3Rpb25zLlNuc0FjdGlvbih0aGlzLmFsYXJtVG9waWMpKTtcblxuICAgIC8vIEVDUyBUYXNrIEZhaWx1cmUgQWxhcm1zXG4gICAgZWNzU2VydmljZU5hbWVzLmZvckVhY2goc2VydmljZU5hbWUgPT4ge1xuICAgICAgY29uc3QgdGFza0ZhaWx1cmVBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsIGAke3NlcnZpY2VOYW1lfVRhc2tGYWlsdXJlQWxhcm1gLCB7XG4gICAgICAgIGFsYXJtTmFtZTogYG1hbmRhcmluLWdhcmRlbi0ke3NlcnZpY2VOYW1lfS10YXNrLWZhaWx1cmVgLFxuICAgICAgICBhbGFybURlc2NyaXB0aW9uOiBgQWxlcnQgd2hlbiAke3NlcnZpY2VOYW1lfSBoYXMgbm8gcnVubmluZyB0YXNrc2AsXG4gICAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvRUNTJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnUnVubmluZ1Rhc2tDb3VudCcsXG4gICAgICAgICAgZGltZW5zaW9uc01hcDoge1xuICAgICAgICAgICAgQ2x1c3Rlck5hbWU6IGNsdXN0ZXJOYW1lLFxuICAgICAgICAgICAgU2VydmljZU5hbWU6IHNlcnZpY2VOYW1lLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnQXZlcmFnZScsXG4gICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgfSksXG4gICAgICAgIHRocmVzaG9sZDogMSxcbiAgICAgICAgY29tcGFyaXNvbk9wZXJhdG9yOiBjbG91ZHdhdGNoLkNvbXBhcmlzb25PcGVyYXRvci5MRVNTX1RIQU5fVEhSRVNIT0xELFxuICAgICAgICBldmFsdWF0aW9uUGVyaW9kczogMixcbiAgICAgICAgZGF0YXBvaW50c1RvQWxhcm06IDIsXG4gICAgICAgIHRyZWF0TWlzc2luZ0RhdGE6IGNsb3Vkd2F0Y2guVHJlYXRNaXNzaW5nRGF0YS5CUkVBQ0hJTkcsXG4gICAgICB9KTtcbiAgICAgIHRhc2tGYWlsdXJlQWxhcm0uYWRkQWxhcm1BY3Rpb24obmV3IGNsb3Vkd2F0Y2hfYWN0aW9ucy5TbnNBY3Rpb24odGhpcy5hbGFybVRvcGljKSk7XG5cbiAgICAgIC8vIEhpZ2ggQ1BVIEFsYXJtXG4gICAgICBjb25zdCBoaWdoQ3B1QWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCBgJHtzZXJ2aWNlTmFtZX1IaWdoQ3B1QWxhcm1gLCB7XG4gICAgICAgIGFsYXJtTmFtZTogYG1hbmRhcmluLWdhcmRlbi0ke3NlcnZpY2VOYW1lfS1oaWdoLWNwdWAsXG4gICAgICAgIGFsYXJtRGVzY3JpcHRpb246IGBBbGVydCB3aGVuICR7c2VydmljZU5hbWV9IENQVSBleGNlZWRzIDgwJWAsXG4gICAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvRUNTJyxcbiAgICAgICAgICBtZXRyaWNOYW1lOiAnQ1BVVXRpbGl6YXRpb24nLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIENsdXN0ZXJOYW1lOiBjbHVzdGVyTmFtZSxcbiAgICAgICAgICAgIFNlcnZpY2VOYW1lOiBzZXJ2aWNlTmFtZSxcbiAgICAgICAgICB9LFxuICAgICAgICAgIHN0YXRpc3RpYzogJ0F2ZXJhZ2UnLFxuICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgIH0pLFxuICAgICAgICB0aHJlc2hvbGQ6IDgwLFxuICAgICAgICBldmFsdWF0aW9uUGVyaW9kczogMyxcbiAgICAgICAgZGF0YXBvaW50c1RvQWxhcm06IDIsXG4gICAgICAgIHRyZWF0TWlzc2luZ0RhdGE6IGNsb3Vkd2F0Y2guVHJlYXRNaXNzaW5nRGF0YS5OT1RfQlJFQUNISU5HLFxuICAgICAgfSk7XG4gICAgICBoaWdoQ3B1QWxhcm0uYWRkQWxhcm1BY3Rpb24obmV3IGNsb3Vkd2F0Y2hfYWN0aW9ucy5TbnNBY3Rpb24odGhpcy5hbGFybVRvcGljKSk7XG4gICAgfSk7XG5cbiAgICAvLyBEeW5hbW9EQiBUaHJvdHRsaW5nIEFsYXJtc1xuICAgIGR5bmFtb1RhYmxlcy5mb3JFYWNoKHRhYmxlTmFtZSA9PiB7XG4gICAgICBjb25zdCB0aHJvdHRsZUFsYXJtID0gbmV3IGNsb3Vkd2F0Y2guQWxhcm0odGhpcywgYCR7dGFibGVOYW1lfVRocm90dGxlQWxhcm1gLCB7XG4gICAgICAgIGFsYXJtTmFtZTogYG1hbmRhcmluLWdhcmRlbi0ke3RhYmxlTmFtZS50b0xvd2VyQ2FzZSgpfS10aHJvdHRsZWAsXG4gICAgICAgIGFsYXJtRGVzY3JpcHRpb246IGBBbGVydCB3aGVuICR7dGFibGVOYW1lfSBleHBlcmllbmNlcyB0aHJvdHRsaW5nYCxcbiAgICAgICAgbWV0cmljOiBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9EeW5hbW9EQicsXG4gICAgICAgICAgbWV0cmljTmFtZTogJ1VzZXJFcnJvcnMnLFxuICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICAgIFRhYmxlTmFtZTogdGFibGVOYW1lLFxuICAgICAgICAgIH0sXG4gICAgICAgICAgc3RhdGlzdGljOiAnU3VtJyxcbiAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICB9KSxcbiAgICAgICAgdGhyZXNob2xkOiAxMCxcbiAgICAgICAgZXZhbHVhdGlvblBlcmlvZHM6IDIsXG4gICAgICAgIGRhdGFwb2ludHNUb0FsYXJtOiAxLFxuICAgICAgICB0cmVhdE1pc3NpbmdEYXRhOiBjbG91ZHdhdGNoLlRyZWF0TWlzc2luZ0RhdGEuTk9UX0JSRUFDSElORyxcbiAgICAgIH0pO1xuICAgICAgdGhyb3R0bGVBbGFybS5hZGRBbGFybUFjdGlvbihuZXcgY2xvdWR3YXRjaF9hY3Rpb25zLlNuc0FjdGlvbih0aGlzLmFsYXJtVG9waWMpKTtcbiAgICB9KTtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBMb2cgSW5zaWdodHMgUXVlcmllc1xuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICBjb25zdCBsb2dHcm91cCA9IGAvZWNzLyR7Y2x1c3Rlck5hbWV9YDtcblxuICAgIC8vIENyZWF0ZSBzYXZlZCBxdWVyaWVzXG4gICAgLy8gRXJyb3IgYW5hbHlzaXMgcXVlcnkgcmVtb3ZlZCAtIENsb3VkV2F0Y2ggSW5zaWdodHMgcXVlcmllcyBjYW4gYmUgY3JlYXRlZCBtYW51YWxseVxuXG4gICAgLy8gUGVyZm9ybWFuY2UgYm90dGxlbmVjayBxdWVyeSByZW1vdmVkIC0gQ2xvdWRXYXRjaCBJbnNpZ2h0cyBxdWVyaWVzIGNhbiBiZSBjcmVhdGVkIG1hbnVhbGx5XG5cbiAgICAvLyBVc2VyIGpvdXJuZXkgcXVlcnkgcmVtb3ZlZCAtIENsb3VkV2F0Y2ggSW5zaWdodHMgcXVlcmllcyBjYW4gYmUgY3JlYXRlZCBtYW51YWxseVxuXG4gICAgLy8gQ29zdCBvcHRpbWl6YXRpb24gcXVlcnkgcmVtb3ZlZCAtIENsb3VkV2F0Y2ggSW5zaWdodHMgcXVlcmllcyBjYW4gYmUgY3JlYXRlZCBtYW51YWxseVxuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIE91dHB1dHNcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0Rhc2hib2FyZFVSTCcsIHtcbiAgICAgIHZhbHVlOiBgaHR0cHM6Ly9jb25zb2xlLmF3cy5hbWF6b24uY29tL2Nsb3Vkd2F0Y2gvaG9tZT9yZWdpb249JHt0aGlzLnJlZ2lvbn0jZGFzaGJvYXJkczpuYW1lPSR7dGhpcy5kYXNoYm9hcmQuZGFzaGJvYXJkTmFtZX1gLFxuICAgICAgZGVzY3JpcHRpb246ICdDbG91ZFdhdGNoIERhc2hib2FyZCBVUkwnLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0FsYXJtVG9waWNBcm4nLCB7XG4gICAgICB2YWx1ZTogdGhpcy5hbGFybVRvcGljLnRvcGljQXJuLFxuICAgICAgZGVzY3JpcHRpb246ICdTTlMgVG9waWMgQVJOIGZvciBBbGFybXMnLFxuICAgICAgZXhwb3J0TmFtZTogYCR7dGhpcy5zdGFja05hbWV9LUFsYXJtVG9waWNBcm5gLFxuICAgIH0pO1xuXG4gICAgLy8gQWRkIHRhZ3NcbiAgICBjZGsuVGFncy5vZih0aGlzKS5hZGQoJ1B1cnBvc2UnLCAnTW9uaXRvcmluZycpO1xuICAgIGNkay5UYWdzLm9mKHRoaXMpLmFkZCgnRG9tYWluJywgZG9tYWluTmFtZSk7XG4gIH1cbn0iXX0=
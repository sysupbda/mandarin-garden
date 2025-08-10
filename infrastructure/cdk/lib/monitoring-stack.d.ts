import * as cdk from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as sns from 'aws-cdk-lib/aws-sns';
import { Construct } from 'constructs';
export interface MonitoringStackProps extends cdk.StackProps {
    clusterName: string;
    albName: string;
    notificationEmail?: string;
    domainName: string;
}
export declare class MandarinGardenMonitoringStack extends cdk.Stack {
    readonly dashboard: cloudwatch.Dashboard;
    readonly alarmTopic: sns.Topic;
    constructor(scope: Construct, id: string, props: MonitoringStackProps);
}

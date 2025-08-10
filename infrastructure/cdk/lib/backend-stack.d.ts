import * as cdk from 'aws-cdk-lib';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import { Construct } from 'constructs';
export interface BackendStackProps extends cdk.StackProps {
    domainName: string;
    certificate?: acm.ICertificate;
    hostedZone?: route53.IHostedZone;
    notificationEmail?: string;
}
export declare class MandarinGardenBackendStack extends cdk.Stack {
    readonly alb: elbv2.ApplicationLoadBalancer;
    readonly cluster: ecs.Cluster;
    readonly userPool: cognito.UserPool;
    constructor(scope: Construct, id: string, props: BackendStackProps);
}

import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import { Construct } from 'constructs';
export interface CloudFrontStackProps extends cdk.StackProps {
    domainName: string;
    certificate: acm.ICertificate;
    hostedZone: route53.IHostedZone;
}
export declare class MandarinGardenCloudFrontStack extends cdk.Stack {
    readonly distribution: cloudfront.Distribution;
    readonly webBucket: s3.Bucket;
    readonly landingBucket: s3.Bucket;
    constructor(scope: Construct, id: string, props: CloudFrontStackProps);
}

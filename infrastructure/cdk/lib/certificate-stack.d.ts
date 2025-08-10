import * as cdk from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import { Construct } from 'constructs';
export interface CertificateStackProps extends cdk.StackProps {
    domainName: string;
    /**
     * Whether to create the Route53 hosted zone.
     * Set to false if you already have a hosted zone for this domain.
     */
    createHostedZone?: boolean;
}
export declare class MandarinGardenCertificateStack extends cdk.Stack {
    readonly certificate: acm.Certificate;
    readonly hostedZone: route53.IHostedZone;
    readonly certificateArn: string;
    constructor(scope: Construct, id: string, props: CertificateStackProps);
}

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

export class MandarinGardenCertificateStack extends cdk.Stack {
  public readonly certificate: acm.Certificate;
  public readonly hostedZone: route53.IHostedZone;
  public readonly certificateArn: string;

  constructor(scope: Construct, id: string, props: CertificateStackProps) {
    super(scope, id, {
      ...props,
      // Certificate must be in us-east-1 for CloudFront
      env: {
        ...props.env,
        region: 'us-east-1'
      }
    });

    const { domainName, createHostedZone = false } = props;

    // ===========================================
    // Route53 Hosted Zone
    // ===========================================
    if (createHostedZone) {
      // Create a new hosted zone
      this.hostedZone = new route53.PublicHostedZone(this, 'HostedZone', {
        zoneName: domainName,
        comment: `Hosted zone for Taiwan Garden (${domainName})`,
      });

      // Output nameservers for domain configuration
      new cdk.CfnOutput(this, 'NameServers', {
        value: cdk.Fn.join(', ', this.hostedZone.hostedZoneNameServers || []),
        description: 'Nameservers to configure in your domain registrar',
      });

      new cdk.CfnOutput(this, 'HostedZoneId', {
        value: this.hostedZone.hostedZoneId,
        description: 'Route53 Hosted Zone ID',
        exportName: `${this.stackName}-HostedZoneId`,
      });
    } else {
      // Look up existing hosted zone
      this.hostedZone = route53.HostedZone.fromLookup(this, 'HostedZone', {
        domainName: domainName,
      });
    }

    // ===========================================
    // ACM Certificate with DNS Validation
    // ===========================================
    this.certificate = new acm.Certificate(this, 'Certificate', {
      domainName: domainName,
      subjectAlternativeNames: [
        `*.${domainName}`,  // Wildcard for all subdomains
        `www.${domainName}`, // Explicit www
        `api.${domainName}`, // API subdomain
        `nats.${domainName}`, // NATS subdomain
      ],
      validation: acm.CertificateValidation.fromDns(this.hostedZone),
      certificateName: `taiwan-garden-${domainName}`,
    });

    // The certificate ARN is needed by other stacks
    this.certificateArn = this.certificate.certificateArn;

    // ===========================================
    // Stack Outputs
    // ===========================================
    new cdk.CfnOutput(this, 'CertificateArn', {
      value: this.certificate.certificateArn,
      description: 'ACM Certificate ARN',
      exportName: `${this.stackName}-CertificateArn`,
    });

    new cdk.CfnOutput(this, 'DomainName', {
      value: domainName,
      description: 'Primary domain name',
      exportName: `${this.stackName}-DomainName`,
    });

    // Add tags
    cdk.Tags.of(this).add('Purpose', 'TLS Certificate');
    cdk.Tags.of(this).add('Domain', domainName);
  }
}
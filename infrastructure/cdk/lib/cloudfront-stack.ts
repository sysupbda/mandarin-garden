import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as cloudfront_origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as route53_targets from 'aws-cdk-lib/aws-route53-targets';
import { Construct } from 'constructs';

export interface CloudFrontStackProps extends cdk.StackProps {
  domainName: string;
  certificate: acm.ICertificate;
  hostedZone: route53.IHostedZone;
}

export class MandarinGardenCloudFrontStack extends cdk.Stack {
  public readonly distribution: cloudfront.Distribution;
  public readonly webBucket: s3.Bucket;
  public readonly landingBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: CloudFrontStackProps) {
    super(scope, id, props);

    const { domainName, certificate, hostedZone } = props;

    // ===========================================
    // S3 Buckets for Static Content
    // ===========================================
    
    // Main Web Application Bucket (React/Leptos WASM)
    this.webBucket = new s3.Bucket(this, 'WebAppBucket', {
      bucketName: `taiwan-garden-web-${this.account}`,
      websiteIndexDocument: 'index.html',
      websiteErrorDocument: 'error.html',
      publicReadAccess: false, // CloudFront OAI will handle access
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      versioned: true,
      lifecycleRules: [{
        id: 'delete-old-versions',
        noncurrentVersionExpiration: cdk.Duration.days(30),
      }],
      cors: [{
        allowedHeaders: ['*'],
        allowedMethods: [
          s3.HttpMethods.GET,
          s3.HttpMethods.HEAD,
        ],
        allowedOrigins: [
          `https://${domainName}`,
          `https://www.${domainName}`,
          `https://api.${domainName}`,
        ],
        maxAge: 3600,
      }],
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // Landing Page Bucket
    this.landingBucket = new s3.Bucket(this, 'LandingPageBucket', {
      bucketName: `taiwan-garden-landing-${this.account}`,
      websiteIndexDocument: 'index.html',
      publicReadAccess: false,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // ===========================================
    // CloudFront Origin Access Identity (OAI)
    // ===========================================
    const oai = new cloudfront.OriginAccessIdentity(this, 'OAI', {
      comment: `OAI for ${domainName}`,
    });

    // Grant read permissions to OAI
    this.webBucket.addToResourcePolicy(new iam.PolicyStatement({
      actions: ['s3:GetObject'],
      resources: [this.webBucket.arnForObjects('*')],
      principals: [new iam.CanonicalUserPrincipal(
        oai.cloudFrontOriginAccessIdentityS3CanonicalUserId
      )],
    }));

    this.landingBucket.addToResourcePolicy(new iam.PolicyStatement({
      actions: ['s3:GetObject'],
      resources: [this.landingBucket.arnForObjects('*')],
      principals: [new iam.CanonicalUserPrincipal(
        oai.cloudFrontOriginAccessIdentityS3CanonicalUserId
      )],
    }));

    // ===========================================
    // CloudFront Response Headers Policy
    // ===========================================
    const responseHeadersPolicy = new cloudfront.ResponseHeadersPolicy(this, 'SecurityHeaders', {
      responseHeadersPolicyName: 'taiwan-garden-security-headers',
      comment: 'Security headers for Taiwan Garden app',
      securityHeadersBehavior: {
        contentTypeOptions: { override: true },
        frameOptions: { 
          frameOption: cloudfront.HeadersFrameOption.DENY,
          override: true,
        },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
        strictTransportSecurity: {
          accessControlMaxAge: cdk.Duration.days(365),
          includeSubdomains: true,
          preload: true,
          override: true,
        },
        xssProtection: {
          protection: true,
          modeBlock: true,
          override: true,
        },
      },
      customHeadersBehavior: {
        customHeaders: [
          {
            header: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
            override: false,
          },
          {
            header: 'Permissions-Policy',
            value: 'camera=(self), microphone=(self), geolocation=(self)',
            override: true,
          },
        ],
      },
    });

    // ===========================================
    // CloudFront Distribution
    // ===========================================
    this.distribution = new cloudfront.Distribution(this, 'WebDistribution', {
      domainNames: [domainName, `www.${domainName}`],
      certificate,
      defaultRootObject: 'index.html',
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      enableIpv6: true,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100, // Use only North America and Europe edge locations for cost optimization
      
      // Default behavior for main web app
      defaultBehavior: {
        origin: new cloudfront_origins.S3Origin(this.webBucket, {
          originAccessIdentity: oai,
        }),
        compress: true,
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
        cachedMethods: cloudfront.CachedMethods.CACHE_GET_HEAD_OPTIONS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        originRequestPolicy: cloudfront.OriginRequestPolicy.CORS_S3_ORIGIN,
        responseHeadersPolicy,
      },

      // Additional behaviors
      additionalBehaviors: {
        // Landing page pattern
        '/landing/*': {
          origin: new cloudfront_origins.S3Origin(this.landingBucket, {
            originAccessIdentity: oai,
          }),
          compress: true,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          responseHeadersPolicy,
        },
        
        // API proxy (optional - can also be accessed directly via api.taiwangardenapp.com)
        '/api/*': {
          origin: new cloudfront_origins.HttpOrigin(`api.${domainName}`, {
            protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
          }),
          compress: true,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER,
        },

        // WASM assets with longer cache
        '/wasm/*': {
          origin: new cloudfront_origins.S3Origin(this.webBucket, {
            originAccessIdentity: oai,
          }),
          compress: true,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: new cloudfront.CachePolicy(this, 'WasmCachePolicy', {
            cachePolicyName: 'taiwan-garden-wasm-cache',
            defaultTtl: cdk.Duration.days(365),
            maxTtl: cdk.Duration.days(365),
            minTtl: cdk.Duration.days(365),
            enableAcceptEncodingGzip: true,
            enableAcceptEncodingBrotli: true,
          }),
          responseHeadersPolicy,
        },
        
        // Static assets with longer cache
        '/static/*': {
          origin: new cloudfront_origins.S3Origin(this.webBucket, {
            originAccessIdentity: oai,
          }),
          compress: true,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          responseHeadersPolicy,
        },
      },

      // Custom error responses for SPA routing
      errorResponses: [
        {
          httpStatus: 403,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
          ttl: cdk.Duration.minutes(5),
        },
        {
          httpStatus: 404,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
          ttl: cdk.Duration.minutes(5),
        },
      ],

      // Logging
      enableLogging: true,
      logBucket: new s3.Bucket(this, 'LogsBucket', {
        bucketName: `taiwan-garden-cf-logs-${this.account}`,
        lifecycleRules: [{
          id: 'delete-old-logs',
          expiration: cdk.Duration.days(90),
        }],
        encryption: s3.BucketEncryption.S3_MANAGED,
        blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
        autoDeleteObjects: true,
      }),
      logFilePrefix: 'cloudfront/',

      // Web Application Firewall (optional - add for DDoS protection)
      // webAclId: 'arn:aws:wafv2:us-east-1:...',
      
      comment: `CloudFront distribution for Taiwan Garden (${domainName})`,
    });

    // ===========================================
    // Route53 DNS Records
    // ===========================================
    
    // Apex domain (taiwangardenapp.com)
    new route53.ARecord(this, 'ApexDomainRecord', {
      recordName: domainName,
      zone: hostedZone,
      target: route53.RecordTarget.fromAlias(
        new route53_targets.CloudFrontTarget(this.distribution)
      ),
    });

    // WWW subdomain
    new route53.ARecord(this, 'WwwDomainRecord', {
      recordName: `www.${domainName}`,
      zone: hostedZone,
      target: route53.RecordTarget.fromAlias(
        new route53_targets.CloudFrontTarget(this.distribution)
      ),
    });

    // IPv6 support
    new route53.AaaaRecord(this, 'ApexDomainAAAARecord', {
      recordName: domainName,
      zone: hostedZone,
      target: route53.RecordTarget.fromAlias(
        new route53_targets.CloudFrontTarget(this.distribution)
      ),
    });

    new route53.AaaaRecord(this, 'WwwDomainAAAARecord', {
      recordName: `www.${domainName}`,
      zone: hostedZone,
      target: route53.RecordTarget.fromAlias(
        new route53_targets.CloudFrontTarget(this.distribution)
      ),
    });

    // ===========================================
    // Initial Deployment (Optional)
    // ===========================================
    
    // Deploy landing page - commented out until landing page is created
    // new s3deploy.BucketDeployment(this, 'DeployLandingPage', {
    //   sources: [s3deploy.Source.asset('../../web/landing')],
    //   destinationBucket: this.landingBucket,
    //   destinationKeyPrefix: 'landing',
    //   distribution: this.distribution,
    //   distributionPaths: ['/landing/*'],
    // });

    // Note: Main web app deployment should be handled by CI/CD pipeline
    
    // ===========================================
    // Outputs
    // ===========================================
    
    new cdk.CfnOutput(this, 'DistributionId', {
      value: this.distribution.distributionId,
      description: 'CloudFront Distribution ID',
      exportName: `${this.stackName}-DistributionId`,
    });

    new cdk.CfnOutput(this, 'DistributionDomainName', {
      value: this.distribution.distributionDomainName,
      description: 'CloudFront Distribution Domain Name',
      exportName: `${this.stackName}-DistributionDomainName`,
    });

    new cdk.CfnOutput(this, 'WebBucketName', {
      value: this.webBucket.bucketName,
      description: 'S3 Bucket for Web Application',
      exportName: `${this.stackName}-WebBucketName`,
    });

    new cdk.CfnOutput(this, 'LandingBucketName', {
      value: this.landingBucket.bucketName,
      description: 'S3 Bucket for Landing Page',
      exportName: `${this.stackName}-LandingBucketName`,
    });

    new cdk.CfnOutput(this, 'WebsiteURL', {
      value: `https://${domainName}`,
      description: 'Website URL',
    });

    // Add tags
    cdk.Tags.of(this).add('Purpose', 'Web Content Delivery');
    cdk.Tags.of(this).add('Service', 'CloudFront');
  }
}
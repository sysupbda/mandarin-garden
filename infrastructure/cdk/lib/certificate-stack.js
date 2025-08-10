"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MandarinGardenCertificateStack = void 0;
const cdk = require("aws-cdk-lib");
const acm = require("aws-cdk-lib/aws-certificatemanager");
const route53 = require("aws-cdk-lib/aws-route53");
class MandarinGardenCertificateStack extends cdk.Stack {
    constructor(scope, id, props) {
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
        }
        else {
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
                `*.${domainName}`, // Wildcard for all subdomains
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
exports.MandarinGardenCertificateStack = MandarinGardenCertificateStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2VydGlmaWNhdGUtc3RhY2suanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJjZXJ0aWZpY2F0ZS1zdGFjay50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7QUFBQSxtQ0FBbUM7QUFDbkMsMERBQTBEO0FBQzFELG1EQUFtRDtBQVluRCxNQUFhLDhCQUErQixTQUFRLEdBQUcsQ0FBQyxLQUFLO0lBSzNELFlBQVksS0FBZ0IsRUFBRSxFQUFVLEVBQUUsS0FBNEI7UUFDcEUsS0FBSyxDQUFDLEtBQUssRUFBRSxFQUFFLEVBQUU7WUFDZixHQUFHLEtBQUs7WUFDUixrREFBa0Q7WUFDbEQsR0FBRyxFQUFFO2dCQUNILEdBQUcsS0FBSyxDQUFDLEdBQUc7Z0JBQ1osTUFBTSxFQUFFLFdBQVc7YUFDcEI7U0FDRixDQUFDLENBQUM7UUFFSCxNQUFNLEVBQUUsVUFBVSxFQUFFLGdCQUFnQixHQUFHLEtBQUssRUFBRSxHQUFHLEtBQUssQ0FBQztRQUV2RCw4Q0FBOEM7UUFDOUMsc0JBQXNCO1FBQ3RCLDhDQUE4QztRQUM5QyxJQUFJLGdCQUFnQixFQUFFLENBQUM7WUFDckIsMkJBQTJCO1lBQzNCLElBQUksQ0FBQyxVQUFVLEdBQUcsSUFBSSxPQUFPLENBQUMsZ0JBQWdCLENBQUMsSUFBSSxFQUFFLFlBQVksRUFBRTtnQkFDakUsUUFBUSxFQUFFLFVBQVU7Z0JBQ3BCLE9BQU8sRUFBRSxrQ0FBa0MsVUFBVSxHQUFHO2FBQ3pELENBQUMsQ0FBQztZQUVILDhDQUE4QztZQUM5QyxJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLGFBQWEsRUFBRTtnQkFDckMsS0FBSyxFQUFFLEdBQUcsQ0FBQyxFQUFFLENBQUMsSUFBSSxDQUFDLElBQUksRUFBRSxJQUFJLENBQUMsVUFBVSxDQUFDLHFCQUFxQixJQUFJLEVBQUUsQ0FBQztnQkFDckUsV0FBVyxFQUFFLG1EQUFtRDthQUNqRSxDQUFDLENBQUM7WUFFSCxJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLGNBQWMsRUFBRTtnQkFDdEMsS0FBSyxFQUFFLElBQUksQ0FBQyxVQUFVLENBQUMsWUFBWTtnQkFDbkMsV0FBVyxFQUFFLHdCQUF3QjtnQkFDckMsVUFBVSxFQUFFLEdBQUcsSUFBSSxDQUFDLFNBQVMsZUFBZTthQUM3QyxDQUFDLENBQUM7UUFDTCxDQUFDO2FBQU0sQ0FBQztZQUNOLCtCQUErQjtZQUMvQixJQUFJLENBQUMsVUFBVSxHQUFHLE9BQU8sQ0FBQyxVQUFVLENBQUMsVUFBVSxDQUFDLElBQUksRUFBRSxZQUFZLEVBQUU7Z0JBQ2xFLFVBQVUsRUFBRSxVQUFVO2FBQ3ZCLENBQUMsQ0FBQztRQUNMLENBQUM7UUFFRCw4Q0FBOEM7UUFDOUMsc0NBQXNDO1FBQ3RDLDhDQUE4QztRQUM5QyxJQUFJLENBQUMsV0FBVyxHQUFHLElBQUksR0FBRyxDQUFDLFdBQVcsQ0FBQyxJQUFJLEVBQUUsYUFBYSxFQUFFO1lBQzFELFVBQVUsRUFBRSxVQUFVO1lBQ3RCLHVCQUF1QixFQUFFO2dCQUN2QixLQUFLLFVBQVUsRUFBRSxFQUFHLDhCQUE4QjtnQkFDbEQsT0FBTyxVQUFVLEVBQUUsRUFBRSxlQUFlO2dCQUNwQyxPQUFPLFVBQVUsRUFBRSxFQUFFLGdCQUFnQjtnQkFDckMsUUFBUSxVQUFVLEVBQUUsRUFBRSxpQkFBaUI7YUFDeEM7WUFDRCxVQUFVLEVBQUUsR0FBRyxDQUFDLHFCQUFxQixDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsVUFBVSxDQUFDO1lBQzlELGVBQWUsRUFBRSxpQkFBaUIsVUFBVSxFQUFFO1NBQy9DLENBQUMsQ0FBQztRQUVILGdEQUFnRDtRQUNoRCxJQUFJLENBQUMsY0FBYyxHQUFHLElBQUksQ0FBQyxXQUFXLENBQUMsY0FBYyxDQUFDO1FBRXRELDhDQUE4QztRQUM5QyxnQkFBZ0I7UUFDaEIsOENBQThDO1FBQzlDLElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsZ0JBQWdCLEVBQUU7WUFDeEMsS0FBSyxFQUFFLElBQUksQ0FBQyxXQUFXLENBQUMsY0FBYztZQUN0QyxXQUFXLEVBQUUscUJBQXFCO1lBQ2xDLFVBQVUsRUFBRSxHQUFHLElBQUksQ0FBQyxTQUFTLGlCQUFpQjtTQUMvQyxDQUFDLENBQUM7UUFFSCxJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLFlBQVksRUFBRTtZQUNwQyxLQUFLLEVBQUUsVUFBVTtZQUNqQixXQUFXLEVBQUUscUJBQXFCO1lBQ2xDLFVBQVUsRUFBRSxHQUFHLElBQUksQ0FBQyxTQUFTLGFBQWE7U0FDM0MsQ0FBQyxDQUFDO1FBRUgsV0FBVztRQUNYLEdBQUcsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDLElBQUksQ0FBQyxDQUFDLEdBQUcsQ0FBQyxTQUFTLEVBQUUsaUJBQWlCLENBQUMsQ0FBQztRQUNwRCxHQUFHLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQyxJQUFJLENBQUMsQ0FBQyxHQUFHLENBQUMsUUFBUSxFQUFFLFVBQVUsQ0FBQyxDQUFDO0lBQzlDLENBQUM7Q0FDRjtBQWxGRCx3RUFrRkMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgKiBhcyBjZGsgZnJvbSAnYXdzLWNkay1saWInO1xuaW1wb3J0ICogYXMgYWNtIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jZXJ0aWZpY2F0ZW1hbmFnZXInO1xuaW1wb3J0ICogYXMgcm91dGU1MyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtcm91dGU1Myc7XG5pbXBvcnQgeyBDb25zdHJ1Y3QgfSBmcm9tICdjb25zdHJ1Y3RzJztcblxuZXhwb3J0IGludGVyZmFjZSBDZXJ0aWZpY2F0ZVN0YWNrUHJvcHMgZXh0ZW5kcyBjZGsuU3RhY2tQcm9wcyB7XG4gIGRvbWFpbk5hbWU6IHN0cmluZztcbiAgLyoqXG4gICAqIFdoZXRoZXIgdG8gY3JlYXRlIHRoZSBSb3V0ZTUzIGhvc3RlZCB6b25lLlxuICAgKiBTZXQgdG8gZmFsc2UgaWYgeW91IGFscmVhZHkgaGF2ZSBhIGhvc3RlZCB6b25lIGZvciB0aGlzIGRvbWFpbi5cbiAgICovXG4gIGNyZWF0ZUhvc3RlZFpvbmU/OiBib29sZWFuO1xufVxuXG5leHBvcnQgY2xhc3MgTWFuZGFyaW5HYXJkZW5DZXJ0aWZpY2F0ZVN0YWNrIGV4dGVuZHMgY2RrLlN0YWNrIHtcbiAgcHVibGljIHJlYWRvbmx5IGNlcnRpZmljYXRlOiBhY20uQ2VydGlmaWNhdGU7XG4gIHB1YmxpYyByZWFkb25seSBob3N0ZWRab25lOiByb3V0ZTUzLklIb3N0ZWRab25lO1xuICBwdWJsaWMgcmVhZG9ubHkgY2VydGlmaWNhdGVBcm46IHN0cmluZztcblxuICBjb25zdHJ1Y3RvcihzY29wZTogQ29uc3RydWN0LCBpZDogc3RyaW5nLCBwcm9wczogQ2VydGlmaWNhdGVTdGFja1Byb3BzKSB7XG4gICAgc3VwZXIoc2NvcGUsIGlkLCB7XG4gICAgICAuLi5wcm9wcyxcbiAgICAgIC8vIENlcnRpZmljYXRlIG11c3QgYmUgaW4gdXMtZWFzdC0xIGZvciBDbG91ZEZyb250XG4gICAgICBlbnY6IHtcbiAgICAgICAgLi4ucHJvcHMuZW52LFxuICAgICAgICByZWdpb246ICd1cy1lYXN0LTEnXG4gICAgICB9XG4gICAgfSk7XG5cbiAgICBjb25zdCB7IGRvbWFpbk5hbWUsIGNyZWF0ZUhvc3RlZFpvbmUgPSBmYWxzZSB9ID0gcHJvcHM7XG5cbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgLy8gUm91dGU1MyBIb3N0ZWQgWm9uZVxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICBpZiAoY3JlYXRlSG9zdGVkWm9uZSkge1xuICAgICAgLy8gQ3JlYXRlIGEgbmV3IGhvc3RlZCB6b25lXG4gICAgICB0aGlzLmhvc3RlZFpvbmUgPSBuZXcgcm91dGU1My5QdWJsaWNIb3N0ZWRab25lKHRoaXMsICdIb3N0ZWRab25lJywge1xuICAgICAgICB6b25lTmFtZTogZG9tYWluTmFtZSxcbiAgICAgICAgY29tbWVudDogYEhvc3RlZCB6b25lIGZvciBUYWl3YW4gR2FyZGVuICgke2RvbWFpbk5hbWV9KWAsXG4gICAgICB9KTtcblxuICAgICAgLy8gT3V0cHV0IG5hbWVzZXJ2ZXJzIGZvciBkb21haW4gY29uZmlndXJhdGlvblxuICAgICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ05hbWVTZXJ2ZXJzJywge1xuICAgICAgICB2YWx1ZTogY2RrLkZuLmpvaW4oJywgJywgdGhpcy5ob3N0ZWRab25lLmhvc3RlZFpvbmVOYW1lU2VydmVycyB8fCBbXSksXG4gICAgICAgIGRlc2NyaXB0aW9uOiAnTmFtZXNlcnZlcnMgdG8gY29uZmlndXJlIGluIHlvdXIgZG9tYWluIHJlZ2lzdHJhcicsXG4gICAgICB9KTtcblxuICAgICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0hvc3RlZFpvbmVJZCcsIHtcbiAgICAgICAgdmFsdWU6IHRoaXMuaG9zdGVkWm9uZS5ob3N0ZWRab25lSWQsXG4gICAgICAgIGRlc2NyaXB0aW9uOiAnUm91dGU1MyBIb3N0ZWQgWm9uZSBJRCcsXG4gICAgICAgIGV4cG9ydE5hbWU6IGAke3RoaXMuc3RhY2tOYW1lfS1Ib3N0ZWRab25lSWRgLFxuICAgICAgfSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIExvb2sgdXAgZXhpc3RpbmcgaG9zdGVkIHpvbmVcbiAgICAgIHRoaXMuaG9zdGVkWm9uZSA9IHJvdXRlNTMuSG9zdGVkWm9uZS5mcm9tTG9va3VwKHRoaXMsICdIb3N0ZWRab25lJywge1xuICAgICAgICBkb21haW5OYW1lOiBkb21haW5OYW1lLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIEFDTSBDZXJ0aWZpY2F0ZSB3aXRoIEROUyBWYWxpZGF0aW9uXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIHRoaXMuY2VydGlmaWNhdGUgPSBuZXcgYWNtLkNlcnRpZmljYXRlKHRoaXMsICdDZXJ0aWZpY2F0ZScsIHtcbiAgICAgIGRvbWFpbk5hbWU6IGRvbWFpbk5hbWUsXG4gICAgICBzdWJqZWN0QWx0ZXJuYXRpdmVOYW1lczogW1xuICAgICAgICBgKi4ke2RvbWFpbk5hbWV9YCwgIC8vIFdpbGRjYXJkIGZvciBhbGwgc3ViZG9tYWluc1xuICAgICAgICBgd3d3LiR7ZG9tYWluTmFtZX1gLCAvLyBFeHBsaWNpdCB3d3dcbiAgICAgICAgYGFwaS4ke2RvbWFpbk5hbWV9YCwgLy8gQVBJIHN1YmRvbWFpblxuICAgICAgICBgbmF0cy4ke2RvbWFpbk5hbWV9YCwgLy8gTkFUUyBzdWJkb21haW5cbiAgICAgIF0sXG4gICAgICB2YWxpZGF0aW9uOiBhY20uQ2VydGlmaWNhdGVWYWxpZGF0aW9uLmZyb21EbnModGhpcy5ob3N0ZWRab25lKSxcbiAgICAgIGNlcnRpZmljYXRlTmFtZTogYHRhaXdhbi1nYXJkZW4tJHtkb21haW5OYW1lfWAsXG4gICAgfSk7XG5cbiAgICAvLyBUaGUgY2VydGlmaWNhdGUgQVJOIGlzIG5lZWRlZCBieSBvdGhlciBzdGFja3NcbiAgICB0aGlzLmNlcnRpZmljYXRlQXJuID0gdGhpcy5jZXJ0aWZpY2F0ZS5jZXJ0aWZpY2F0ZUFybjtcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBTdGFjayBPdXRwdXRzXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdDZXJ0aWZpY2F0ZUFybicsIHtcbiAgICAgIHZhbHVlOiB0aGlzLmNlcnRpZmljYXRlLmNlcnRpZmljYXRlQXJuLFxuICAgICAgZGVzY3JpcHRpb246ICdBQ00gQ2VydGlmaWNhdGUgQVJOJyxcbiAgICAgIGV4cG9ydE5hbWU6IGAke3RoaXMuc3RhY2tOYW1lfS1DZXJ0aWZpY2F0ZUFybmAsXG4gICAgfSk7XG5cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnRG9tYWluTmFtZScsIHtcbiAgICAgIHZhbHVlOiBkb21haW5OYW1lLFxuICAgICAgZGVzY3JpcHRpb246ICdQcmltYXJ5IGRvbWFpbiBuYW1lJyxcbiAgICAgIGV4cG9ydE5hbWU6IGAke3RoaXMuc3RhY2tOYW1lfS1Eb21haW5OYW1lYCxcbiAgICB9KTtcblxuICAgIC8vIEFkZCB0YWdzXG4gICAgY2RrLlRhZ3Mub2YodGhpcykuYWRkKCdQdXJwb3NlJywgJ1RMUyBDZXJ0aWZpY2F0ZScpO1xuICAgIGNkay5UYWdzLm9mKHRoaXMpLmFkZCgnRG9tYWluJywgZG9tYWluTmFtZSk7XG4gIH1cbn0iXX0=
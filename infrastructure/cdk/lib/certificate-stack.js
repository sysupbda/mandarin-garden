"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaiwanGardenCertificateStack = void 0;
const cdk = require("aws-cdk-lib");
const acm = require("aws-cdk-lib/aws-certificatemanager");
const route53 = require("aws-cdk-lib/aws-route53");
class TaiwanGardenCertificateStack extends cdk.Stack {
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
exports.TaiwanGardenCertificateStack = TaiwanGardenCertificateStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2VydGlmaWNhdGUtc3RhY2suanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJjZXJ0aWZpY2F0ZS1zdGFjay50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7QUFBQSxtQ0FBbUM7QUFDbkMsMERBQTBEO0FBQzFELG1EQUFtRDtBQVluRCxNQUFhLDRCQUE2QixTQUFRLEdBQUcsQ0FBQyxLQUFLO0lBS3pELFlBQVksS0FBZ0IsRUFBRSxFQUFVLEVBQUUsS0FBNEI7UUFDcEUsS0FBSyxDQUFDLEtBQUssRUFBRSxFQUFFLEVBQUU7WUFDZixHQUFHLEtBQUs7WUFDUixrREFBa0Q7WUFDbEQsR0FBRyxFQUFFO2dCQUNILEdBQUcsS0FBSyxDQUFDLEdBQUc7Z0JBQ1osTUFBTSxFQUFFLFdBQVc7YUFDcEI7U0FDRixDQUFDLENBQUM7UUFFSCxNQUFNLEVBQUUsVUFBVSxFQUFFLGdCQUFnQixHQUFHLEtBQUssRUFBRSxHQUFHLEtBQUssQ0FBQztRQUV2RCw4Q0FBOEM7UUFDOUMsc0JBQXNCO1FBQ3RCLDhDQUE4QztRQUM5QyxJQUFJLGdCQUFnQixFQUFFLENBQUM7WUFDckIsMkJBQTJCO1lBQzNCLElBQUksQ0FBQyxVQUFVLEdBQUcsSUFBSSxPQUFPLENBQUMsZ0JBQWdCLENBQUMsSUFBSSxFQUFFLFlBQVksRUFBRTtnQkFDakUsUUFBUSxFQUFFLFVBQVU7Z0JBQ3BCLE9BQU8sRUFBRSxrQ0FBa0MsVUFBVSxHQUFHO2FBQ3pELENBQUMsQ0FBQztZQUVILDhDQUE4QztZQUM5QyxJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLGFBQWEsRUFBRTtnQkFDckMsS0FBSyxFQUFFLEdBQUcsQ0FBQyxFQUFFLENBQUMsSUFBSSxDQUFDLElBQUksRUFBRSxJQUFJLENBQUMsVUFBVSxDQUFDLHFCQUFxQixJQUFJLEVBQUUsQ0FBQztnQkFDckUsV0FBVyxFQUFFLG1EQUFtRDthQUNqRSxDQUFDLENBQUM7WUFFSCxJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLGNBQWMsRUFBRTtnQkFDdEMsS0FBSyxFQUFFLElBQUksQ0FBQyxVQUFVLENBQUMsWUFBWTtnQkFDbkMsV0FBVyxFQUFFLHdCQUF3QjtnQkFDckMsVUFBVSxFQUFFLEdBQUcsSUFBSSxDQUFDLFNBQVMsZUFBZTthQUM3QyxDQUFDLENBQUM7UUFDTCxDQUFDO2FBQU0sQ0FBQztZQUNOLCtCQUErQjtZQUMvQixJQUFJLENBQUMsVUFBVSxHQUFHLE9BQU8sQ0FBQyxVQUFVLENBQUMsVUFBVSxDQUFDLElBQUksRUFBRSxZQUFZLEVBQUU7Z0JBQ2xFLFVBQVUsRUFBRSxVQUFVO2FBQ3ZCLENBQUMsQ0FBQztRQUNMLENBQUM7UUFFRCw4Q0FBOEM7UUFDOUMsc0NBQXNDO1FBQ3RDLDhDQUE4QztRQUM5QyxJQUFJLENBQUMsV0FBVyxHQUFHLElBQUksR0FBRyxDQUFDLFdBQVcsQ0FBQyxJQUFJLEVBQUUsYUFBYSxFQUFFO1lBQzFELFVBQVUsRUFBRSxVQUFVO1lBQ3RCLHVCQUF1QixFQUFFO2dCQUN2QixLQUFLLFVBQVUsRUFBRSxFQUFHLDhCQUE4QjtnQkFDbEQsT0FBTyxVQUFVLEVBQUUsRUFBRSxlQUFlO2dCQUNwQyxPQUFPLFVBQVUsRUFBRSxFQUFFLGdCQUFnQjtnQkFDckMsUUFBUSxVQUFVLEVBQUUsRUFBRSxpQkFBaUI7YUFDeEM7WUFDRCxVQUFVLEVBQUUsR0FBRyxDQUFDLHFCQUFxQixDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsVUFBVSxDQUFDO1lBQzlELGVBQWUsRUFBRSxpQkFBaUIsVUFBVSxFQUFFO1NBQy9DLENBQUMsQ0FBQztRQUVILGdEQUFnRDtRQUNoRCxJQUFJLENBQUMsY0FBYyxHQUFHLElBQUksQ0FBQyxXQUFXLENBQUMsY0FBYyxDQUFDO1FBRXRELDhDQUE4QztRQUM5QyxnQkFBZ0I7UUFDaEIsOENBQThDO1FBQzlDLElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsZ0JBQWdCLEVBQUU7WUFDeEMsS0FBSyxFQUFFLElBQUksQ0FBQyxXQUFXLENBQUMsY0FBYztZQUN0QyxXQUFXLEVBQUUscUJBQXFCO1lBQ2xDLFVBQVUsRUFBRSxHQUFHLElBQUksQ0FBQyxTQUFTLGlCQUFpQjtTQUMvQyxDQUFDLENBQUM7UUFFSCxJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLFlBQVksRUFBRTtZQUNwQyxLQUFLLEVBQUUsVUFBVTtZQUNqQixXQUFXLEVBQUUscUJBQXFCO1lBQ2xDLFVBQVUsRUFBRSxHQUFHLElBQUksQ0FBQyxTQUFTLGFBQWE7U0FDM0MsQ0FBQyxDQUFDO1FBRUgsV0FBVztRQUNYLEdBQUcsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDLElBQUksQ0FBQyxDQUFDLEdBQUcsQ0FBQyxTQUFTLEVBQUUsaUJBQWlCLENBQUMsQ0FBQztRQUNwRCxHQUFHLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQyxJQUFJLENBQUMsQ0FBQyxHQUFHLENBQUMsUUFBUSxFQUFFLFVBQVUsQ0FBQyxDQUFDO0lBQzlDLENBQUM7Q0FDRjtBQWxGRCxvRUFrRkMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgKiBhcyBjZGsgZnJvbSAnYXdzLWNkay1saWInO1xuaW1wb3J0ICogYXMgYWNtIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jZXJ0aWZpY2F0ZW1hbmFnZXInO1xuaW1wb3J0ICogYXMgcm91dGU1MyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtcm91dGU1Myc7XG5pbXBvcnQgeyBDb25zdHJ1Y3QgfSBmcm9tICdjb25zdHJ1Y3RzJztcblxuZXhwb3J0IGludGVyZmFjZSBDZXJ0aWZpY2F0ZVN0YWNrUHJvcHMgZXh0ZW5kcyBjZGsuU3RhY2tQcm9wcyB7XG4gIGRvbWFpbk5hbWU6IHN0cmluZztcbiAgLyoqXG4gICAqIFdoZXRoZXIgdG8gY3JlYXRlIHRoZSBSb3V0ZTUzIGhvc3RlZCB6b25lLlxuICAgKiBTZXQgdG8gZmFsc2UgaWYgeW91IGFscmVhZHkgaGF2ZSBhIGhvc3RlZCB6b25lIGZvciB0aGlzIGRvbWFpbi5cbiAgICovXG4gIGNyZWF0ZUhvc3RlZFpvbmU/OiBib29sZWFuO1xufVxuXG5leHBvcnQgY2xhc3MgVGFpd2FuR2FyZGVuQ2VydGlmaWNhdGVTdGFjayBleHRlbmRzIGNkay5TdGFjayB7XG4gIHB1YmxpYyByZWFkb25seSBjZXJ0aWZpY2F0ZTogYWNtLkNlcnRpZmljYXRlO1xuICBwdWJsaWMgcmVhZG9ubHkgaG9zdGVkWm9uZTogcm91dGU1My5JSG9zdGVkWm9uZTtcbiAgcHVibGljIHJlYWRvbmx5IGNlcnRpZmljYXRlQXJuOiBzdHJpbmc7XG5cbiAgY29uc3RydWN0b3Ioc2NvcGU6IENvbnN0cnVjdCwgaWQ6IHN0cmluZywgcHJvcHM6IENlcnRpZmljYXRlU3RhY2tQcm9wcykge1xuICAgIHN1cGVyKHNjb3BlLCBpZCwge1xuICAgICAgLi4ucHJvcHMsXG4gICAgICAvLyBDZXJ0aWZpY2F0ZSBtdXN0IGJlIGluIHVzLWVhc3QtMSBmb3IgQ2xvdWRGcm9udFxuICAgICAgZW52OiB7XG4gICAgICAgIC4uLnByb3BzLmVudixcbiAgICAgICAgcmVnaW9uOiAndXMtZWFzdC0xJ1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgY29uc3QgeyBkb21haW5OYW1lLCBjcmVhdGVIb3N0ZWRab25lID0gZmFsc2UgfSA9IHByb3BzO1xuXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIFJvdXRlNTMgSG9zdGVkIFpvbmVcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgaWYgKGNyZWF0ZUhvc3RlZFpvbmUpIHtcbiAgICAgIC8vIENyZWF0ZSBhIG5ldyBob3N0ZWQgem9uZVxuICAgICAgdGhpcy5ob3N0ZWRab25lID0gbmV3IHJvdXRlNTMuUHVibGljSG9zdGVkWm9uZSh0aGlzLCAnSG9zdGVkWm9uZScsIHtcbiAgICAgICAgem9uZU5hbWU6IGRvbWFpbk5hbWUsXG4gICAgICAgIGNvbW1lbnQ6IGBIb3N0ZWQgem9uZSBmb3IgVGFpd2FuIEdhcmRlbiAoJHtkb21haW5OYW1lfSlgLFxuICAgICAgfSk7XG5cbiAgICAgIC8vIE91dHB1dCBuYW1lc2VydmVycyBmb3IgZG9tYWluIGNvbmZpZ3VyYXRpb25cbiAgICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdOYW1lU2VydmVycycsIHtcbiAgICAgICAgdmFsdWU6IGNkay5Gbi5qb2luKCcsICcsIHRoaXMuaG9zdGVkWm9uZS5ob3N0ZWRab25lTmFtZVNlcnZlcnMgfHwgW10pLFxuICAgICAgICBkZXNjcmlwdGlvbjogJ05hbWVzZXJ2ZXJzIHRvIGNvbmZpZ3VyZSBpbiB5b3VyIGRvbWFpbiByZWdpc3RyYXInLFxuICAgICAgfSk7XG5cbiAgICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdIb3N0ZWRab25lSWQnLCB7XG4gICAgICAgIHZhbHVlOiB0aGlzLmhvc3RlZFpvbmUuaG9zdGVkWm9uZUlkLFxuICAgICAgICBkZXNjcmlwdGlvbjogJ1JvdXRlNTMgSG9zdGVkIFpvbmUgSUQnLFxuICAgICAgICBleHBvcnROYW1lOiBgJHt0aGlzLnN0YWNrTmFtZX0tSG9zdGVkWm9uZUlkYCxcbiAgICAgIH0pO1xuICAgIH0gZWxzZSB7XG4gICAgICAvLyBMb29rIHVwIGV4aXN0aW5nIGhvc3RlZCB6b25lXG4gICAgICB0aGlzLmhvc3RlZFpvbmUgPSByb3V0ZTUzLkhvc3RlZFpvbmUuZnJvbUxvb2t1cCh0aGlzLCAnSG9zdGVkWm9uZScsIHtcbiAgICAgICAgZG9tYWluTmFtZTogZG9tYWluTmFtZSxcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyBBQ00gQ2VydGlmaWNhdGUgd2l0aCBETlMgVmFsaWRhdGlvblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICB0aGlzLmNlcnRpZmljYXRlID0gbmV3IGFjbS5DZXJ0aWZpY2F0ZSh0aGlzLCAnQ2VydGlmaWNhdGUnLCB7XG4gICAgICBkb21haW5OYW1lOiBkb21haW5OYW1lLFxuICAgICAgc3ViamVjdEFsdGVybmF0aXZlTmFtZXM6IFtcbiAgICAgICAgYCouJHtkb21haW5OYW1lfWAsICAvLyBXaWxkY2FyZCBmb3IgYWxsIHN1YmRvbWFpbnNcbiAgICAgICAgYHd3dy4ke2RvbWFpbk5hbWV9YCwgLy8gRXhwbGljaXQgd3d3XG4gICAgICAgIGBhcGkuJHtkb21haW5OYW1lfWAsIC8vIEFQSSBzdWJkb21haW5cbiAgICAgICAgYG5hdHMuJHtkb21haW5OYW1lfWAsIC8vIE5BVFMgc3ViZG9tYWluXG4gICAgICBdLFxuICAgICAgdmFsaWRhdGlvbjogYWNtLkNlcnRpZmljYXRlVmFsaWRhdGlvbi5mcm9tRG5zKHRoaXMuaG9zdGVkWm9uZSksXG4gICAgICBjZXJ0aWZpY2F0ZU5hbWU6IGB0YWl3YW4tZ2FyZGVuLSR7ZG9tYWluTmFtZX1gLFxuICAgIH0pO1xuXG4gICAgLy8gVGhlIGNlcnRpZmljYXRlIEFSTiBpcyBuZWVkZWQgYnkgb3RoZXIgc3RhY2tzXG4gICAgdGhpcy5jZXJ0aWZpY2F0ZUFybiA9IHRoaXMuY2VydGlmaWNhdGUuY2VydGlmaWNhdGVBcm47XG5cbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAgLy8gU3RhY2sgT3V0cHV0c1xuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnQ2VydGlmaWNhdGVBcm4nLCB7XG4gICAgICB2YWx1ZTogdGhpcy5jZXJ0aWZpY2F0ZS5jZXJ0aWZpY2F0ZUFybixcbiAgICAgIGRlc2NyaXB0aW9uOiAnQUNNIENlcnRpZmljYXRlIEFSTicsXG4gICAgICBleHBvcnROYW1lOiBgJHt0aGlzLnN0YWNrTmFtZX0tQ2VydGlmaWNhdGVBcm5gLFxuICAgIH0pO1xuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0RvbWFpbk5hbWUnLCB7XG4gICAgICB2YWx1ZTogZG9tYWluTmFtZSxcbiAgICAgIGRlc2NyaXB0aW9uOiAnUHJpbWFyeSBkb21haW4gbmFtZScsXG4gICAgICBleHBvcnROYW1lOiBgJHt0aGlzLnN0YWNrTmFtZX0tRG9tYWluTmFtZWAsXG4gICAgfSk7XG5cbiAgICAvLyBBZGQgdGFnc1xuICAgIGNkay5UYWdzLm9mKHRoaXMpLmFkZCgnUHVycG9zZScsICdUTFMgQ2VydGlmaWNhdGUnKTtcbiAgICBjZGsuVGFncy5vZih0aGlzKS5hZGQoJ0RvbWFpbicsIGRvbWFpbk5hbWUpO1xuICB9XG59Il19
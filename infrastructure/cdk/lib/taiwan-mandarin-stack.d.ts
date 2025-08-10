import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
export interface TaiwanMandarinStackProps extends cdk.StackProps {
    githubOwner: string;
    githubRepo: string;
    githubBranch?: string;
    notificationEmail?: string;
    domainName?: string;
}
export declare class TaiwanMandarinStack extends cdk.Stack {
    constructor(scope: Construct, id: string, props: TaiwanMandarinStackProps);
}

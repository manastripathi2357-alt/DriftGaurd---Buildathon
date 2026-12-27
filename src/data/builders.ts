import type { PolicyDocument, PolicyStatement } from '../engine/types';

export const policy = (...Statement: PolicyStatement[]): PolicyDocument => ({ Version: '2012-10-17', Statement });

export const allow = (Action: string | string[], Resource: string | string[], Sid?: string): PolicyStatement => ({
  ...(Sid ? { Sid } : {}),
  Effect: 'Allow',
  Action,
  Resource,
});

export const publicRead = (bucket: string): PolicyDocument =>
  policy({
    Sid: 'PublicRead',
    Effect: 'Allow',
    Principal: '*',
    Action: ['s3:GetObject', 's3:ListBucket'],
    Resource: [`arn:aws:s3:::${bucket}`, `arn:aws:s3:::${bucket}/*`],
  });

export const roleRead = (bucket: string, roleArn: string): PolicyDocument =>
  policy({
    Sid: 'NamedReader',
    Effect: 'Allow',
    Principal: { AWS: roleArn },
    Action: 's3:GetObject',
    Resource: `arn:aws:s3:::${bucket}/*`,
  });

export const openTrust: PolicyDocument = policy({
  Effect: 'Allow',
  Principal: { AWS: '*' },
  Action: 'sts:AssumeRole',
});

/** ARN helpers bound to one synthetic account and region. */
export function arns(region: string, account: string) {
  return {
    ec2: (type: string, id: string) => `arn:aws:ec2:${region}:${account}:${type}/${id}`,
    rds: (id: string) => `arn:aws:rds:${region}:${account}:db:${id}`,
    s3: (bucket: string) => `arn:aws:s3:::${bucket}`,
    iam: (type: string, name: string) => `arn:aws:iam::${account}:${type}/${name}`,
    regional: (service: string, rest: string) => `arn:aws:${service}:${region}:${account}:${rest}`,
  };
}

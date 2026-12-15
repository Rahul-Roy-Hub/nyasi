import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const s3 = new S3Client({ region: 'ap-south-1' });

export const saveSelfie = (key, body) =>
  s3.send(new PutObjectCommand({ Bucket: 'chai-kyc', Key: key, Body: body, ACL: 'public-read' }));
